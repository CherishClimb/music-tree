import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TreeStructure } from '../components/tree/TreeStructure'
import { MusicTree } from '../components/tree/MusicTree'
import { createDemoState, createLocalRepository, derivePracticeStats, STORAGE_KEY } from '../data/localRepository'
import { createMusicFruitRenderPlan } from './fruitRendering'
import { TREE_STAGE_BLUEPRINTS, type TreeStage } from './treeStageBlueprints'

const STAGES = [1, 2, 3, 4, 5] as const
const FIXED_FRUIT_CAPACITY: Record<TreeStage, number> = { 1: 0, 2: 0, 3: 3, 4: 6, 5: 10 }
const fruitMarkup = (stage: TreeStage, fruitCount: number, onFruitSelect?: (slotId: string) => void) =>
  renderToStaticMarkup(<svg><TreeStructure stage={stage} flowerCount={0} fruitCount={fruitCount} crownTransform="" onFruitSelect={onFruitSelect} /></svg>)

describe('completed-piece Music Fruit capacity', () => {
  // TREE-RENDER-FIX-001 (D3): only the fixed slots are drawn; there are no
  // numbered overflow pentagons. Earned fruit stays in saved progress.
  it.each(STAGES)('draws Stage %i fruit only in its fixed slots, up to capacity', (stage) => {
    expect(TREE_STAGE_BLUEPRINTS[stage].allowFruitOverflow).toBe(false)
    expect(TREE_STAGE_BLUEPRINTS[stage].availableFruitSlotIds).toHaveLength(FIXED_FRUIT_CAPACITY[stage])
    for (const count of [0, 1, FIXED_FRUIT_CAPACITY[stage], FIXED_FRUIT_CAPACITY[stage] + 1, 15, 1_000]) {
      const plan = createMusicFruitRenderPlan(stage, count)
      expect(plan.fixedSlotCapacity).toBe(FIXED_FRUIT_CAPACITY[stage])
      expect(plan.fruits.map((fruit) => fruit.id)).toEqual(TREE_STAGE_BLUEPRINTS[stage].availableFruitSlotIds.slice(0, count))
      expect(plan.clusters).toEqual([])
      expect((fruitMarkup(stage, count).match(/class="crystal-fruit"/g) ?? []).length).toBe(Math.min(count, FIXED_FRUIT_CAPACITY[stage]))
    }
  })

  it.each(STAGES)('never renders overflow cluster or count markup at Stage %i for 0-1000 fruits', (stage) => {
    // TreeStructure draws fruit only from this plan, so every count above the
    // fixed capacity draws exactly what the capacity does.
    const capacity = FIXED_FRUIT_CAPACITY[stage]
    for (let count = 0; count <= 1_000; count += 1) {
      expect(createMusicFruitRenderPlan(stage, count)).toEqual(createMusicFruitRenderPlan(stage, Math.min(count, capacity)))
    }
    for (let count = 0; count <= 1_000; count += count <= capacity + 2 ? 1 : 50) {
      const markup = fruitMarkup(stage, count)
      expect(markup).not.toContain('music-fruit-cluster')
      expect(markup).not.toContain('data-fruit-count=')
      expect(markup).not.toContain('music-fruit-count')
    }
    const tree = renderToStaticMarkup(<MusicTree treeState={{ ...createDemoState().treeState, stage, fruitCount: 1_000 }} />)
    expect(tree).not.toContain('music-fruit-cluster')
    expect(tree).not.toContain('data-fruit-count=')
  })

  it('is deterministic across refresh and import-equivalent replay', () => {
    expect(createMusicFruitRenderPlan(4, 93)).toEqual(createMusicFruitRenderPlan(4, 93))
  })

  it('keeps fixed fruit interactive with a 44px hit target and no overflow fruit', () => {
    const onSelect = vi.fn()
    const markup = fruitMarkup(5, 30, onSelect)
    expect(markup).toContain('crystal-fruit interactive-tree-item')
    expect(markup).toContain('class="fruit-hit-target" r="22"')
    expect((markup.match(/class="fruit-hit-target"/g) ?? []).length).toBe(FIXED_FRUIT_CAPACITY[5])
    expect(markup).not.toContain('music-fruit-cluster')
    expect(markup).not.toContain('claim')
  })

  it.each(STAGES)('keeps saved fruit, pieces, rewards and the backup byte-identical through load and reload at Stage %i', (stage) => {
    const state = createDemoState()
    state.treeState = { ...state.treeState, ...derivePracticeStats(state.practiceRecords), stage, fruitCount: 15, leafCount: 29 }
    state.completedPieces = Array.from({ length: 15 }, (_, index) => ({ ...state.completedPieces[0], id: `saved_piece_${index}` }))
    state.treeState.completedPieces = state.completedPieces.map((piece) => piece.id)
    const values = new Map([[STORAGE_KEY, JSON.stringify(state)]])
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: () => { throw new Error('Progress must not be deleted') } }
    const repository = createLocalRepository(storage)
    repository.grantParentReward('Family movie night', 'apple')
    const original = repository.exportBackupJson()
    const saved = values.get(STORAGE_KEY)
    const rewards = repository.getParentRewards()
    repository.reload()
    const reopened = createLocalRepository(storage)
    for (const repo of [repository, reopened]) {
      expect(repo.getLoadWarning()).toBeNull()
      renderToStaticMarkup(<MusicTree treeState={repo.getTreeState()} parentRewards={repo.getParentRewards()} />)
      expect(repo.exportBackupJson()).toBe(original)
      expect(repo.getTreeState()).toMatchObject({ stage, fruitCount: 15 })
      expect(repo.getCompletedPieces()).toEqual(state.completedPieces)
      expect(repo.getParentRewards()).toEqual(rewards)
    }
    expect(values.get(STORAGE_KEY)).toBe(saved)
    expect([...values.keys()]).toEqual([STORAGE_KEY])
  })
})
