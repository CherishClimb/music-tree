// M1.2-R1 N9 and barrier helpers (addendum A.2/A.3): the read observer and
// openGuestRepository with the real localRepository on synthetic memory only.
import { describe, expect, it, vi } from 'vitest'
import { CREATURE_POSITIONS_STORAGE_KEY, createFreshState, STORAGE_KEY, type PersistedState } from '../data/localRepository'
import { createScopedStorage, type StorageLike } from '../storage/scopedStorage'
import { createRecordingStorage, guestPrefix, populatedSnapshot, positionsJson, sentinel } from '../test/fixtures/populatedContexts'
import { createSaveTracker } from './saveTracker'
import { createGuestRepositoryOpener, NEUTRAL_GUEST_NAME, observeReads, openGuestRepository } from './guestRepository'
import { legacyFresh12, legacyFresh16 } from '../test/fixtures/legacyBaselines'

const GUEST = { kind: 'guest' } as const
const guestKey = () => guestPrefix() + STORAGE_KEY
const positionsKey = () => guestPrefix() + CREATURE_POSITIONS_STORAGE_KEY
const lucySnapshot = () => {
  const state = JSON.parse(populatedSnapshot('G')) as PersistedState
  return JSON.stringify({ ...state, childProfile: { ...state.childProfile, displayName: 'Lucy' } })
}
/** Throws for one physical key while `active()` is true; other keys behave normally. */
function failReads(base: ReturnType<typeof createRecordingStorage>, key: () => string, active: () => boolean) {
  base.getItem.mockImplementation((physical: string) => {
    if (physical === key() && active()) throw new DOMException('Blocked', 'SecurityError')
    return base.values.get(physical) ?? null
  })
}

describe('observeReads (N9)', () => {
  it('classifies only the first snapshot read: null is absent, any value is present, a throw is unknown and rethrown', () => {
    const base = createRecordingStorage()
    const scope = createScopedStorage(base, GUEST)
    const absent = observeReads(scope)
    expect(absent.storage.getItem(STORAGE_KEY)).toBeNull()
    base.values.set(guestKey(), 'later')
    expect(absent.storage.getItem(STORAGE_KEY)).toBe('later')
    expect(absent.snapshot()).toBe('absent')

    base.values.set(guestKey(), '{not json')
    const present = observeReads(scope)
    present.storage.getItem(STORAGE_KEY)
    expect(present.snapshot()).toBe('present')

    let blocked = true
    failReads(base, guestKey, () => blocked)
    const unknown = observeReads(scope)
    expect(() => unknown.storage.getItem(STORAGE_KEY)).toThrow('Blocked')
    expect(unknown.failures()).toBe(1)
    // A later successful read is never proof of earlier absence.
    blocked = false
    base.values.delete(guestKey())
    expect(unknown.storage.getItem(STORAGE_KEY)).toBeNull()
    expect(unknown.snapshot()).toBe('unknown')
  })

  it('records a first positions throw, counts every loaded-key throw and passes other keys and writes through', () => {
    const base = createRecordingStorage()
    const tracker = createSaveTracker()
    const scope = createScopedStorage(base, GUEST, tracker.record)
    let blocked = true
    failReads(base, positionsKey, () => blocked)
    const reads = observeReads(scope)
    expect(() => reads.storage.getItem(CREATURE_POSITIONS_STORAGE_KEY)).toThrow()
    expect(reads.positionsReadFailed()).toBe(true)
    expect(() => reads.storage.getItem(CREATURE_POSITIONS_STORAGE_KEY)).toThrow()
    expect(reads.failures()).toBe(2)
    blocked = false
    expect(reads.storage.getItem('other-key')).toBeNull()
    expect(reads.failures()).toBe(2)
    reads.storage.setItem(STORAGE_KEY, 'value')
    reads.storage.removeItem('other-key')
    expect(base.setItem).toHaveBeenCalledWith(guestKey(), 'value')
    expect(base.removeItem).toHaveBeenCalledWith(guestPrefix() + 'other-key')
    expect(tracker.get()).toBe('saved')
    expect(reads.storage.ownsPhysicalKey(guestKey())).toBe(true)
    expect(reads.storage.logicalKey(guestKey())).toBe(STORAGE_KEY)
  })

  it('pin: a real repository reads the snapshot key before any write and the positions key once', () => {
    const base = createRecordingStorage()
    const order: string[] = []
    const logging: StorageLike = {
      getItem: (key) => { order.push(`get:${key}`); return base.getItem(key) },
      setItem: (key, value) => { order.push(`set:${key}`); base.setItem(key, value) },
      removeItem: (key) => { order.push(`remove:${key}`); base.removeItem(key) },
    }
    const opened = openGuestRepository(createScopedStorage(logging, GUEST), 1)
    expect(opened.kind).toBe('ready')
    expect(order[0]).toBe(`get:${guestKey()}`)
    expect(order.filter((entry) => entry === `get:${positionsKey()}`)).toHaveLength(1)
    expect(order.findIndex((entry) => entry.startsWith('set:'))).toBeGreaterThan(0)
  })
})

