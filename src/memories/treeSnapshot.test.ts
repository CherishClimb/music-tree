// MT-E0 snapshot contract: capture, eligibility, validation and immutability.
// Synthetic repositories only (src/memories/testing/snapshotFixtures.ts).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFreshState, createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY } from '../data/localRepository'
import { createLeafRenderPlan, VISUAL_CAPACITY } from '../domain/leafRendering'
import type { TreeStage } from '../domain/treeStageBlueprints'
import { createMemoryStorage } from '../storage/scopedStorage'
import { legacyDemo29, legacyFresh12, legacyFresh16, savedDemo16, seedSnapshot } from '../test/fixtures/legacyBaselines'
import { populatedSnapshot, sentinelsOf } from '../test/fixtures/populatedContexts'
import { SCENE_FIXTURES, SNAPSHOT_SENTINELS, snapshotData, syntheticRepository, validSnapshot } from './testing/snapshotFixtures'
import {
  assertSnapshotContextEligible, captureTreeSnapshot, describeTreeSnapshot, TreeSnapshotContextError, TreeSnapshotValidationError,
  validateTreeSnapshot, type TreeSnapshotContext, type TreeSnapshotSource,
} from './treeSnapshot'

const GUEST: TreeSnapshotContext = { kind: 'guest', status: 'ready' }
const ACCOUNT: TreeSnapshotContext = { kind: 'account', userId: 'a0a0a0a0-0000-4000-8000-00000000000a', status: 'ready' }
const NOW = new Date('2026-12-01T09:30:00.000Z')

