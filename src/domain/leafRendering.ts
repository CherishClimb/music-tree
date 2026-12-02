import { REWARD_FRUIT_SLOTS } from './parentReward'
import { TREE_BRANCHES, TREE_FRUIT_SLOTS, TREE_LEAF_SLOTS, TREE_STAGE_BLUEPRINTS, type LeafColor, type TreeLeafSlot, type TreeStage } from './treeStageBlueprints'

export type RenderedLeafSlot = TreeLeafSlot & { generated: boolean; representedLeafCount: number }
export type LeafCluster = { id: string; branchId: string; x: number; y: number; attachmentX: number; attachmentY: number; rotation: number; color: LeafColor; representedLeafCount: number }
export type LeafRenderPlan = { leaves: RenderedLeafSlot[]; clusters: LeafCluster[]; fixedSlotCapacity: number; representedLeafCount: number }

const MAX_GENERATED_LEAVES = 24
const MAX_CLUSTERS = 8
const COLORS: LeafColor[] = ['blue', 'turquoise', 'lavender', 'pink']
const RESERVED_FRUIT_POSITIONS = [...TREE_FRUIT_SLOTS, ...REWARD_FRUIT_SLOTS]

const visibleFixedSlots = (stage: TreeStage) => {
  const availableIds = new Set(TREE_STAGE_BLUEPRINTS[stage].availableLeafSlotIds)
  const visibleBranchIds = new Set(TREE_BRANCHES.filter((branch) => branch.visible !== false).map((branch) => branch.id))
  return TREE_LEAF_SLOTS.filter((slot) => availableIds.has(slot.id) && visibleBranchIds.has(slot.branchId))
}

type Point = { x: number; y: number }
type Cubic = [Point, Point, Point, Point]
type BranchPlacement = { x: number; y: number; attachmentX: number; attachmentY: number }

// Every authored branch centre line is a single cubic: "M x y C x1 y1 x2 y2 x y".
const parseBranchCurve = (path: string): Cubic => {
  const values = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
  if (!/^M[^MC]+C[^MC]+$/.test(path) || values.length !== 8) throw new Error(`Unsupported branch path: ${path}`)
  return [{ x: values[0], y: values[1] }, { x: values[2], y: values[3] }, { x: values[4], y: values[5] }, { x: values[6], y: values[7] }]
}
export const BRANCH_CURVES = new Map(TREE_BRANCHES.map((branch) => [branch.id, parseBranchCurve(branch.pathDefinition)]))

export const branchPoint = ([p0, p1, p2, p3]: Cubic, t: number): Point => {
  const u = 1 - t
  return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y }
}
const branchTangent = ([p0, p1, p2, p3]: Cubic, t: number): Point => {
  const u = 1 - t
  return { x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x), y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y) }
}

// Overflow leaves grow on the outer part of their anchor slot's own branch,
// with a short stem to either side. Rounding adds under 1.5 px, so every stem
// stays at most 24 px and every attachment stays on the branch centre line.
const ATTACHMENT_POSITIONS = Array.from({ length: 14 }, (_, index) => 0.35 + index * 0.05)
const STEM_LENGTHS = [22, 18, 14] as const
const CANDIDATE_COUNT = ATTACHMENT_POSITIONS.length * 2 * STEM_LENGTHS.length

const fruitGap = (x: number, y: number) => Math.min(...RESERVED_FRUIT_POSITIONS.map((fruit) => Math.hypot(x - fruit.x, y - fruit.y)))

const branchPlacement = (anchor: TreeLeafSlot, seed: number): BranchPlacement => {
  const curve = BRANCH_CURVES.get(anchor.branchId)
  if (!curve) throw new Error(`Unknown branch: ${anchor.branchId}`)
  let first: BranchPlacement | null = null
  let best: (BranchPlacement & { gap: number }) | null = null
  for (let attempt = 0; attempt < CANDIDATE_COUNT; attempt += 1) {
    const candidate = (seed * 7 + attempt) % CANDIDATE_COUNT
    const t = ATTACHMENT_POSITIONS[candidate % ATTACHMENT_POSITIONS.length]
    const side = Math.floor(candidate / ATTACHMENT_POSITIONS.length) % 2 === 0 ? 1 : -1
    const stem = STEM_LENGTHS[Math.floor(candidate / (ATTACHMENT_POSITIONS.length * 2))]
    const point = branchPoint(curve, t)
    const tangent = branchTangent(curve, t)
    const length = Math.hypot(tangent.x, tangent.y)
    const placement = {
      attachmentX: Math.round(point.x),
      attachmentY: Math.round(point.y),
      x: Math.round(point.x - (tangent.y / length) * stem * side),
      y: Math.round(point.y + (tangent.x / length) * stem * side),
    }
    first ??= placement
    if (placement.x < 28 || placement.x > 372 || placement.y < 38 || placement.y > 305) continue
    const gap = fruitGap(placement.x, placement.y)
    if (gap >= 31) return placement
    if (!best || gap > best.gap) best = { ...placement, gap }
  }
  // Not reached for the authored branches (every stage is covered by tests);
  // still drawn on the branch rather than failing the tree.
  return best ? { x: best.x, y: best.y, attachmentX: best.attachmentX, attachmentY: best.attachmentY } : first!
}

export function createLeafRenderPlan(stage: TreeStage, requestedLeafCount: number): LeafRenderPlan {
  const leafCount = Math.max(0, Math.floor(requestedLeafCount))
  const fixedSlots = visibleFixedSlots(stage)
  const fixedCount = Math.min(leafCount, fixedSlots.length)
  const leaves: RenderedLeafSlot[] = fixedSlots.slice(0, fixedCount).map((slot) => ({ ...slot, generated: false, representedLeafCount: 1 }))
  const overflowCount = Math.max(0, leafCount - fixedCount)
  const generatedCount = Math.min(overflowCount, MAX_GENERATED_LEAVES)

  for (let index = 0; index < generatedCount; index += 1) {
    const anchor = fixedSlots[(index * 11 + stage * 3) % fixedSlots.length]
    const position = branchPlacement(anchor, (index + 1) * 37 + stage * 53)
    leaves.push({ ...anchor, id: `generated_leaf_s${stage}_${String(index + 1).padStart(4, '0')}`, ...position, rotation: ((index * 47 + stage * 13) % 121) - 60, size: index % 3 === 0 ? 'large' : 'medium', color: COLORS[(index + stage) % COLORS.length], generated: true, representedLeafCount: 1 })
  }

  const clusteredCount = overflowCount - generatedCount
  const clusterCount = Math.min(clusteredCount, MAX_CLUSTERS)
  const clusters: LeafCluster[] = []
  for (let index = 0; index < clusterCount; index += 1) {
    const anchor = fixedSlots[(index * 13 + stage * 5 + 7) % fixedSlots.length]
    const position = branchPlacement(anchor, (index + MAX_GENERATED_LEAVES + 1) * 37 + stage * 53)
    const base = Math.floor(clusteredCount / clusterCount)
    clusters.push({ id: `leaf_cluster_s${stage}_${String(index + 1).padStart(2, '0')}`, branchId: anchor.branchId, ...position, rotation: ((index * 61 + stage * 17) % 91) - 45, color: COLORS[(index * 2 + stage) % COLORS.length], representedLeafCount: base + (index < clusteredCount % clusterCount ? 1 : 0) })
  }

  return { leaves, clusters, fixedSlotCapacity: fixedSlots.length, representedLeafCount: leaves.length + clusters.reduce((sum, cluster) => sum + cluster.representedLeafCount, 0) }
}
