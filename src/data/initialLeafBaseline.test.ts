import { describe, expect, it } from 'vitest'
import { selectDeveloperPreviewStage } from '../domain/developmentPreview'
import { INITIAL_EARNED_LEAF_COUNT, INITIAL_LEAF_BASELINE_VERSION } from '../domain/initialLeafBaseline'
import { calculatePracticeGrowth, createInitialTreeState } from '../domain/treeGrowthEngine'
import { createDemoState, createFreshState, createLocalRepository, STORAGE_KEY, type PersistedState } from './localRepository'
import { legacyDemo29 as literalLegacyDemo29, legacyFresh12, legacyFresh16, savedDemo16 } from '../test/fixtures/legacyBaselines'

class MemoryStorage {
  values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
}

// Historical states are literal snapshots, independent of the current factories.
const legacyDemo29 = () => literalLegacyDemo29() as unknown as Record<string, unknown>
const previousFresh12 = () => legacyFresh12() as unknown as Record<string, unknown>

// Existing saved trees keep every stored baseline value on every path
// (MUSIC-TREE-INITIAL-TWO-LEAVES-IMPL-001, plan §4.2). Fixtures are literal
// snapshots, never derived from the factories or the new-tree default.
const allPaths = (state: PersistedState) => {
  const stored = JSON.stringify(state)
  const storage = new MemoryStorage()
  storage.setItem(STORAGE_KEY, stored)
  const loaded = createLocalRepository(storage)
  const afterLoad = storage.getItem(STORAGE_KEY)!
  loaded.reload()
  const afterReload = storage.getItem(STORAGE_KEY)!
  const secondLoad = createLocalRepository(storage)
  const imported = createLocalRepository(new MemoryStorage())
  imported.restoreBackupJson(stored)
  const cloudCache = new MemoryStorage()
  createLocalRepository(cloudCache).loadSnapshot(stored)
  const hydrated = createLocalRepository(cloudCache)
  return {
    stored, afterLoad, afterReload,
    persisted: JSON.parse(afterLoad) as PersistedState,
    earned: [loaded, secondLoad, imported, hydrated].map((repository) => repository.getLeafState().earnedLeafCount),
    validates: imported.validateBackupJson(stored),
    importedBackup: JSON.parse(imported.exportBackupJson()) as PersistedState,
    hydratedCache: JSON.parse(cloudCache.getItem(STORAGE_KEY)!) as PersistedState,
  }
}

