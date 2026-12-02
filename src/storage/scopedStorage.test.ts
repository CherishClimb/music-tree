import { describe, expect, it } from 'vitest'
import { createMemoryStorage, createScopedStorage, getBrowserStorage, hasGuestData, hasLegacyData, hasOwnerContradiction, PROBE_KEY, probeStorage, scopePrefix } from './scopedStorage'
import { ACCOUNT_A, ACCOUNT_B, createRecordingStorage, seedLegacy } from '../test/fixtures/populatedContexts'

describe('scoped storage (M1.1 §4.3)', () => {
  it('maps logical keys under a per-context prefix and never addresses legacy or other scopes', () => {
    const base = createRecordingStorage()
    const a = createScopedStorage(base, { kind: 'account', userId: ACCOUNT_A })
    const b = createScopedStorage(base, { kind: 'account', userId: ACCOUNT_B })
    const guest = createScopedStorage(base, { kind: 'guest' })
    a.setItem('music-tree:mvp:v1', 'A')
    b.setItem('music-tree:mvp:v1', 'B')
    guest.setItem('music-tree:mvp:v1', 'G')
    expect([...base.values.keys()].sort()).toEqual([
      `music-tree:v2:account:${ACCOUNT_A}/music-tree:mvp:v1`,
      `music-tree:v2:account:${ACCOUNT_B}/music-tree:mvp:v1`,
      'music-tree:v2:guest/music-tree:mvp:v1',
    ].sort())
    expect([a.getItem('music-tree:mvp:v1'), b.getItem('music-tree:mvp:v1'), guest.getItem('music-tree:mvp:v1')]).toEqual(['A', 'B', 'G'])
    expect(base.values.has('music-tree:mvp:v1')).toBe(false)
    a.removeItem('music-tree:mvp:v1')
    expect(b.getItem('music-tree:mvp:v1')).toBe('B')
    expect(base.removeItem).toHaveBeenCalledWith(`music-tree:v2:account:${ACCOUNT_A}/music-tree:mvp:v1`)
  })

  it('identifies only its own physical keys', () => {
    const base = createMemoryStorage()
    const a = createScopedStorage(base, { kind: 'account', userId: ACCOUNT_A })
    expect(a.ownsPhysicalKey(`${scopePrefix({ kind: 'account', userId: ACCOUNT_A })}music-tree:creature-positions:v1`)).toBe(true)
    expect(a.ownsPhysicalKey(`${scopePrefix({ kind: 'account', userId: ACCOUNT_B })}music-tree:mvp:v1`)).toBe(false)
    expect(a.ownsPhysicalKey('music-tree:v2:guest/music-tree:mvp:v1')).toBe(false)
    expect(a.ownsPhysicalKey('music-tree:mvp:v1')).toBe(false)
    expect(a.ownsPhysicalKey(null)).toBe(false)
    // A prefix of A's UUID is not A's scope.
    expect(a.ownsPhysicalKey(`music-tree:v2:account:${ACCOUNT_A.slice(0, -1)}/x`)).toBe(false)
  })

  it.each(['', 'owner-a', `${ACCOUNT_A}/x`, `${ACCOUNT_A}:x`, '../music-tree:mvp:v1', `${ACCOUNT_A} `])('fails closed for a non-UUID account ID %j', (userId) => {
    expect(() => createScopedStorage(createMemoryStorage(), { kind: 'account', userId })).toThrow(/valid account ID/)
  })

  it('reports write outcomes and rethrows failed writes', () => {
    const base = createRecordingStorage()
    const outcomes: boolean[] = []
    const guest = createScopedStorage(base, { kind: 'guest' }, (ok) => outcomes.push(ok))
    guest.setItem('k', 'v')
    base.failWritesWhen(() => true)
    expect(() => guest.setItem('k', 'w')).toThrow()
    expect(outcomes).toEqual([true, false])
    expect(guest.getItem('k')).toBe('v')
  })

  it('memory storage never touches browser storage', () => {
    const memory = createMemoryStorage()
    memory.setItem('music-tree:mvp:v1', 'T')
    expect(memory.getItem('music-tree:mvp:v1')).toBe('T')
    memory.removeItem('music-tree:mvp:v1')
    expect(memory.getItem('music-tree:mvp:v1')).toBeNull()
  })

  it('legacy presence check reads one key and writes nothing', () => {
    const base = createRecordingStorage()
    expect(hasLegacyData(base)).toBe(false)
    seedLegacy(base)
    const before = base.snapshot()
    base.setItem.mockClear()
    base.getItem.mockClear()
    expect(hasLegacyData(base)).toBe(true)
    expect(base.getItem.mock.calls).toEqual([['music-tree:mvp:v1']])
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(before)
    expect(hasLegacyData({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })

  it('owner contradiction reads only the scoped marker: missing and same owner are not contradictions', () => {
    const base = createRecordingStorage()
    const a = createScopedStorage(base, { kind: 'account', userId: ACCOUNT_A })
    // A legacy marker naming B is outside the scope and must not matter.
    base.setItem('music-tree:cloud-owner:v1', ACCOUNT_B)
    base.getItem.mockClear()
    expect(hasOwnerContradiction(a, ACCOUNT_A)).toBe(false)
    expect(base.getItem.mock.calls).toEqual([[`music-tree:v2:account:${ACCOUNT_A}/music-tree:cloud-owner:v1`]])
    a.setItem('music-tree:cloud-owner:v1', ACCOUNT_A)
    expect(hasOwnerContradiction(a, ACCOUNT_A)).toBe(false)
    a.setItem('music-tree:cloud-owner:v1', ACCOUNT_B)
    base.setItem.mockClear()
    expect(hasOwnerContradiction(a, ACCOUNT_A)).toBe(true)
    expect(base.setItem).not.toHaveBeenCalled()
    expect(hasOwnerContradiction({ getItem: () => { throw new Error('blocked') } }, ACCOUNT_A)).toBe(true)
  })

  it('returns null instead of throwing when browser storage is unavailable', () => {
    // The node test environment has no window.
    expect(getBrowserStorage()).toBeNull()
  })
})

describe('M1.2 entry probe and guest presence', () => {
  it('probes only its disposable key and leaves nothing behind', () => {
    const base = createRecordingStorage()
    seedLegacy(base)
    const before = base.snapshot()
    base.setItem.mockClear(); base.removeItem.mockClear(); base.getItem.mockClear()
    expect(probeStorage(base)).toBe('available')
    expect(base.setItem.mock.calls).toEqual([[PROBE_KEY, 'probe']])
    expect(base.removeItem.mock.calls).toEqual([[PROBE_KEY]])
    expect(base.getItem.mock.calls).toEqual([[PROBE_KEY]])
    expect(base.snapshot()).toEqual(before)
    // Outside every context prefix: no scope treats the probe as its data.
    expect(createScopedStorage(base, { kind: 'guest' }).ownsPhysicalKey(PROBE_KEY)).toBe(false)
    expect(createScopedStorage(base, { kind: 'account', userId: ACCOUNT_A }).ownsPhysicalKey(PROBE_KEY)).toBe(false)
  })

  it('reports unavailable for missing, throwing or mismatching storage, without leaving the key', () => {
    expect(probeStorage(null)).toBe('unavailable')
    const quota = createRecordingStorage()
    quota.failWritesWhen(() => true)
    expect(probeStorage(quota)).toBe('unavailable')
    expect(quota.values.size).toBe(0)
    const mismatch = createRecordingStorage()
    mismatch.getItem.mockReturnValue(null)
    expect(probeStorage(mismatch)).toBe('unavailable')
    expect(mismatch.values.has(PROBE_KEY)).toBe(false)
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
    expect(probeStorage(blocked)).toBe('unavailable')
  })

  it('checks guest presence by reading only the guest snapshot key', () => {
    const base = createRecordingStorage()
    seedLegacy(base)
    base.getItem.mockClear()
    expect(hasGuestData(base)).toBe(false)
    expect(base.getItem.mock.calls).toEqual([[`${scopePrefix({ kind: 'guest' })}music-tree:mvp:v1`]])
    createScopedStorage(base, { kind: 'guest' }).setItem('music-tree:mvp:v1', '{}')
    expect(hasGuestData(base)).toBe(true)
    expect(hasGuestData({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })

  it('reports write outcomes to onWrite for the guest scope', () => {
    const base = createRecordingStorage()
    const outcomes: [boolean, string][] = []
    const guest = createScopedStorage(base, { kind: 'guest' }, (ok, key) => outcomes.push([ok, key]))
    guest.setItem('music-tree:mvp:v1', '{}')
    guest.removeItem('music-tree:creature-positions:v1')
    base.failWritesWhen(() => true)
    expect(() => guest.setItem('music-tree:mvp:v1', '{"x":1}')).toThrow()
    // Logical keys only; the physical prefix is never exposed to the callback.
    expect(outcomes).toEqual([[true, 'music-tree:mvp:v1'], [true, 'music-tree:creature-positions:v1'], [false, 'music-tree:mvp:v1']])
    expect(guest.getItem('music-tree:mvp:v1')).toBe('{}')
  })
})