/** Wraps a source so every getter call is counted. */
function countingSource(source: TreeSnapshotSource) {
  const calls: string[] = []
  const proxy = new Proxy(source, { get: (target, property, receiver) => {
    const value = Reflect.get(target, property, receiver)
    if (typeof value !== 'function') return value
    return (...args: unknown[]) => { calls.push(String(property)); return (value as (...input: unknown[]) => unknown).apply(target, args) }
  } })
  return { source: proxy, calls }
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('capture eligibility (before any source read)', () => {
  it.each<[string, TreeSnapshotContext]>([
    ['Welcome sample', { kind: 'welcome-sample' }],
    ['tutorial', { kind: 'tutorial' }],
    ['developer preview (account)', { ...ACCOUNT, developerPreview: true }],
    ['developer preview (guest)', { kind: 'guest', status: 'ready', developerPreview: true }],
    ['safe hold', { ...ACCOUNT, status: 'safe-hold' }],
    ['failed load', { kind: 'guest', status: 'failed-load' }],
    ['ownership blocked', { ...ACCOUNT, status: 'ownership-blocked' }],
    ['loading', { ...ACCOUNT, status: 'loading' }],
    ['paused guest', { kind: 'guest', status: 'paused' }],
    ['account without an ID', { kind: 'account', userId: '', status: 'ready' }],
    ['account named by the repeated child ID', { kind: 'account', userId: 'child_001', status: 'ready' }],
  ])('rejects %s with zero source reads', (_label, context) => {
    const { source, calls } = countingSource(syntheticRepository(SCENE_FIXTURES['stage-3-high']).repository)
    expect(() => captureTreeSnapshot(context, source, { now: NOW })).toThrow(TreeSnapshotContextError)
    expect(calls).toEqual([])
  })

  it('accepts only a ready guest or a resolved account, keyed without profile content', () => {
    expect(assertSnapshotContextEligible(GUEST)).toBe('guest')
    expect(assertSnapshotContextEligible(ACCOUNT)).toBe('account:a0a0a0a0-0000-4000-8000-00000000000a')
    expect(() => assertSnapshotContextEligible(null)).toThrow(TreeSnapshotContextError)
    expect(() => assertSnapshotContextEligible({ kind: 'other' } as unknown as TreeSnapshotContext)).toThrow(TreeSnapshotContextError)
  })

  it('reads exactly the narrow synchronous getters, once each', () => {
    const { source, calls } = countingSource(syntheticRepository(SCENE_FIXTURES['stage-3-high']).repository)
    captureTreeSnapshot(GUEST, source, { now: NOW, timeZone: 'UTC' })
    expect([...calls].sort()).toEqual(['getChildProfile', 'getCreatureCollection', 'getCreaturePositions', 'getLeafPunishmentLedger',
      'getLeafState', 'getParentRewards', 'getPracticeRecords', 'getTreeState', 'getVacationPeriods'])
  })
})

describe('authentic resolved scene', () => {
  it('captures the stage, exact leaf balance, render summary, fruits, rewards, avatar and visiting friends', () => {
    const { repository } = syntheticRepository(SCENE_FIXTURES['stage-4-high'])
    const snapshot = captureTreeSnapshot(ACCOUNT, repository, { now: NOW, timeZone: 'UTC' })
    expect(snapshot).toMatchObject({
      kind: 'music-tree-snapshot', version: 1, capturedAt: '2026-12-01T09:30:00.000Z', localDate: '2026-12-01', scene: 'winter',
      tree: { stage: 4, flowerCount: 5, fruitCount: 4, glowLevel: 3, nibbler: 'hidden' },
      leaves: { earned: 70, visible: 70, drawn: 70, finalCanopy: false },
      conditions: { vacationDay: false, inactiveDays: 1, leafLossImminent: false },
      avatar: { avatarId: 'rainbow_unicorn' },
    })
    // Ownership is not visibility: the bunny is owned but at home.
    expect(snapshot.creatures.owned).toEqual(['melody-moth', 'chordling', 'humming-bunny'])
    expect(snapshot.creatures.visitors).toEqual([
      { creatureId: 'melody-moth', slot: 'upper-left', position: null, arriving: false },
      { creatureId: 'chordling', slot: 'right', position: { x: 0.8, y: 0.72 }, arriving: false },
    ])
    expect(snapshot.rewardFruits).toEqual([
      { fruitType: 'pear', fruitSlotId: 'reward-slot-2', status: 'claimed' },
      { fruitType: 'berry', fruitSlotId: 'reward-slot-3', status: 'available' },
    ])
  })

  it.each([1, 2, 3, 4, 5] as TreeStage[])('stage %i above its visual capacity keeps the exact balance N and records the frozen final canopy', (stage) => {
    const earned = VISUAL_CAPACITY[stage] + 37
    const snapshot = captureTreeSnapshot(GUEST, syntheticRepository({ stage, earnedLeaves: earned }).repository, { now: NOW, timeZone: 'UTC' })
    const plan = createLeafRenderPlan(stage, earned)
    expect(snapshot.leaves).toEqual({ earned, visible: earned, drawn: plan.drawnLeafCount, finalCanopy: true })
    expect(plan.drawnLeafCount).toBeLessThan(earned)
  })

  it('a genuinely new tree captures its 2-leaf baseline (version 3)', () => {
    const storage = createMemoryStorage()
    const repository = createLocalRepository(storage, 'UTC')
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).initialLeafBaselineVersion).toBe(3)
    const snapshot = captureTreeSnapshot(GUEST, repository, { now: NOW, timeZone: 'UTC' })
    expect(snapshot.leaves).toEqual({ earned: 2, visible: 2, drawn: 2, finalCanopy: false })
    expect(snapshot.tree.stage).toBe(1)
  })

  it.each([['fresh 12', legacyFresh12, 12], ['fresh 16', legacyFresh16, 16], ['demo 16', savedDemo16, 16], ['demo 29', legacyDemo29, 29]] as const)(
    'saved %s-leaf baseline is captured as stored, without normalization', (_label, fixture, expected) => {
      const storage = seedSnapshot(createMemoryStorage(), fixture())
      const repository = createLocalRepository(storage, 'UTC')
      const stored = storage.getItem(STORAGE_KEY)
      const snapshot = captureTreeSnapshot(GUEST, repository, { now: NOW, timeZone: 'UTC' })
      expect(snapshot.leaves.earned).toBe(expected)
      expect(snapshot.leaves.visible).toBe(expected)
      expect(storage.getItem(STORAGE_KEY)).toBe(stored)
      expect(JSON.parse(stored!).migrationBaseEarnedLeafCount).toBe(expected)
    })

  it('a vacation day keeps the glow undimmed; long inactivity dims it without showing the nibbler', () => {
    const base = { stage: 2 as TreeStage, earnedLeaves: 20, glowLevel: 4, practiceDates: ['2026-11-20'] }
    const resting = captureTreeSnapshot(GUEST, syntheticRepository({ ...base, vacation: { startDate: '2026-11-28', endDate: '2026-12-05' } }).repository, { now: NOW, timeZone: 'UTC' })
    expect(resting.tree).toMatchObject({ glowLevel: 4, nibbler: 'hidden' })
    expect(resting.conditions).toMatchObject({ vacationDay: true })
    const inactive = captureTreeSnapshot(GUEST, syntheticRepository(base).repository, { now: NOW, timeZone: 'UTC' })
    expect(inactive.tree).toMatchObject({ glowLevel: 2, nibbler: 'hidden' })
    expect(inactive.conditions).toEqual({ vacationDay: false, inactiveDays: 11, leafLossImminent: false })
  })

  it('an applied leaf loss draws the remaining visible balance; an imminent loss shows the watching nibbler', () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, populatedSnapshot('A'))
    const repository = createLocalRepository(storage, 'UTC')
    const date = '2026-09-27'
    const leafState = repository.getLeafState(date)
    expect(leafState.visibleLeafCount).toBeLessThan(leafState.earnedLeafCount)
    const snapshot = captureTreeSnapshot(GUEST, repository, { now: new Date(`${date}T12:00:00.000Z`), timeZone: 'UTC' })
    expect(snapshot.leaves).toMatchObject({ earned: leafState.earnedLeafCount, visible: leafState.visibleLeafCount })
    const imminent = [...Array(10).keys()].map((offset) => new Date(Date.parse('2026-09-20T12:00:00.000Z') + offset * 86_400_000))
      .map((now) => captureTreeSnapshot(GUEST, repository, { now, timeZone: 'UTC' })).filter((item) => item.conditions.leafLossImminent)
    expect(imminent.length).toBeGreaterThan(0)
    for (const item of imminent) expect(item.tree.nibbler).toBe('watching')
  })
})

