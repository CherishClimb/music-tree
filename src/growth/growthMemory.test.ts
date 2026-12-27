import { describe, expect, it, vi } from 'vitest'
import { createScopedStorage, createMemoryStorage } from '../storage/scopedStorage'
import { createLeafRenderPlan } from '../domain/leafRendering'
import { createGrowthMemory, pendingLeafIds, GROWTH_VIEW_PREFIX, type GrowthSnapshot } from './growthMemory'
import { isRelevantExternalChange } from '../data/cloudLocalCache'
const snapshot = (visible = 2, events: string[] = [], stage: GrowthSnapshot['stage'] = 1, childId = 'child_001'): GrowthSnapshot => ({ childId, visible, events, stage, slots: createLeafRenderPlan(stage, visible).leaves.map(s => s.id) })
const A = '00000000-0000-4000-8000-000000000001', B = '00000000-0000-4000-8000-000000000002'
describe('visual growth memory', () => {
  it('baselines an old account without replaying historical leaves', () => {
    const storage = createMemoryStorage(), current = snapshot(26, ['old-1', 'old-2'])
    const memory = createGrowthMemory(storage, current)
    expect(memory.pending(current)).toEqual([])
    expect(createGrowthMemory(storage, current).pending(current)).toEqual([])
  })
  it('retains a saved reveal for later, including a reload, then acknowledges only presentation', () => {
    const storage = createMemoryStorage(), before = snapshot(), current = snapshot(3, ['new'])
    createGrowthMemory(storage, before)
    const reopened = createGrowthMemory(storage, current)
    expect(reopened.pending(current)).toEqual([current.slots[2]])
    reopened.acknowledge(current)
    expect(createGrowthMemory(storage, current).pending(current)).toEqual([])
  })
  it('never promises a leaf for a save without new eligible growth', () => {
    const before = snapshot()
    expect(pendingLeafIds(before, snapshot(2))).toEqual([])
    expect(pendingLeafIds(before, snapshot(3))).toEqual([])
  })
  it('does not replay stage relayout or invent leaves above the final canopy', () => {
    expect(pendingLeafIds(snapshot(25, ['old']), snapshot(25, ['old'], 2))).toEqual([])
    expect(pendingLeafIds(snapshot(28, ['old']), snapshot(29, ['old', 'new']))).toEqual([])
    const next = snapshot(29, ['old', 'new'], 2)
    const result = pendingLeafIds(snapshot(28, ['old']), next)
    expect(result.length).toBeLessThanOrEqual(1)
    expect(result.every(id => next.slots.includes(id))).toBe(true)
  })
  it('reconciles loss and correction before detecting subsequent actual growth', () => {
    const memory = createGrowthMemory(createMemoryStorage(), snapshot(5, ['a', 'b', 'c']))
    const reduced = snapshot(3, ['a', 'b', 'c'])
    memory.reconcile(reduced)
    expect(memory.pending(snapshot(4, ['a', 'b', 'c', 'backdated-new']))).toHaveLength(1)
    expect(pendingLeafIds(reduced, snapshot(2, ['a']))).toEqual([])
  })
  it('bounds a long absence to the actual new visible slots', () => {
    const current = snapshot(20, Array.from({ length: 18 }, (_, i) => `event-${i}`))
    const pending = pendingLeafIds(snapshot(), current)
    expect(pending).toHaveLength(18)
    expect(new Set(pending).size).toBe(18)
    expect(pending.every(id => current.slots.includes(id))).toBe(true)
  })
  it('isolates accounts and children even when their local child IDs match', () => {
    const base = createMemoryStorage(), a = createScopedStorage(base, { kind: 'account', userId: A }), b = createScopedStorage(base, { kind: 'account', userId: B })
    const before = snapshot(), current = snapshot(3, ['new'])
    const ma = createGrowthMemory(a, before)
    createGrowthMemory(b, before)
    ma.acknowledge(current)
    expect(createGrowthMemory(a, current).pending(current)).toEqual([])
    expect(createGrowthMemory(b, current).pending(current)).toHaveLength(1)
    const second = snapshot(3, ['new'], 1, 'child_002')
    expect(createGrowthMemory(a, second).pending(second)).toEqual([])
    expect(pendingLeafIds(before, second)).toEqual([])
  })
  it('uses a fresh baseline for malformed markers instead of replaying history', () => {
    const storage = createMemoryStorage()
    storage.setItem(GROWTH_VIEW_PREFIX + 'child_001', '{broken')
    const current = snapshot(20, ['historical'])
    expect(createGrowthMemory(storage, current).pending(current)).toEqual([])
  })
  it('keeps failure nonfatal and remembers a finished reveal in memory', () => {
    const storage = createMemoryStorage()
    const memory = createGrowthMemory(storage, snapshot())
    const current = snapshot(3, ['new'])
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw Error('quota') })
    memory.acknowledge(current)
    expect(memory.failed).toBe(true)
    expect(memory.pending(current)).toEqual([])
  })
  it('does not pause cloud sync for visual markers but still detects practice/owner changes', () => {
    const scope = createScopedStorage(createMemoryStorage(), { kind: 'account', userId: A })
    const prefix = `music-tree:v2:account:${A}/`
    expect(isRelevantExternalChange(scope, prefix + GROWTH_VIEW_PREFIX + 'child_001')).toBe(false)
    expect(isRelevantExternalChange(scope, prefix + 'music-tree:mvp:v1')).toBe(true)
    expect(isRelevantExternalChange(scope, prefix + 'music-tree:cloud-owner:v1')).toBe(true)
    expect(isRelevantExternalChange(scope, null)).toBe(true)
  })
})

it('remembers each completed leaf while retaining other discoveries for later', () => {
  const storage = createMemoryStorage(), current = snapshot(4, ['first', 'second'])
  const memory = createGrowthMemory(storage, snapshot())
  memory.acknowledgePartial(current, [current.slots[2]])
  expect(createGrowthMemory(storage, current).pending(current)).toEqual([current.slots[3]])
  memory.acknowledgePartial(current, [current.slots[3]])
  expect(createGrowthMemory(storage, current).pending(current)).toEqual([])
})
