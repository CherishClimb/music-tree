// MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001: reviewed Set A capacities, D2-A fixed slots,
// D3-A fruit reserve. Presentation only; the real leaf total stays in plan and data.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { TreeLeaves } from '../components/tree/TreeLeaves'
import { withOriginalLeafColors } from '../test/fixtures/originalLeafColors'
import { selectLeafState } from './leafGrowth'
import { adaptiveLeafScale, BRANCH_CURVES, branchPoint, createLeafRenderPlan, generatedLeafSequence, MIN_LEAF_SCALE, VISUAL_CAPACITY, visualCapacity, type LeafRenderPlan } from './leafRendering'
import { REWARD_FRUIT_SLOTS } from './parentReward'
import { TREE_BRANCHES, TREE_FRUIT_SLOTS, TREE_STAGE_BLUEPRINTS, type TreeStage } from './treeStageBlueprints'

// Many full leaf layers are rendered server-side; slow machines exceed the 5 s default. Timing only.
vi.setConfig({ testTimeout: 120_000 })

const STAGES = [1, 2, 3, 4, 5] as const
const CAPACITY: Record<TreeStage, number> = { 1: 14, 2: 24, 3: 36, 4: 50, 5: 58 }
const SET_A: Record<TreeStage, number> = { 1: 28, 2: 42, 3: 54, 4: 75, 5: 87 }
const FINAL_SCALE: Record<TreeStage, number> = { 1: 0.758, 2: 0.799, 3: 0.85, 4: 0.85, 5: 0.85 }
const LARGE_COUNTS = [500, 1_000, 5_000]

type Attached = { x: number; y: number; attachmentX: number; attachmentY: number }
const drawnCentre = (leaf: Attached, scale: number) => ({ x: leaf.attachmentX + (leaf.x - leaf.attachmentX) * scale, y: leaf.attachmentY + (leaf.y - leaf.attachmentY) * scale })
const drawableFruit = (stage: TreeStage) => [...TREE_FRUIT_SLOTS.filter((slot) => TREE_STAGE_BLUEPRINTS[stage].availableFruitSlotIds.includes(slot.id)), ...REWARD_FRUIT_SLOTS]
const visibleUnlockedBranches = (stage: TreeStage) => new Set(TREE_BRANCHES.filter((branch) => branch.visible !== false && TREE_STAGE_BLUEPRINTS[stage].branchIds.includes(branch.id)).map((branch) => branch.id))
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
/** Everything the drawing depends on (placement record, identity, size, colour, scale). */
const drawing = (plan: LeafRenderPlan) => ({ leaves: plan.leaves, clusters: plan.clusters, leafScale: plan.leafScale, drawnLeafCount: plan.drawnLeafCount, visualCapacity: plan.visualCapacity, fixedSlotCapacity: plan.fixedSlotCapacity })
const leafLayer = (stage: TreeStage, leafCount: number, idPrefix = '') => renderToStaticMarkup(<svg><TreeLeaves stage={stage} leafCount={leafCount} idPrefix={idPrefix} /></svg>)
const sha256 = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join('')

describe('sizing formula and bounds', () => {
  it('keeps 100 % at or below capacity and follows the -0.4 exponent above it', () => {
    for (let count = 0; count <= 100; count += 1) expect(adaptiveLeafScale(count, 100)).toBe(1)
    expect([125, 150, 175, 200, 300].map((count) => adaptiveLeafScale(count, 100))).toEqual([0.915, 0.85, 0.799, 0.758, 0.644])
    expect(adaptiveLeafScale(358, 100)).toBe(0.6)
  })

  it('never leaves the 60 % to 100 % band and never grows with more leaves', () => {
    let previous = 1
    for (let count = 0; count <= 2_000; count += 1) {
      const scale = adaptiveLeafScale(count, 50)
      expect(scale).toBeGreaterThanOrEqual(MIN_LEAF_SCALE)
      expect(scale).toBeLessThanOrEqual(1)
      expect(scale).toBeLessThanOrEqual(previous)
      previous = scale
    }
    expect(adaptiveLeafScale(500, 50)).toBe(0.6)
    expect(adaptiveLeafScale(5_000, 50)).toBe(0.6)
  })

  it('normalises like the existing renderer (non-negative integers) and rounds to 0.001', () => {
    expect(adaptiveLeafScale(-5, 14)).toBe(1)
    expect(adaptiveLeafScale(15.9, 14)).toBe(adaptiveLeafScale(15, 14))
    for (let count = 15; count <= 200; count += 1) expect(Math.round(adaptiveLeafScale(count, 14) * 1000)).toBe(adaptiveLeafScale(count, 14) * 1000)
  })
})