describe('detached, private and side-effect free', () => {
  it('contains no name, notes, reward text, child or owner identifiers, URLs or paths', () => {
    const { repository } = syntheticRepository(SCENE_FIXTURES['stage-5-exceptional'])
    const json = JSON.stringify(captureTreeSnapshot(ACCOUNT, repository, { now: NOW, timeZone: 'UTC' }))
    for (const value of Object.values(SNAPSHOT_SENTINELS)) expect(json).not.toContain(value)
    expect(json).not.toContain('a0a0a0a0')
    expect(json).not.toMatch(/blob:|https?:|file:|\/artifacts\/|[A-Z]:\\\\|practice_e0|parent_reward_e0/)
    const populated = createLocalRepository((() => { const storage = createMemoryStorage(); storage.setItem(STORAGE_KEY, populatedSnapshot('B')); return storage })(), 'UTC')
    const other = JSON.stringify(captureTreeSnapshot(GUEST, populated, { now: NOW, timeZone: 'UTC' }))
    for (const value of sentinelsOf('B')) expect(other).not.toContain(value)
  })

  it('writes nothing, notifies no listener and leaves the stored bytes identical', () => {
    const { repository, storage } = syntheticRepository(SCENE_FIXTURES['stage-5-exceptional'])
    const stored = storage.getItem(STORAGE_KEY)
    const positions = storage.getItem(CREATURE_POSITIONS_STORAGE_KEY)
    const setItem = vi.spyOn(storage, 'setItem')
    const removeItem = vi.spyOn(storage, 'removeItem')
    const listener = vi.fn()
    repository.subscribeToPersistence(listener)
    const collection = JSON.stringify(repository.getCreatureCollection())
    captureTreeSnapshot(GUEST, repository, { now: NOW, timeZone: 'UTC' })
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
    expect(storage.getItem(STORAGE_KEY)).toBe(stored)
    expect(storage.getItem(CREATURE_POSITIONS_STORAGE_KEY)).toBe(positions)
    // The arriving friend is still unacknowledged and every visitor is where it was.
    expect(JSON.stringify(repository.getCreatureCollection())).toBe(collection)
  })

  it('is deeply frozen and unaffected by later live changes', () => {
    const { repository } = syntheticRepository({ ...SCENE_FIXTURES['stage-3-high'], practiceDates: ['2026-11-30'] }, 'UTC')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const snapshot = captureTreeSnapshot(GUEST, repository, { now: NOW, timeZone: 'UTC' })
    const copy = JSON.stringify(snapshot)
    expect(Object.isFrozen(snapshot)).toBe(true)
    expect(Object.isFrozen(snapshot.creatures.visitors[0])).toBe(true)
    expect(Object.isFrozen(snapshot.rewardFruits)).toBe(true)
    expect(() => { (snapshot.tree as { stage: number }).stage = 5 }).toThrow(TypeError)
    expect(() => { (snapshot.creatures.visitors as unknown[]).push({}) }).toThrow(TypeError)
    repository.savePracticeRecord({ date: '2026-12-01', minutes: 30, quality: 'focused', achievements: ['assigned_section'], customAchievement: '', improvement: 'clear', parentNote: 'later' })
    repository.sendCreatureHome('bellwing-bird')
    repository.claimParentReward(repository.getParentRewards()[0].id)
    repository.updateChildProfile({ displayName: 'Changed', avatarId: 'ice_princess' })
    expect(JSON.stringify(snapshot)).toBe(copy)
  })
})