describe('initial earned leaf baseline', () => {
  it('uses one 2-leaf source of truth for a genuinely fresh repository profile', () => {
    expect(INITIAL_EARNED_LEAF_COUNT).toBe(2)
    expect(INITIAL_LEAF_BASELINE_VERSION).toBe(3)
    expect(createInitialTreeState().leafCount).toBe(INITIAL_EARNED_LEAF_COUNT)
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage)
    expect(repository.getTreeState().leafCount).toBe(2)
    expect(repository.getLeafState().earnedLeafCount).toBe(2)
    expect(repository.getLeafState().eventLeafCount).toBe(0)
    expect(repository.getCreatureCollection()).toEqual({ baselinePermanentLeafCount: 0, ownedCreatures: [] })
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toMatchObject({ migrationBaseEarnedLeafCount: 2, rewardReminderBaselineLeafCount: 2, initialLeafBaselineVersion: 3 })
    expect(repository.getChildProfile()).toMatchObject({ id: 'child_001' })
    expect(repository.getCurrentHealth()).toBe(80)
    expect(repository.getDailyWater()).toBe(0)
    expect(repository.getTreeState().stage).toBe(1)
    expect(repository.getPracticeRecords()).toEqual([])
    expect(repository.getHomeworkItems()).toEqual([])
    expect(repository.getLessonEvaluations()).toEqual([])
    expect(repository.getCompletedPieces()).toEqual([])
    expect(repository.getLearningCycles()).toEqual([])
    expect(repository.getRootAwards()).toEqual([])
    expect(repository.getParentRewards()).toEqual([])
    expect(repository.getRewardReminders()).toEqual([])
    expect(repository.getLeafGrowthEvents()).toEqual([])
    expect(repository.getVacationPeriods()).toEqual([])
  })

  it('keeps an untouched previous fresh 12-leaf tree at 12 on every path (frozen, never 16 or 2)', () => {
    const result = allPaths(legacyFresh12())
    expect(result.earned).toEqual([12, 12, 12, 12])
    expect(result.validates).toBe(true)
    expect(result.afterLoad).toBe(result.stored)
    expect(result.afterReload).toBe(result.stored)
    expect(result.persisted).toMatchObject({ migrationBaseEarnedLeafCount: 12, rewardReminderBaselineLeafCount: 12, initialLeafBaselineVersion: 1 })
    expect(result.persisted.treeState.leafCount).toBe(12)
    for (const saved of [result.importedBackup, result.hydratedCache]) {
      expect(saved).toMatchObject({ migrationBaseEarnedLeafCount: 12, rewardReminderBaselineLeafCount: 12, initialLeafBaselineVersion: 1 })
    }
  })

  it('preserves old-baseline states with genuine user progress', () => {
    const storage = new MemoryStorage()
    const state = previousFresh12()
    ;(state.practiceRecords as Array<Record<string, unknown>>).push({ id: 'real_practice', childId: 'child_001', date: '2026-08-03', minutes: 20, quality: 'focused', achievements: ['assigned_section'], customAchievement: '', improvement: 'none', parentNote: '', createdAt: '2026-08-03T12:00:00.000Z', updatedAt: '2026-08-03T12:00:00.000Z' })
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    const repository = createLocalRepository(storage)
    expect(repository.getLeafState()).toMatchObject({ migrationBaseEarnedLeafCount: 12, earnedLeafCount: 12 })
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).initialLeafBaselineVersion).toBe(1)

    const progressedStorage = new MemoryStorage()
    const progressed = previousFresh12()
    progressed.migrationBaseEarnedLeafCount = 20
    progressed.rewardReminderBaselineLeafCount = 20
    ;(progressed.treeState as Record<string, unknown>).leafCount = 20
    progressedStorage.setItem(STORAGE_KEY, JSON.stringify(progressed))
    expect(createLocalRepository(progressedStorage).getLeafState().earnedLeafCount).toBe(20)
  })

  it('keeps intentional demo content behind the explicit development reset', () => {
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage)
    expect(repository.getPracticeRecords()).toEqual([])
    repository.resetDemoData()
    expect(repository.getLeafState().earnedLeafCount).toBe(2)
    expect(repository.getLeafGrowthEvents()).toEqual([])
    expect(repository.getTreeState().leafCount).toBe(2)
    expect(repository.getCreatureCollection()).toEqual({ baselinePermanentLeafCount: 0, ownedCreatures: [] })
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toMatchObject({ migrationBaseEarnedLeafCount: 2, rewardReminderBaselineLeafCount: 2, initialLeafBaselineVersion: 3 })
    expect(repository.getPracticeRecords().length).toBeGreaterThan(0)
    expect(repository.getHomeworkItems().length).toBeGreaterThan(0)
    expect(repository.getCompletedPieces().length).toBeGreaterThan(0)
  })

  it('fresh reset and refresh remain genuinely fresh', () => {
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage)
    repository.resetDemoData()
    repository.clearStoredData()
    const refreshed = createLocalRepository(storage)
    expect(refreshed.getPracticeRecords()).toEqual([])
    expect(refreshed.getLeafState().earnedLeafCount).toBe(2)
    expect(refreshed.getCurrentHealth()).toBe(80)
  })

  it('export and import keep a new tree at 2 with marker 3', () => {
    const source = createLocalRepository(new MemoryStorage())
    const restored = createLocalRepository(new MemoryStorage())
    restored.restoreBackupJson(source.exportBackupJson())
    expect(restored.getLeafState().earnedLeafCount).toBe(2)
    expect(JSON.parse(restored.exportBackupJson())).toMatchObject({ migrationBaseEarnedLeafCount: 2, initialLeafBaselineVersion: 3 })
  })

  it('imports an existing 16-leaf backup into a new-default repository unchanged', () => {
    const restored = createLocalRepository(new MemoryStorage())
    restored.restoreBackupJson(JSON.stringify(legacyFresh16()))
    expect(restored.getLeafState().earnedLeafCount).toBe(16)
    expect(JSON.parse(restored.exportBackupJson())).toMatchObject({ migrationBaseEarnedLeafCount: 16, rewardReminderBaselineLeafCount: 16, initialLeafBaselineVersion: 2 })
  })

  it('keeps a new tree at 2 after an ineligible practice and after recalculation (never the engine floor 12)', () => {
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage, 'UTC')
    repository.savePracticeRecord({ date: new Date().toISOString().slice(0, 10), minutes: 1, quality: 'normal', achievements: [], customAchievement: '', improvement: 'none', parentNote: '' })
    expect(repository.getLeafState()).toMatchObject({ earnedLeafCount: 2, eventLeafCount: 0 })
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).treeState.leafCount).toBe(2)
    expect(repository.recalculateTreeStateFromHistory().leafCount).toBe(2)
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).treeState.leafCount).toBe(2)
    expect(createLocalRepository(storage, 'UTC').getTreeState().leafCount).toBe(2)
  })

  it('persists award days on top of the 2 initial leaves through recalculation', () => {
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage, 'UTC')
    repository.savePracticeRecord({ date: new Date().toISOString().slice(0, 10), minutes: 20, quality: 'focused', achievements: [], customAchievement: '', improvement: 'none', parentNote: '' })
    expect(repository.getLeafState()).toMatchObject({ migrationBaseEarnedLeafCount: 2, eventLeafCount: 1, earnedLeafCount: 3 })
    expect(repository.recalculateTreeStateFromHistory().leafCount).toBe(3)
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).treeState.leafCount).toBe(3)
  })

  it('Developer Preview changes only the visual stage and persists no leaf value', () => {
    const storage = new MemoryStorage()
    const repository = createLocalRepository(storage)
    expect(selectDeveloperPreviewStage(1, 5, true)).toBe(5)
    expect(repository.getLeafState().earnedLeafCount).toBe(2)
    expect(createLocalRepository(storage).getLeafState().earnedLeafCount).toBe(2)
    expect(createLocalRepository(storage).getPracticeRecords()).toEqual([])
  })

  it('keeps the fresh and demo factories purposefully separate', () => {
    expect(createFreshState().practiceRecords).toEqual([])
    expect(createFreshState().leafGrowthEvents).toEqual([])
    expect(createDemoState().practiceRecords.length).toBeGreaterThan(0)
  })

  it('keeps the exact untouched legacy demo at 29 on every path (frozen, never 16 or 2)', () => {
    const result = allPaths(literalLegacyDemo29())
    expect(result.earned).toEqual([29, 29, 29, 29])
    expect(result.validates).toBe(true)
    expect(result.afterLoad).toBe(result.stored)
    expect(result.afterReload).toBe(result.stored)
    expect(result.persisted).toMatchObject({ migrationBaseEarnedLeafCount: 29, rewardReminderBaselineLeafCount: 29 })
    expect(result.persisted.initialLeafBaselineVersion).toBeUndefined()
    expect(result.persisted.treeState.leafCount).toBe(29)
    for (const saved of [result.importedBackup, result.hydratedCache]) {
      expect(saved).toMatchObject({ migrationBaseEarnedLeafCount: 29, rewardReminderBaselineLeafCount: 29 })
      expect(saved.initialLeafBaselineVersion).toBeUndefined()
    }
  })

  it('preserves genuine progress above 16 instead of broadly rewriting 29', () => {
    const storage = new MemoryStorage()
    const state = legacyDemo29()
    const records = state.practiceRecords as Array<Record<string, unknown>>
    records.push({ ...records[0], id: 'real_user_practice', date: '2026-08-03' })
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    const repository = createLocalRepository(storage)
    expect(repository.getLeafState().earnedLeafCount).toBe(29)
  })

  it('does not alter the unrelated active leaf-growth rule', () => {
    // Engine-floor fixture: an explicit 16-leaf tree, independent of the new-tree default.
    const initial = { ...createInitialTreeState(), leafCount: 16 }
    const result = calculatePracticeGrowth(initial, { id: 'practice', childId: 'child', date: '2026-08-05', minutes: 20, quality: 'focused', achievements: ['assigned_section'], customAchievement: '', improvement: 'none', parentNote: '', createdAt: 'now', updatedAt: 'now' })
    expect(result.updatedState.leafCount).toBe(16)
    expect(result.changes.some((change) => change.type === 'leaf')).toBe(false)
  })
})