describe('visual capacity (reviewed Set A)', () => {
  it.each(STAGES)('Stage %i draws at most its Set A capacity with the reviewed final size', (stage) => {
    const plan = createLeafRenderPlan(stage, 0)
    expect(plan.fixedSlotCapacity).toBe(CAPACITY[stage])
    expect(VISUAL_CAPACITY[stage]).toBe(SET_A[stage])
    expect(visualCapacity(stage)).toBe(SET_A[stage])
    expect(plan.visualCapacity).toBe(SET_A[stage])
    // Enough generated positions exist; V is a visual choice, not a packing limit.
    expect(SET_A[stage]).toBeLessThanOrEqual(CAPACITY[stage] + generatedLeafSequence(stage).length)
    expect(createLeafRenderPlan(stage, SET_A[stage]).leafScale).toBe(FINAL_SCALE[stage])
    expect(adaptiveLeafScale(SET_A[stage], CAPACITY[stage])).toBeGreaterThanOrEqual(MIN_LEAF_SCALE)
  })

  it('never decreases from one stage to the next', () => {
    for (const stage of [1, 2, 3, 4] as const) expect(VISUAL_CAPACITY[(stage + 1) as TreeStage]).toBeGreaterThanOrEqual(VISUAL_CAPACITY[stage])
  })
})

describe('exact totals versus drawn leaves', () => {
  it.each(STAGES)('Stage %i draws min(N, V) leaves and keeps the exact total N', (stage) => {
    for (const count of [...Array.from({ length: 10 * CAPACITY[stage] + 1 }, (_, index) => index), ...LARGE_COUNTS]) {
      const plan = createLeafRenderPlan(stage, count)
      expect(plan.totalLeafCount).toBe(count)
      expect(plan.representedLeafCount).toBe(count)
      expect(plan.drawnLeafCount).toBe(Math.min(count, SET_A[stage]))
      expect(plan.leaves).toHaveLength(plan.drawnLeafCount)
      expect(plan.clusters).toEqual([])
      expect(plan.finalCanopy).toBe(count > SET_A[stage])
      expect(plan.leafScale).toBe(adaptiveLeafScale(plan.drawnLeafCount, CAPACITY[stage]))
      expect(new Set(plan.leaves.map((leaf) => leaf.id)).size).toBe(plan.leaves.length)
    }
  })

  it('keeps a punished remaining balance exact and reads it from the existing selector only', () => {
    const leafState = selectLeafState({ migrationBaseEarnedLeafCount: 300, events: [], childId: 'child-1', health: 40, appliedPunishmentLoss: 5 })
    const plan = createLeafRenderPlan(1, leafState.visibleLeafCount)
    expect(leafState).toMatchObject({ earnedLeafCount: 300, visibleLeafCount: 295 })
    expect(plan.totalLeafCount).toBe(295)
    expect(plan.drawnLeafCount).toBe(28)
  })
})

describe('final canopy above V', () => {
  it.each(STAGES)('Stage %i draws exactly the canopy at V for every larger count', (stage) => {
    const visual = SET_A[stage]
    const atV = drawing(createLeafRenderPlan(stage, visual))
    for (const count of [...Array.from({ length: 10 * CAPACITY[stage] - visual }, (_, index) => visual + 1 + index), ...LARGE_COUNTS]) {
      expect(drawing(createLeafRenderPlan(stage, count)), `Stage ${stage}, ${count} leaves`).toEqual(atV)
    }
  })

  it.each(STAGES)('Stage %i leaf-layer markup above V is byte-identical to the markup at V, with no bunches or numbers', (stage) => {
    const visual = SET_A[stage]
    for (const idPrefix of ['', 'welcome-scene-']) {
      const atV = leafLayer(stage, visual, idPrefix)
      expect((atV.match(/class="leaf-silhouette"/g) ?? []).length).toBe(visual)
      for (const count of [visual + 1, visual + 2, 2 * visual, 10 * CAPACITY[stage], ...LARGE_COUNTS]) expect(leafLayer(stage, count, idPrefix), `${count}`).toBe(atV)
      expect(atV).not.toContain('leaf-overflow-cluster')
      expect(atV).not.toContain('data-leaf-count')
      expect(atV).not.toContain('<text')
    }
  })
})