describe('openGuestRepository (A.2/A.3)', () => {
  it('a new guest tree starts with 2 leaves (marker 3); existing 16- and 12-leaf guest trees keep their stored counts', () => {
    const base = createRecordingStorage()
    const fresh = openGuestRepository(createScopedStorage(base, GUEST), 1)
    if (fresh.kind !== 'ready') throw new Error('expected ready')
    expect(fresh.repository.getLeafState().earnedLeafCount).toBe(2)
    expect(JSON.parse(base.values.get(guestKey())!)).toMatchObject({ migrationBaseEarnedLeafCount: 2, initialLeafBaselineVersion: 3 })
    for (const [fixture, leaves] of [[legacyFresh16, 16], [legacyFresh12, 12]] as const) {
      const existing = createRecordingStorage()
      const stored = JSON.stringify(fixture())
      existing.values.set(guestKey(), stored)
      const opened = openGuestRepository(createScopedStorage(existing, GUEST), 1)
      if (opened.kind !== 'ready') throw new Error('expected ready')
      expect(opened.repository.getLeafState().earnedLeafCount).toBe(leaves)
      expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
      expect(existing.values.get(guestKey())).toBe(stored)
    }
  })

  it('N1: a confirmed-absent scope is initialized with the neutral name; createFreshState still says Lucy', () => {
    const base = createRecordingStorage()
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 1)
    expect(opened.kind).toBe('ready')
    if (opened.kind !== 'ready') return
    expect(opened.repository.getChildProfile()).toEqual({ id: 'child_001', displayName: NEUTRAL_GUEST_NAME, avatarId: 'ice_princess' })
    expect((JSON.parse(base.values.get(guestKey())!) as PersistedState).childProfile.displayName).toBe('Little Musician')
    expect(base.setItem.mock.calls.filter(([key]) => key === guestKey())).toHaveLength(2)
    expect(createFreshState().childProfile.displayName).toBe('Lucy')
  })

  it.each([
    ['existing Lucy', lucySnapshot, 'Lucy'],
    ['custom name', () => populatedSnapshot('G'), sentinel('G', 'child')],
  ])('N2/N4: a present tree (%s) is never renamed', (_label, snapshot, name) => {
    const base = createRecordingStorage()
    base.values.set(guestKey(), snapshot())
    base.values.set(positionsKey(), positionsJson('G'))
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 1)
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe(name)
    // Only the existing migrated re-write of the stored tree's own data.
    expect(base.setItem.mock.calls.map(([key]) => key)).toEqual([guestKey()])
    expect((JSON.parse(base.values.get(guestKey())!) as PersistedState).childProfile.displayName).toBe(name)
    expect(base.values.get(positionsKey())).toBe(positionsJson('G'))
  })

  it('N3: a thrown entry presence read does not make an existing Lucy tree look absent', () => {
    const base = createRecordingStorage()
    base.values.set(guestKey(), lucySnapshot())
    // The entry check's read failed; the load's own read succeeds.
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 1)
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.reads.snapshot()).toBe('present')
    expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
  })

  it('N5: an invalid stored value is present: existing backup and Lucy defaults, no rename', () => {
    const base = createRecordingStorage()
    base.values.set(guestKey(), '{not json')
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 1)
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
    expect(opened.repository.getLoadWarning()).toMatch(/could not be loaded/)
    expect([...base.values.keys()].some((key) => key.startsWith(`${guestKey()}:invalid:`))).toBe(true)
  })

  it('N6: on confirmed absence with failing writes the neutral name stays in memory only', () => {
    const base = createRecordingStorage()
    const tracker = createSaveTracker()
    base.failWritesWhen((key) => key.startsWith(guestPrefix()))
    const opened = openGuestRepository(createScopedStorage(base, GUEST, tracker.record), 1)
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe(NEUTRAL_GUEST_NAME)
    expect(base.values.has(guestKey())).toBe(false)
    expect(tracker.get()).toBe('failed')
  })

  it.each([
    ['snapshot read throws', guestKey],
    ['positions read throws', positionsKey],
  ])('B1/B2 (unit): %s -> blocked, no rename and no fallback write', (_label, key) => {
    const base = createRecordingStorage()
    base.values.set(guestKey(), populatedSnapshot('G'))
    base.values.set(positionsKey(), positionsJson('G'))
    failReads(base, key, () => true)
    const before = base.snapshot()
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 7)
    expect(opened).toEqual({ kind: 'blocked', id: 7 })
    // A snapshot read failure writes nothing; with readable snapshot the only write is its own migrated re-write.
    for (const [written] of base.setItem.mock.calls) expect(written).toBe(guestKey())
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(JSON.parse(base.values.get(guestKey())!)).toEqual(JSON.parse(before.get(guestKey())!))
    expect(base.values.get(positionsKey())).toBe(before.get(positionsKey()))
    if (key === guestKey) expect(base.setItem).not.toHaveBeenCalled()
  })

  it('B8 (unit): a throwing construction is blocked', () => {
    const base = createRecordingStorage()
    const state = JSON.parse(populatedSnapshot('G')) as PersistedState
    base.values.set(guestKey(), JSON.stringify({ ...state, leafPunishment: { ...state.leafPunishment!, childId: 'someone-else' } }))
    const before = base.snapshot()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(openGuestRepository(createScopedStorage(base, GUEST), 1).kind).toBe('blocked')
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(before)
    warn.mockRestore()
  })

  it('the opener opens the first attempt once and numbers every explicit retry', () => {
    const base = createRecordingStorage()
    const opener = createGuestRepositoryOpener(createScopedStorage(base, GUEST))
    const first = opener.initial()
    const writes = base.setItem.mock.calls.length
    // A repeated initializer call (StrictMode) reuses the attempt: no second construction or write.
    expect(opener.initial()).toBe(first)
    expect(base.setItem.mock.calls.length).toBe(writes)
    expect(first.id).toBe(1)
    expect(opener.retry().id).toBe(2)
    expect(opener.retry().id).toBe(3)
    expect(opener.initial()).toBe(first)
  })

  it('N10 (review 1): empty scope + first positions read throws -> blocked after the factory snapshot was stored; Try again is neutral', () => {
    const base = createRecordingStorage()
    let blocked = true
    failReads(base, positionsKey, () => blocked)
    const opener = createGuestRepositoryOpener(createScopedStorage(base, GUEST))
    const first = opener.initial()
    expect(first).toEqual({ kind: 'blocked', id: 1 })
    // The blocked attempt's own load already stored the factory profile.
    expect((JSON.parse(base.values.get(guestKey())!) as PersistedState).childProfile.displayName).toBe('Lucy')
    const writes = base.setItem.mock.calls.length
    expect(opener.initial()).toBe(first)
    expect(base.setItem.mock.calls.length).toBe(writes)
    blocked = false
    const retried = opener.retry()
    if (retried.kind !== 'ready') throw new Error('expected ready')
    expect(retried.reads.snapshot()).toBe('present')
    expect(retried.repository.getChildProfile()).toEqual({ id: 'child_001', displayName: NEUTRAL_GUEST_NAME, avatarId: 'ice_princess' })
    expect((JSON.parse(base.values.get(guestKey())!) as PersistedState).childProfile.displayName).toBe(NEUTRAL_GUEST_NAME)
    expect(base.values.has(positionsKey())).toBe(false)
  })

  it('N10: the known-new tree stays neutral across repeated blocked attempts (positions, then snapshot unreadable)', () => {
    const base = createRecordingStorage()
    let failing: 'positions' | 'snapshot' | null = 'positions'
    base.getItem.mockImplementation((physical: string) => {
      if (failing === 'positions' && physical === positionsKey()) throw new DOMException('Blocked', 'SecurityError')
      if (failing === 'snapshot' && physical === guestKey()) throw new DOMException('Blocked', 'SecurityError')
      return base.values.get(physical) ?? null
    })
    const opener = createGuestRepositoryOpener(createScopedStorage(base, GUEST))
    expect(opener.initial().kind).toBe('blocked')
    // Second attempt: the stored factory snapshot is read (present) but positions still fail.
    expect(opener.retry().kind).toBe('blocked')
    failing = 'snapshot'
    expect(opener.retry().kind).toBe('blocked')
    failing = null
    const opened = opener.retry()
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe(NEUTRAL_GUEST_NAME)
  })

  it.each([
    ['a deliberately named Lucy tree with history', lucySnapshot],
    ['an existing untouched factory tree', () => JSON.stringify(createFreshState())],
  ])('N10 counterpart: %s whose first positions read throws keeps Lucy after Try again', (_label, snapshot) => {
    const base = createRecordingStorage()
    const stored = snapshot()
    base.values.set(guestKey(), stored)
    let blocked = true
    failReads(base, positionsKey, () => blocked)
    const opener = createGuestRepositoryOpener(createScopedStorage(base, GUEST))
    expect(opener.initial().kind).toBe('blocked')
    blocked = false
    const opened = opener.retry()
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
    const after = JSON.parse(base.values.get(guestKey())!) as PersistedState
    const before = JSON.parse(stored) as PersistedState
    expect(after.childProfile).toEqual(before.childProfile)
    expect(after.practiceRecords).toEqual(before.practiceRecords)
    expect(after.parentRewards).toEqual(before.parentRewards)
  })

  it('N10 counterpart: a snapshot changed by another tab between the blocked attempt and Try again is never renamed', () => {
    const base = createRecordingStorage()
    let blocked = true
    failReads(base, positionsKey, () => blocked)
    const opener = createGuestRepositoryOpener(createScopedStorage(base, GUEST))
    expect(opener.initial().kind).toBe('blocked')
    // Another tab replaces it with a Lucy tree that has history.
    base.values.set(guestKey(), lucySnapshot())
    blocked = false
    const opened = opener.retry()
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
    expect((JSON.parse(base.values.get(guestKey())!) as PersistedState).practiceRecords)
      .toEqual((JSON.parse(lucySnapshot()) as PersistedState).practiceRecords)
  })

  it('N10: a standalone openGuestRepository never treats a present factory snapshot as new', () => {
    const base = createRecordingStorage()
    base.values.set(guestKey(), JSON.stringify(createFreshState()))
    const opened = openGuestRepository(createScopedStorage(base, GUEST), 1)
    if (opened.kind !== 'ready') throw new Error('expected ready')
    expect(opened.repository.getChildProfile().displayName).toBe('Lucy')
  })
})
