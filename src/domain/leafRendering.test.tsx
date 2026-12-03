import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TreeLeaves } from '../components/tree/TreeLeaves'
import { MusicTree } from '../components/tree/MusicTree'
import { createInitialTreeState } from './treeGrowthEngine'
import { REWARD_FRUIT_SLOTS } from './parentReward'
import { selectLeafState } from './leafGrowth'
import { BRANCH_CURVES, branchPoint, createLeafRenderPlan, VISUAL_CAPACITY } from './leafRendering'
import { TREE_BRANCHES, TREE_FRUIT_SLOTS, TREE_STAGE_BLUEPRINTS, type TreeStage } from './treeStageBlueprints'

// Whole trees are rendered for many counts; loaded machines exceed the 5 s default. Timing only.
vi.setConfig({ testTimeout: 60_000 })

const identity = (plan: ReturnType<typeof createLeafRenderPlan>) => ({
  leaves: plan.leaves.map(({ id, x, y, branchId }) => ({ id, x, y, branchId })),
  clusters: plan.clusters.map(({ id, x, y, branchId, representedLeafCount }) => ({ id, x, y, branchId, representedLeafCount })),
  leafScale: plan.leafScale,
})
// D3-A (adaptive leaf sizing): generated leaves keep clear of the fixed fruit the stage can draw and of every reward slot.
const drawableFruitCentres = (stage: TreeStage) => [...TREE_FRUIT_SLOTS.filter((slot) => TREE_STAGE_BLUEPRINTS[stage].availableFruitSlotIds.includes(slot.id)), ...REWARD_FRUIT_SLOTS]
const drawnCentre = (leaf: { x: number; y: number; attachmentX: number; attachmentY: number }, scale: number) => ({ x: leaf.attachmentX + (leaf.x - leaf.attachmentX) * scale, y: leaf.attachmentY + (leaf.y - leaf.attachmentY) * scale })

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
    expect(plan.drawnLeafCount).toBe(capacity + 7)
    // Positions carried from earlier stages keep their identity (adaptive leaf sizing, §5.1).
    expect(plan.leaves.slice(capacity).map((leaf) => leaf.id)).toEqual([
      'generated_leaf_s1_0002', 'generated_leaf_s1_0003', 'generated_leaf_s1_0005', 'generated_leaf_s1_0006', 'generated_leaf_s1_0009', 'generated_leaf_s1_0010', 'generated_leaf_s1_0011',
    ])
    expect(plan.leaves.slice(capacity).every((leaf) => leaf.generated && leaf.representedLeafCount === 1)).toBe(true)
  })

  it('draws a final canopy of individual leaves while preserving a significantly larger exact count', () => {
    const plan = createLeafRenderPlan(5, 1_000)
    expect(plan.representedLeafCount).toBe(1_000)
    expect(plan.totalLeafCount).toBe(1_000)
    expect(plan.clusters).toHaveLength(0)
    expect(plan.leaves).toHaveLength(VISUAL_CAPACITY[5])
    expect(plan.drawnLeafCount).toBe(VISUAL_CAPACITY[5])
    expect(plan.finalCanopy).toBe(true)
    expect(plan.leaves.every((leaf) => leaf.representedLeafCount === 1)).toBe(true)
    expect(identity(plan)).toEqual(identity(createLeafRenderPlan(5, VISUAL_CAPACITY[5])))
  })

  it('produces identical ids and coordinates after refresh or import-equivalent replay', () => {
    expect(identity(createLeafRenderPlan(4, 347))).toEqual(identity(createLeafRenderPlan(4, 347)))
  })

  it('keeps all generated leaves away from Music Fruit and Parent Reward Fruit centers', () => {
    const plan = createLeafRenderPlan(5, 1_000)
    const generated = plan.leaves.filter((leaf) => leaf.generated)
    expect(generated.length).toBeGreaterThan(0)
    // Stage 5 draws all ten fixed fruit slots, so D3-A reserves every fruit centre here.
    for (const leaf of generated) {
      for (const fruit of [...TREE_FRUIT_SLOTS, ...REWARD_FRUIT_SLOTS]) {
        expect(Math.hypot(leaf.x - fruit.x, leaf.y - fruit.y)).toBeGreaterThanOrEqual(31)
        const centre = drawnCentre(leaf, plan.leafScale)
        expect(Math.hypot(centre.x - fruit.x, centre.y - fruit.y)).toBeGreaterThanOrEqual(31)
      }
    }
  })

  it('keeps earned totals across stage plans and renders the remaining punished balance', () => {
    const earned = 175
    expect(createLeafRenderPlan(2, earned).representedLeafCount).toBe(earned)
    expect(createLeafRenderPlan(5, earned).representedLeafCount).toBe(earned)
    expect(createLeafRenderPlan(2, earned).totalLeafCount).toBe(earned)
    expect(createLeafRenderPlan(2, earned).drawnLeafCount).toBe(VISUAL_CAPACITY[2])
    const leafState = selectLeafState({ migrationBaseEarnedLeafCount: earned, events: [], childId: 'child-1', health: 40, appliedPunishmentLoss: 10 })
    const plan = createLeafRenderPlan(5, leafState.visibleLeafCount)
    expect(plan.representedLeafCount).toBe(leafState.visibleLeafCount)
    expect(plan.representedLeafCount).toBe(165)
    expect(plan.totalLeafCount).toBe(165)
    expect(plan.drawnLeafCount).toBe(VISUAL_CAPACITY[5])
    expect(leafState.earnedLeafCount).toBe(earned)
  })

  it('marks a final canopy as non-interactive and draws no bunches', () => {
    const markup = renderToStaticMarkup(<svg><TreeLeaves stage={5} leafCount={1_000} onLeafSelect={() => {}} /></svg>)
    expect(markup).not.toContain('leaf-overflow-cluster')
    expect(markup).not.toContain('data-leaf-count=')
    expect(markup).not.toContain('role="button"')
    expect((markup.match(/class="leaf-silhouette"/g) ?? []).length).toBe(VISUAL_CAPACITY[5])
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

describe('branch-attached leaves (TREE-RENDER-FIX-001)', () => {
  it.each(STAGES)('attaches every Stage %i generated leaf to its own branch with a short stem', (stage) => {
    const capacity = createLeafRenderPlan(stage, 10_000).fixedSlotCapacity
    const visual = VISUAL_CAPACITY[stage]
    const branches = visibleUnlockedBranches(stage)
    const fruitCentres = drawableFruitCentres(stage)
    const finalIds = createLeafRenderPlan(stage, visual).leaves.map((leaf) => leaf.id)
    for (const count of [capacity, capacity + 7, 60, 120, 1_000]) {
      const plan = createLeafRenderPlan(stage, count)
      const drawn = Math.min(count, visual)
      // Exact totals; drawn ids are the stage's growth sequence prefix (V - C generated leaves at most).
      expect(plan.representedLeafCount).toBe(count)
      expect(plan.totalLeafCount).toBe(count)
      expect(plan.drawnLeafCount).toBe(drawn)
      expect(plan.clusters).toEqual([])
      expect(plan.leaves.filter((leaf) => !leaf.generated)).toHaveLength(Math.min(count, capacity))
      expect(plan.leaves.filter((leaf) => leaf.generated)).toHaveLength(Math.max(0, drawn - capacity))
      expect(plan.leaves.map((leaf) => leaf.id)).toEqual(finalIds.slice(0, drawn))
      for (const item of plan.leaves.filter((leaf) => leaf.generated)) {
        expect(branches.has(item.branchId), `${item.id} on ${item.branchId}`).toBe(true)
        expect(distanceToBranch(item.branchId, item.attachmentX, item.attachmentY), `${item.id} attachment`).toBeLessThanOrEqual(6)
        expect(Math.hypot(item.x - item.attachmentX, item.y - item.attachmentY), `${item.id} stem`).toBeLessThanOrEqual(24)
        const centre = drawnCentre(item, plan.leafScale)
        for (const fruit of fruitCentres) expect(Math.hypot(centre.x - fruit.x, centre.y - fruit.y), `${item.id} near ${fruit.id}`).toBeGreaterThanOrEqual(31)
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

  it.each(STAGES)('renders no numeric text at Stage %i, no bunches and exact totals', (stage) => {
    const capacity = createLeafRenderPlan(stage, 10_000).fixedSlotCapacity
    const visual = VISUAL_CAPACITY[stage]
    // Capacity, one generated leaf, the visual capacity and one above it, 60, 120 and 1000.
    for (const leafCount of [capacity, capacity + 1, visual, visual + 1, capacity + 24 + 100, 60, 120, 1_000]) {
      const plan = createLeafRenderPlan(stage, leafCount)
      for (const creatureState of ['hidden', 'nibbling'] as const) {
        const markup = renderToStaticMarkup(<MusicTree treeState={{ ...createInitialTreeState(), stage, leafCount, fruitCount: 1_000, creatureState }} />)
        for (const text of textContents(markup)) expect(text, `Stage ${stage}, ${leafCount} leaves`).not.toMatch(/\d/)
        expect(markup).not.toContain('leaf-cluster-count')
        expect(markup).not.toContain('music-fruit-count')
        expect(markup).not.toContain('data-leaf-count=')
        expect(markup).not.toContain('leaf-overflow-cluster')
        expect(plan.representedLeafCount).toBe(leafCount)
        expect(plan.totalLeafCount).toBe(leafCount)
        // Every drawn leaf is one crystal leaf; no three-leaf bunch artwork remains.
        expect((markup.match(/class="leaf-silhouette"/g) ?? []).length).toBe(Math.min(leafCount, visual))
        expect(markup).not.toContain('<ellipse cx="0" cy="-7" rx="8" ry="14">')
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