describe('growth below V', () => {
  it.each(STAGES)('Stage %i keeps every placement record when a leaf is added and only shrinks along the stems', (stage) => {
    let previous = createLeafRenderPlan(stage, 0)
    for (let count = 1; count <= SET_A[stage]; count += 1) {
      const plan = createLeafRenderPlan(stage, count)
      expect(plan.leaves.slice(0, previous.leaves.length)).toEqual(previous.leaves)
      expect(plan.leafScale).toBeLessThanOrEqual(previous.leafScale)
      for (const [index, leaf] of previous.leaves.entries()) {
        const before = drawnCentre(leaf, previous.leafScale)
        const after = drawnCentre(plan.leaves[index], plan.leafScale)
        // The attachment stays put; the drawn centre moves by at most stem x size step.
        expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThanOrEqual(0.65)
      }
      previous = plan
    }
  })
})

describe('stage transitions (existing stage rules decide the stage)', () => {
  it('never reduces drawn leaves at an unchanged count and keeps carried leaves in place', () => {
    for (let count = 0; count <= 200; count += 1) {
      for (const stage of [1, 2, 3, 4] as const) {
        const before = createLeafRenderPlan(stage, count)
        const after = createLeafRenderPlan((stage + 1) as TreeStage, count)
        expect(after.drawnLeafCount).toBeGreaterThanOrEqual(before.drawnLeafCount)
        expect(after.totalLeafCount).toBe(before.totalLeafCount)
        const next = new Map(after.leaves.map((leaf) => [leaf.id, leaf]))
        for (const leaf of before.leaves.filter((item) => item.generated && next.has(item.id))) expect(next.get(leaf.id)).toEqual(leaf)
      }
    }
  })

  it('matches the reviewed tutorial-count transitions', () => {
    const transition = (stage: TreeStage, count: number) => {
      const before = createLeafRenderPlan(stage, count)
      const after = createLeafRenderPlan((stage + 1) as TreeStage, count)
      const kept = before.leaves.filter((leaf) => after.leaves.some((other) => other.id === leaf.id && other.x === leaf.x && other.y === leaf.y)).length
      return [before.leafScale, after.leafScale, before.drawnLeafCount, after.drawnLeafCount, kept]
    }
    expect(transition(1, 32)).toEqual([0.758, 0.891, 28, 32, 22])
    expect(transition(2, 58)).toEqual([0.799, 0.85, 42, 54, 41])
    expect(transition(3, 90)).toEqual([0.85, 0.85, 54, 75, 51])
    expect(transition(4, 123)).toEqual([0.85, 0.85, 75, 87, 74])
    expect(transition(1, 84)).toEqual([0.758, 0.799, 28, 42, 28])
  })
})

