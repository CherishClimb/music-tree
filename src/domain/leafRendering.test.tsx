import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TreeLeaves } from '../components/tree/TreeLeaves'
import { MusicTree } from '../components/tree/MusicTree'
import { createInitialTreeState } from './treeGrowthEngine'
import { REWARD_FRUIT_SLOTS } from './parentReward'
import { selectLeafState } from './leafGrowth'
import { BRANCH_CURVES, branchPoint, createLeafRenderPlan } from './leafRendering'
import { TREE_BRANCHES, TREE_FRUIT_SLOTS, TREE_STAGE_BLUEPRINTS, type TreeStage } from './treeStageBlueprints'

const identity = (plan: ReturnType<typeof createLeafRenderPlan>) => ({
  leaves: plan.leaves.map(({ id, x, y, branchId }) => ({ id, x, y, branchId })),
  clusters: plan.clusters.map(({ id, x, y, branchId, representedLeafCount }) => ({ id, x, y, branchId, representedLeafCount })),
})

describe('unlimited deterministic leaf rendering', () => {
  it('uses stable fixed slots below and at fixed capacity', () => {
    const capacity = createLeafRenderPlan(5, 10_000).fixedSlotCapacity
    const below = createLeafRenderPlan(5, capacity - 1)
    const at = createLeafRenderPlan(5, capacity)
    expect(below.representedLeafCount).toBe(capacity - 1)
    expect(at.representedLeafCount).toBe(capacity)
    expect(at.clusters).toHaveLength(0)
    expect(at.leaves.slice(0, below.leaves.length).map((leaf) => leaf.id)).toEqual(below.leaves.map((leaf) => leaf.id))
  })

  it('adds deterministic generated leaves immediately above capacity', () => {
    const capacity = createLeafRenderPlan(5, 10_000).fixedSlotCapacity
    const plan = createLeafRenderPlan(5, capacity + 7)
    expect(plan.representedLeafCount).toBe(capacity + 7)
    expect(plan.leaves.slice(capacity).map((leaf) => leaf.id)).toEqual([
      'generated_leaf_s5_0001', 'generated_leaf_s5_0002', 'generated_leaf_s5_0003', 'generated_leaf_s5_0004', 'generated_leaf_s5_0005', 'generated_leaf_s5_0006', 'generated_leaf_s5_0007',
    ])
  })

  it('uses bounded clusters while preserving a significantly larger exact count', () => {
    const plan = createLeafRenderPlan(5, 1_000)
    expect(plan.representedLeafCount).toBe(1_000)
    expect(plan.clusters).toHaveLength(8)
    expect(plan.leaves.length).toBe(plan.fixedSlotCapacity + 24)
    expect(plan.clusters.every((cluster) => cluster.representedLeafCount > 1)).toBe(true)
  })

  it('produces identical ids and coordinates after refresh or import-equivalent replay', () => {
    expect(identity(createLeafRenderPlan(4, 347))).toEqual(identity(createLeafRenderPlan(4, 347)))
  })

  it('keeps all overflow visuals away from Music Fruit and Parent Reward Fruit centers', () => {
    const plan = createLeafRenderPlan(5, 1_000)
    const overflow = [...plan.leaves.filter((leaf) => leaf.generated), ...plan.clusters]
    for (const leaf of overflow) {
      for (const fruit of [...TREE_FRUIT_SLOTS, ...REWARD_FRUIT_SLOTS]) expect(Math.hypot(leaf.x - fruit.x, leaf.y - fruit.y)).toBeGreaterThanOrEqual(31)
    }
  })

  it('keeps earned totals across stage plans and renders the remaining punished balance', () => {
    const earned = 175
    expect(createLeafRenderPlan(2, earned).representedLeafCount).toBe(earned)
    expect(createLeafRenderPlan(5, earned).representedLeafCount).toBe(earned)
    const leafState = selectLeafState({ migrationBaseEarnedLeafCount: earned, events: [], childId: 'child-1', health: 40, appliedPunishmentLoss: 10 })
    const plan = createLeafRenderPlan(5, leafState.visibleLeafCount)
    expect(plan.representedLeafCount).toBe(leafState.visibleLeafCount)
    expect(plan.representedLeafCount).toBe(165)
    expect(leafState.earnedLeafCount).toBe(earned)
  })

  it('marks overflow as non-interactive while keeping leaf totals in SVG output', () => {
    const markup = renderToStaticMarkup(<svg><TreeLeaves stage={5} leafCount={1_000} /></svg>)
    expect(markup).toContain('leaf-overflow-cluster')
    expect(markup).toContain('data-leaf-count=')
    expect(markup).not.toContain('role="button"')
  })
})

// Shortest distance from a point to a branch centre line (dense polyline).
const distanceToBranch = (branchId: string, x: number, y: number) => {
  const curve = BRANCH_CURVES.get(branchId)!
  let best = Infinity
  let previous = branchPoint(curve, 0)
  for (let step = 1; step <= 400; step += 1) {
    const next = branchPoint(curve, step / 400)
    const dx = next.x - previous.x
    const dy = next.y - previous.y
    const t = Math.max(0, Math.min(1, ((x - previous.x) * dx + (y - previous.y) * dy) / (dx * dx + dy * dy)))
    best = Math.min(best, Math.hypot(x - (previous.x + t * dx), y - (previous.y + t * dy)))
    previous = next
  }
  return best
}
const STAGES = [1, 2, 3, 4, 5] as const
const visibleUnlockedBranches = (stage: TreeStage) => new Set(TREE_BRANCHES.filter((branch) => branch.visible !== false && TREE_STAGE_BLUEPRINTS[stage].branchIds.includes(branch.id)).map((branch) => branch.id))
const FRUIT_CENTRES = [...TREE_FRUIT_SLOTS, ...REWARD_FRUIT_SLOTS]