describe('validation', () => {
  it('returns a new frozen copy and never modifies its input', () => {
    const input = snapshotData()
    const text = JSON.stringify(input)
    const result = validateTreeSnapshot(input)
    expect(result).not.toBe(input)
    expect(Object.isFrozen(input)).toBe(false)
    expect(JSON.stringify(input)).toBe(text)
    expect(JSON.stringify(result)).toBe(text)
  })

  const invalid: [string, Record<string, unknown>][] = [
    ['an unsupported version', { version: 2 }],
    ['a missing version', { version: undefined }],
    ['another kind', { kind: 'practice-backup' }],
    ['an unknown top-level field', { ownerId: 'a0a0a0a0-0000-4000-8000-00000000000a' }],
    ['raw practice history', { practiceRecords: [] }],
    ['an invalid instant', { capturedAt: '2026-12-01 09:30' }],
    ['an impossible calendar date', { localDate: '2026-02-30' }],
    ['a local date far from the instant', { localDate: '2026-11-28' }],
    ['another scene', { scene: 'summer' }],
    ['stage 0', { tree: { stage: 0, flowerCount: 1, fruitCount: 0, glowLevel: 1, nibbler: 'hidden' } }],
    ['stage 6', { tree: { stage: 6, flowerCount: 1, fruitCount: 0, glowLevel: 1, nibbler: 'hidden' } }],
    ['a non-finite count', { tree: { stage: 2, flowerCount: Number.POSITIVE_INFINITY, fruitCount: 0, glowLevel: 1, nibbler: 'hidden' } }],
    ['a fractional count', { tree: { stage: 2, flowerCount: 1.5, fruitCount: 0, glowLevel: 1, nibbler: 'hidden' } }],
    ['a nibbling nibbler', { tree: { stage: 3, flowerCount: 4, fruitCount: 2, glowLevel: 3, nibbler: 'nibbling' } }],
    ['a nibbler without an imminent loss', { tree: { stage: 3, flowerCount: 4, fruitCount: 2, glowLevel: 3, nibbler: 'watching' } }],
    ['more visible than earned leaves', { leaves: { earned: 5, visible: 6, drawn: 6, finalCanopy: false } }],
    ['more drawn than visible leaves', { leaves: { earned: 50, visible: 10, drawn: 11, finalCanopy: false } }],
    ['an inconsistent final canopy', { leaves: { earned: 50, visible: 50, drawn: 40, finalCanopy: false } }],
    ['an unknown avatar', { avatar: { avatarId: 'dragon' } }],
    ['an unknown creature', { creatures: { owned: ['dragon'], visitors: [] } }],
    ['a visitor that is not owned', { creatures: { owned: [], visitors: [{ creatureId: 'chordling', slot: 'left', position: null, arriving: false }] } }],
    ['a shared slot', { creatures: { owned: ['chordling', 'melody-moth'], visitors: [
      { creatureId: 'chordling', slot: 'left', position: null, arriving: false }, { creatureId: 'melody-moth', slot: 'left', position: null, arriving: false }] } }],
    ['two arrivals', { creatures: { owned: ['chordling', 'melody-moth'], visitors: [
      { creatureId: 'chordling', slot: 'left', position: null, arriving: true }, { creatureId: 'melody-moth', slot: 'right', position: null, arriving: true }] } }],
    ['an unbounded position', { creatures: { owned: ['chordling'], visitors: [{ creatureId: 'chordling', slot: 'left', position: { x: 1.2, y: 0.5 }, arriving: false }] } }],
    ['a NaN position', { creatures: { owned: ['chordling'], visitors: [{ creatureId: 'chordling', slot: 'left', position: { x: Number.NaN, y: 0.5 }, arriving: false }] } }],
    ['an unknown slot', { creatures: { owned: ['chordling'], visitors: [{ creatureId: 'chordling', slot: 'top', position: null, arriving: false }] } }],
    ['an unsupported fruit', { rewardFruits: [{ fruitType: 'banana', fruitSlotId: 'reward-slot-1', status: 'available' }] }],
    ['an unknown fruit slot', { rewardFruits: [{ fruitType: 'apple', fruitSlotId: '../slot', status: 'available' }] }],
    ['reward text in the payload', { rewardFruits: [{ fruitType: 'apple', fruitSlotId: 'reward-slot-1', status: 'available', title: 'x' }] }],
    ['an unknown reward status', { rewardFruits: [{ fruitType: 'apple', fruitSlotId: 'reward-slot-1', status: 'eaten' }] }],
  ]
  it.each(invalid)('rejects %s explicitly', (_label, overrides) => {
    const input = snapshotData(overrides)
    if ('version' in overrides && overrides.version === undefined) delete input.version
    const text = JSON.stringify(input)
    expect(() => validateTreeSnapshot(input)).toThrow(TreeSnapshotValidationError)
    expect(JSON.stringify(input)).toBe(text)
  })

  it('rejects non-plain objects and non-objects', () => {
    for (const value of [null, 'snapshot', 3, [], new Date(), Object.assign(Object.create({ inherited: true }), snapshotData())]) {
      expect(() => validateTreeSnapshot(value)).toThrow(TreeSnapshotValidationError)
    }
  })

  it('accepts every captured fixture, and describes it without names', () => {
    for (const tree of Object.values(SCENE_FIXTURES)) {
      const snapshot = captureTreeSnapshot(GUEST, syntheticRepository(tree).repository, { now: NOW, timeZone: 'UTC' })
      expect(validateTreeSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
      expect(describeTreeSnapshot(snapshot)).toMatch(/^Music Tree stage [1-5], \d+ lea(f|ves)/)
      expect(describeTreeSnapshot(snapshot)).not.toContain(SNAPSHOT_SENTINELS.child)
    }
    expect(describeTreeSnapshot(validSnapshot())).toBe('Music Tree stage 3, 48 leaves, 2 completed-piece fruits, 1 reward fruit, 2 visiting music friends — 2026-12-01')
  })

  it('a fresh default state is not itself a snapshot', () => {
    expect(() => validateTreeSnapshot(createFreshState('2026-12-01'))).toThrow(TreeSnapshotValidationError)
  })
})