describe('existing saved trees keep their stored baseline', () => {
  it.each([
    ['untouched 16-leaf tree (marker 2)', legacyFresh16, 16, 2],
    ['saved 16-leaf developer demo (marker 2)', savedDemo16, 16, 2],
  ] as const)('%s stays exactly as stored on load, reload, import and cloud hydration', (_name, fixture, leaves, marker) => {
    const result = allPaths(fixture())
    expect(result.earned).toEqual([leaves, leaves, leaves, leaves])
    expect(result.validates).toBe(true)
    expect(result.afterLoad).toBe(result.stored)
    expect(result.afterReload).toBe(result.stored)
    expect(result.persisted).toMatchObject({ migrationBaseEarnedLeafCount: leaves, rewardReminderBaselineLeafCount: leaves, initialLeafBaselineVersion: marker })
    expect(result.persisted.treeState.leafCount).toBe(leaves)
    for (const saved of [result.importedBackup, result.hydratedCache]) {
      expect(saved).toMatchObject({ migrationBaseEarnedLeafCount: leaves, rewardReminderBaselineLeafCount: leaves, initialLeafBaselineVersion: marker })
    }
  })

  it('keeps an arbitrary progressed baseline and its award events byte-identical', () => {
    const state = legacyFresh16()
    state.migrationBaseEarnedLeafCount = 37
    state.rewardReminderBaselineLeafCount = 37
    state.treeState.leafCount = 41
    state.leafGrowthEvents = [1, 2, 3, 4].map((day) => ({ id: `leaf_growth_child_001_2026-11-0${day}`, childId: 'child_001', date: `2026-11-0${day}`, sourceWater: 3, sourceHealth: 80, createdAt: `2026-11-0${day}T12:00:00.000Z` }))
    const result = allPaths(state)
    expect(result.earned).toEqual([41, 41, 41, 41])
    expect(result.afterLoad).toBe(result.stored)
    expect(result.afterReload).toBe(result.stored)
    expect(result.importedBackup.migrationBaseEarnedLeafCount).toBe(37)
    expect(result.hydratedCache.migrationBaseEarnedLeafCount).toBe(37)
  })

  it('fills absent baseline fields once from the saved leaf count, then stays byte-stable', () => {
    const state = legacyFresh16() as Partial<PersistedState> & Pick<PersistedState, 'treeState'>
    delete state.migrationBaseEarnedLeafCount
    delete state.rewardReminderBaselineLeafCount
    delete state.initialLeafBaselineVersion
    delete state.creatureCollection
    state.treeState.leafCount = 23
    const result = allPaths(state as PersistedState)
    expect(result.earned).toEqual([23, 23, 23, 23])
    expect(result.persisted).toMatchObject({ migrationBaseEarnedLeafCount: 23, rewardReminderBaselineLeafCount: 23 })
    expect(result.persisted.initialLeafBaselineVersion).toBeUndefined()
    expect(result.afterReload).toBe(result.afterLoad)
    const again = new MemoryStorage()
    again.setItem(STORAGE_KEY, result.afterLoad)
    createLocalRepository(again)
    expect(again.getItem(STORAGE_KEY)).toBe(result.afterLoad)
  })
})