describe('branch and fruit geometry (D2-A fixed slots, D3-A fruit reserve)', () => {
  it.each(STAGES)('every Stage %i generated position sits on a visible unlocked branch, clear of fixed slots and fruit', (stage) => {
    const branches = visibleUnlockedBranches(stage)
    const fruit = drawableFruit(stage)
    const fixed = createLeafRenderPlan(stage, CAPACITY[stage]).leaves.map((slot) => drawnCentre(slot, 0.5))
    const sequence = generatedLeafSequence(stage)
    expect(sequence.length).toBeGreaterThanOrEqual(SET_A[stage] - CAPACITY[stage])
    for (const position of sequence) {
      const label = `s${position.originStage}_${position.ordinal}`
      expect(branches.has(position.branchId), label).toBe(true)
      expect(distanceToBranch(position.branchId, position.attachmentX, position.attachmentY), label).toBeLessThanOrEqual(1)
      expect(Math.hypot(position.x - position.attachmentX, position.y - position.attachmentY), label).toBeLessThanOrEqual(24)
      expect(Math.abs(position.rotation), label).toBeLessThanOrEqual(70)
      const reference = drawnCentre(position, 0.5)
      for (const slot of fixed) expect(Math.hypot(reference.x - slot.x, reference.y - slot.y), label).toBeGreaterThanOrEqual(12)
    }
    // Drawn centres keep >= 31 from every drawable fruit centre at every drawn size.
    for (let count = CAPACITY[stage] + 1; count <= SET_A[stage]; count += 1) {
      const plan = createLeafRenderPlan(stage, count)
      for (const leaf of plan.leaves.filter((item) => item.generated)) {
        const centre = drawnCentre(leaf, plan.leafScale)
        for (const centreOfFruit of fruit) expect(Math.hypot(centre.x - centreOfFruit.x, centre.y - centreOfFruit.y)).toBeGreaterThanOrEqual(31)
      }
    }
  })

  it('keeps the accepted duplicate fixed slots and leaf_slot_15 exactly as authored', () => {
    const stageFive = createLeafRenderPlan(5, 58).leaves
    const byId = new Map(stageFive.map((slot) => [slot.id, slot]))
    for (const id of ['leaf_slot_15', 'leaf_slot_20', 'leaf_slot_055', 'leaf_slot_22', 'leaf_slot_056']) expect(byId.has(id), id).toBe(true)
    const [a, b] = [byId.get('leaf_slot_20')!, byId.get('leaf_slot_055')!]
    expect([a.attachmentX, a.attachmentY]).toEqual([b.attachmentX, b.attachmentY])
    expect(byId.get('leaf_slot_15')!.branchId).toBe('branch_right_upper')
  })
})

describe('determinism', () => {
  it('produces identical plans on repeated calls and after a fresh module import', async () => {
    const counts = [0, 2, 15, 28, 29, 42, 54, 75, 87, 347, 5_000]
    const before = STAGES.flatMap((stage) => counts.map((count) => createLeafRenderPlan(stage, count)))
    expect(STAGES.flatMap((stage) => counts.map((count) => createLeafRenderPlan(stage, count)))).toEqual(before)
    vi.resetModules()
    const fresh = await import('./leafRendering')
    expect(STAGES.flatMap((stage) => counts.map((count) => fresh.createLeafRenderPlan(stage, count)))).toEqual(before)
  })
})

// Captured from the HEAD 9e1e499 renderer (TreeLeaves + MusicLeaf before this task) through
// react-dom/server: every count 0..C, without and with the Welcome prefix, without and with
// a leaf handler. At or below C adaptive sizing must not change a single byte (2-leaf start
// and the Stage 2, 22-leaf Welcome tree included).
const HEAD_DIGESTS_AT_OR_BELOW_CAPACITY: Record<TreeStage, string> = {
  1: '0541d0d3ffea8020d06afc864c707beb6563838808b96fe62a88ff1e9a572686',
  2: 'cefbd033e83274310bbfe3144ec132379706b8addff22455f8028bac4d9ccc9a',
  3: '36e79f8f47a747e4bdc24cd265db61b953f4d92ed22217956b843695ca32498d',
  4: '56126b3c4c150d31b3d87fd415da7e0b5737c5d3cc261dd2816403ab43e478dc',
  5: '5c79c16375213b221aac71a7f441d9cdcfde246a6a0eb464b4c1c8330e63539e',
}

describe('unchanged trees at or below capacity', () => {
  it.each(STAGES.flatMap((stage) => (['spring', 'summer', 'autumn', 'winter'] as const).map((season) => [stage, season] as const)))('Stage %i markup for 0..C leaves in %s is byte-identical to the HEAD renderer except for the palette', async (stage, season) => {
    let markup = ''
    for (let count = 0; count <= CAPACITY[stage]; count += 1) for (const idPrefix of ['', 'welcome-scene-']) for (const select of [false, true]) {
      markup += renderToStaticMarkup(<svg><TreeLeaves stage={stage} leafCount={count} idPrefix={idPrefix} leafSeason={season} onLeafSelect={select ? () => {} : undefined} /></svg>) + '\n'
    }
    expect(markup).not.toContain('matrix(')
    expect(markup).not.toContain('leaf-hit-target')
    expect(await sha256(withOriginalLeafColors(markup, season))).toBe(HEAD_DIGESTS_AT_OR_BELOW_CAPACITY[stage])
  })
})