describe('branch-attached leaves (TREE-RENDER-FIX-001)', () => {
  it.each(STAGES)('attaches every Stage %i overflow leaf and cluster to its own branch with a short stem', (stage) => {
    const capacity = createLeafRenderPlan(stage, 10_000).fixedSlotCapacity
    const branches = visibleUnlockedBranches(stage)
    for (const count of [capacity, capacity + 7, 60, 120, 1_000]) {
      const plan = createLeafRenderPlan(stage, count)
      const overflow = Math.max(0, count - capacity)
      // Counts, ids and their order are unchanged by the placement.
      expect(plan.representedLeafCount).toBe(count)
      expect(plan.leaves.filter((leaf) => !leaf.generated)).toHaveLength(Math.min(count, capacity))
      expect(plan.leaves.filter((leaf) => leaf.generated).map((leaf) => leaf.id)).toEqual(Array.from({ length: Math.min(overflow, 24) }, (_, index) => `generated_leaf_s${stage}_${String(index + 1).padStart(4, '0')}`))
      expect(plan.clusters.map((cluster) => cluster.id)).toEqual(Array.from({ length: Math.min(Math.max(0, overflow - 24), 8) }, (_, index) => `leaf_cluster_s${stage}_${String(index + 1).padStart(2, '0')}`))
      for (const item of [...plan.leaves.filter((leaf) => leaf.generated), ...plan.clusters]) {
        expect(branches.has(item.branchId), `${item.id} on ${item.branchId}`).toBe(true)
        expect(distanceToBranch(item.branchId, item.attachmentX, item.attachmentY), `${item.id} attachment`).toBeLessThanOrEqual(6)
        expect(Math.hypot(item.x - item.attachmentX, item.y - item.attachmentY), `${item.id} stem`).toBeLessThanOrEqual(24)
        for (const fruit of FRUIT_CENTRES) expect(Math.hypot(item.x - fruit.x, item.y - fruit.y), `${item.id} near ${fruit.id}`).toBeGreaterThanOrEqual(31)
      }
    }
  })

  it.each(STAGES)('attaches every rendered Stage %i fixed slot within 8 px of its own branch', (stage) => {
    const branches = visibleUnlockedBranches(stage)
    for (const slot of createLeafRenderPlan(stage, 10_000).leaves.filter((leaf) => !leaf.generated)) {
      expect(branches.has(slot.branchId), `${slot.id} on ${slot.branchId}`).toBe(true)
      // PO decision (2026-12-01): leaf_slot_15 stays as authored. It is assigned to
      // branch_right_upper but sits on the tip of the visible branch_right_main.
      const branchId = slot.id === 'leaf_slot_15' ? 'branch_right_main' : slot.branchId
      expect(distanceToBranch(branchId, slot.attachmentX, slot.attachmentY), slot.id).toBeLessThanOrEqual(8)
    }
  })
})

describe('no visible numbers on the tree (TREE-RENDER-FIX-001 cycle 2)', () => {
  const textContents = (markup: string) => [...markup.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1])

  it.each(STAGES)('renders no numeric text at Stage %i while keeping bunch artwork and exact totals', (stage) => {
    const capacity = createLeafRenderPlan(stage, 10_000).fixedSlotCapacity
    // Capacity, one generated leaf, a singleton bunch, small groups, 60, 120 and 1000.
    for (const leafCount of [capacity, capacity + 1, capacity + 25, capacity + 24 + 9, capacity + 24 + 100, 60, 120, 1_000]) {
      const plan = createLeafRenderPlan(stage, leafCount)
      for (const creatureState of ['hidden', 'nibbling'] as const) {
        const markup = renderToStaticMarkup(<MusicTree treeState={{ ...createInitialTreeState(), stage, leafCount, fruitCount: 1_000, creatureState }} />)
        for (const text of textContents(markup)) expect(text, `Stage ${stage}, ${leafCount} leaves`).not.toMatch(/\d/)
        expect(markup).not.toContain('leaf-cluster-count')
        expect(markup).not.toContain('music-fruit-count')
        const totals = [...markup.matchAll(/data-leaf-count="(\d+)"/g)].map((match) => Number(match[1]))
        expect(totals).toEqual(plan.clusters.map((cluster) => cluster.representedLeafCount))
        expect(plan.representedLeafCount).toBe(leafCount)
        // Each multi-leaf bunch keeps its three-leaf artwork.
        const groups = plan.clusters.filter((cluster) => cluster.representedLeafCount > 1).length
        expect((markup.match(/<ellipse cx="0" cy="-7" rx="8" ry="14"><\/ellipse>/g) ?? []).length).toBe(groups)
      }
    }
  })
})

describe('SVG gradient rendering context', () => {
  it('preserves native gradient casing and renders fragments inside SVG without React errors', () => {
    // A spy without a mock implementation still forwards every diagnostic.
    const errors = vi.spyOn(console, 'error')
    try {
      const fragment = renderToStaticMarkup(<svg><TreeLeaves stage={2} leafCount={52} /></svg>)
      const tree = renderToStaticMarkup(<MusicTree treeState={{ ...createInitialTreeState(), stage: 2, leafCount: 52 }} />)
      for (const markup of [fragment, tree]) {
        expect(markup).toMatch(/^<svg[ >]/)
        expect(markup).toContain('<defs><linearGradient')
        expect(markup).toContain('<stop offset="0%"')
        expect(markup).toContain('</linearGradient>')
        expect(markup).toMatch(/<\/svg>$/)
      }
      expect(errors).not.toHaveBeenCalled()
    } finally { errors.mockRestore() }
  })
})
