import { REWARD_FRUIT_SLOTS } from './parentReward'
import { TREE_BRANCHES, TREE_FRUIT_SLOTS, TREE_LEAF_SLOTS, TREE_STAGE_BLUEPRINTS, type LeafColor, type TreeLeafSlot, type TreeStage } from './treeStageBlueprints'

export type RenderedLeafSlot = TreeLeafSlot & { generated: boolean; representedLeafCount: number }
/** Overflow bunches are no longer drawn (adaptive leaf sizing); the type stays for existing plan readers. */
export type LeafCluster = { id: string; branchId: string; x: number; y: number; attachmentX: number; attachmentY: number; rotation: number; color: LeafColor; representedLeafCount: number }
export type LeafRenderPlan = {
  /** The individual leaves drawn: min(leafCount, visualCapacity), fixed slots first. */
  leaves: RenderedLeafSlot[]
  /** Always empty: above the visual capacity the canopy is final, with no bunches. */
  clusters: LeafCluster[]
  /** Visible authored fixed slots C at this stage (14/24/36/50/58). */
  fixedSlotCapacity: number
  /** Most leaves this stage draws, V (Set A: 28/42/54/75/87). */
  visualCapacity: number
  /** Leaves actually drawn, min(leafCount, V). */
  drawnLeafCount: number
  /** The exact visible leaf balance N; never capped. */
  totalLeafCount: number
  /** Same as totalLeafCount; kept for existing plan readers. */
  representedLeafCount: number
  /** Common size of every drawn leaf, applied about its own attachment point (1 at or below C). */
  leafScale: number
  /** True when N > V: the drawing is identical to the drawing at V. */
  finalCanopy: boolean
}

// ---- Adaptive sizing (MUSIC-TREE-ADAPTIVE-LEAF-SIZING, reviewed Set A) ----------------------
export const LEAF_SCALE_EXPONENT = -0.4
/** PO direction 2026-12-03: 60 % is a safety lower bound, not a target. */
export const MIN_LEAF_SCALE = 0.6
/** Visual capacity V per stage (Set A); non-decreasing, so a stage-up never removes drawn leaves. */
export const VISUAL_CAPACITY: Record<TreeStage, number> = { 1: 28, 2: 42, 3: 54, 4: 75, 5: 87 }

/** scale = clamp((count / capacity)^-0.4, 0.6, 1), rounded to 0.001; 1 at or below capacity. */
export const adaptiveLeafScale = (requestedCount: number, capacity: number) => {
  const count = Math.max(0, Math.floor(requestedCount))
  if (capacity <= 0 || count <= capacity) return 1
  const raw = (count / capacity) ** LEAF_SCALE_EXPONENT
  return Math.round(Math.min(1, Math.max(MIN_LEAF_SCALE, raw)) * 1000) / 1000
}

const COLORS: LeafColor[] = ['blue', 'turquoise', 'lavender', 'pink']

const visibleFixedSlots = (stage: TreeStage) => {
  const availableIds = new Set(TREE_STAGE_BLUEPRINTS[stage].availableLeafSlotIds)
  const visibleBranchIds = new Set(TREE_BRANCHES.filter((branch) => branch.visible !== false).map((branch) => branch.id))
  return TREE_LEAF_SLOTS.filter((slot) => availableIds.has(slot.id) && visibleBranchIds.has(slot.branchId))
}
const visibleUnlockedBranches = (stage: TreeStage) => {
  const ids = new Set(TREE_STAGE_BLUEPRINTS[stage].branchIds)
  return TREE_BRANCHES.filter((branch) => ids.has(branch.id) && branch.visible !== false)
}

type Point = { x: number; y: number }
type Cubic = [Point, Point, Point, Point]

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

// ---- Deterministic growth sequence (reviewed cycle-2/3 placement) ---------------------------
// Candidates sit on visible unlocked branch centre lines every 7 arc units, on both sides,
// with stems of 14 and 23, facing away from the branch. Placement clearances are measured
// at a 50 % reference size, which is conservative for every drawn size >= 60 %.
const STEMS = [14, 23]
const ARC_STEP = 7
const START_CLEARANCE = 10
const FRUIT_CLEARANCE = 31
const FIXED_CLEARANCE = 12
const MIN_SPACING = 10
const PLACEMENT_REFERENCE_SCALE = 0.5
const CROWN_BOUNDS = { minX: 28, maxX: 372, minY: 38, maxY: 305 }

type Attached = { x: number; y: number; attachmentX: number; attachmentY: number }
/** A generated position; originStage/ordinal give its identity, size and colour. */
export type GeneratedLeafPosition = Attached & { branchId: string; rotation: number; originStage: TreeStage; ordinal: number }

const scaledAbout = (leaf: Attached, scale: number): Point => ({ x: leaf.attachmentX + (leaf.x - leaf.attachmentX) * scale, y: leaf.attachmentY + (leaf.y - leaf.attachmentY) * scale })
// D3-A: reserve the fixed fruit this stage can draw (none at Stages 1-2) plus every reward slot.
const reservedFruitFor = (stage: TreeStage): Point[] => [...TREE_FRUIT_SLOTS.filter((slot) => TREE_STAGE_BLUEPRINTS[stage].availableFruitSlotIds.includes(slot.id)), ...REWARD_FRUIT_SLOTS]
const fruitGap = (fruit: Point[], point: Point) => Math.min(...fruit.map((centre) => Math.hypot(point.x - centre.x, point.y - centre.y)))
const clearsFruit = (fruit: Point[], leaf: Attached) => fruitGap(fruit, scaledAbout(leaf, 1)) >= FRUIT_CLEARANCE && fruitGap(fruit, scaledAbout(leaf, PLACEMENT_REFERENCE_SCALE)) >= FRUIT_CLEARANCE
const referenceDistance = (leaf: Attached, point: Point) => { const q = scaledAbout(leaf, PLACEMENT_REFERENCE_SCALE); return Math.hypot(q.x - point.x, q.y - point.y) }

type Candidate = Attached & { branchId: string; rotation: number }
const candidatesFor = (stage: TreeStage, fruit: Point[]): Candidate[] => {
  const candidates: Candidate[] = []
  for (const branch of visibleUnlockedBranches(stage)) {
    const curve = BRANCH_CURVES.get(branch.id)!
    // Arc-length sampling of the cubic.
    const samples: { s: number; p: Point }[] = []
    let length = 0
    let previous = branchPoint(curve, 0)
    for (let step = 0; step <= 400; step += 1) {
      const p = branchPoint(curve, step / 400)
      length += Math.hypot(p.x - previous.x, p.y - previous.y)
      samples.push({ s: length, p })
      previous = p
    }
    for (let arc = START_CLEARANCE; arc <= length - 2; arc += ARC_STEP) {
      const index = samples.findIndex((sample) => sample.s >= arc)
      const a = samples[Math.max(0, index - 1)].p
      const b = samples[Math.min(samples.length - 1, index + 1)].p
      const tx = b.x - a.x
      const ty = b.y - a.y
      const norm = Math.hypot(tx, ty) || 1
      const point = samples[index].p
      for (const stem of STEMS) for (const side of [1, -1]) {
        const nx = (-ty / norm) * side
        const ny = (tx / norm) * side
        // The artwork's tip points to -y at rotation 0; leaves face away from the branch (±70°).
        const angle = (Math.atan2(nx, -ny) * 180) / Math.PI
        const candidate: Candidate = {
          branchId: branch.id,
          attachmentX: Math.round(point.x), attachmentY: Math.round(point.y),
          x: Math.round(point.x + nx * stem), y: Math.round(point.y + ny * stem),
          rotation: Math.round(Math.max(-70, Math.min(70, angle))),
        }
        if (candidate.x < CROWN_BOUNDS.minX || candidate.x > CROWN_BOUNDS.maxX || candidate.y < CROWN_BOUNDS.minY || candidate.y > CROWN_BOUNDS.maxY) continue
        if (!clearsFruit(fruit, candidate)) continue
        candidates.push(candidate)
      }
    }
  }
  return candidates
}

const sequenceCache = new Map<TreeStage, GeneratedLeafPosition[]>()
/**
 * The stage's generated positions in growth order. A stage first keeps the previous stage's
 * positions that still fit, then adds new ones in farthest-point order (ties keep authored
 * branch order), so every prefix is evenly spread and adding a leaf never moves another.
 */
export const generatedLeafSequence = (stage: TreeStage): GeneratedLeafPosition[] => {
  const cached = sequenceCache.get(stage)
  if (cached) return cached
  const fruit = reservedFruitFor(stage)
  const fixed = visibleFixedSlots(stage).map((slot) => scaledAbout(slot, PLACEMENT_REFERENCE_SCALE))
  const clearsFixed = (leaf: Attached) => Math.min(...fixed.map((p) => referenceDistance(leaf, p))) >= FIXED_CLEARANCE
  const chosen: GeneratedLeafPosition[] = []
  const placed = [...fixed]
  if (stage > 1) {
    for (const carried of generatedLeafSequence((stage - 1) as TreeStage)) {
      const spaced = Math.min(Infinity, ...placed.slice(fixed.length).map((p) => referenceDistance(carried, p))) >= MIN_SPACING
      if (clearsFixed(carried) && clearsFruit(fruit, carried) && spaced) {
        chosen.push(carried)
        placed.push(scaledAbout(carried, PLACEMENT_REFERENCE_SCALE))
      }
    }
  }
  const pool = candidatesFor(stage, fruit).filter(clearsFixed)
  const distance = pool.map((candidate) => Math.min(...placed.map((p) => referenceDistance(candidate, p))))
  const used = new Array<boolean>(pool.length).fill(false)
  for (let ordinal = 1; ; ordinal += 1) {
    let best = -1
    for (let index = 0; index < pool.length; index += 1) if (!used[index] && (best < 0 || distance[index] > distance[best])) best = index
    if (best < 0 || distance[best] < MIN_SPACING) break
    used[best] = true
    const next: GeneratedLeafPosition = { ...pool[best], originStage: stage, ordinal }
    chosen.push(next)
    const p = scaledAbout(next, PLACEMENT_REFERENCE_SCALE)
    for (let index = 0; index < pool.length; index += 1) if (!used[index]) distance[index] = Math.min(distance[index], referenceDistance(pool[index], p))
  }
  sequenceCache.set(stage, chosen)
  return chosen
}

/** V for a stage, never more than the positions that can hold an individual leaf. */
export const visualCapacity = (stage: TreeStage) => Math.min(VISUAL_CAPACITY[stage], visibleFixedSlots(stage).length + generatedLeafSequence(stage).length)

// Identity, size and colour belong to the position, so a leaf carried into a later stage keeps them.
const generatedLeaf = (position: GeneratedLeafPosition): RenderedLeafSlot => {
  const k = position.ordinal - 1
  return {
    id: `generated_leaf_s${position.originStage}_${String(position.ordinal).padStart(4, '0')}`,
    branchId: position.branchId,
    x: position.x, y: position.y, attachmentX: position.attachmentX, attachmentY: position.attachmentY,
    rotation: position.rotation,
    size: k % 3 === 0 ? 'large' : 'medium',
    color: COLORS[(k + position.originStage) % COLORS.length],
    generated: true,
    representedLeafCount: 1,
  }
}

export function createLeafRenderPlan(stage: TreeStage, requestedLeafCount: number): LeafRenderPlan {
  const leafCount = Math.max(0, Math.floor(requestedLeafCount))
  const fixedSlots = visibleFixedSlots(stage)
  const capacity = fixedSlots.length
  const visual = visualCapacity(stage)
  // Final canopy: never more than V leaves and never smaller than the size at V.
  const drawn = Math.min(leafCount, visual)
  const leaves: RenderedLeafSlot[] = fixedSlots.slice(0, Math.min(drawn, capacity)).map((slot) => ({ ...slot, generated: false, representedLeafCount: 1 }))
  if (drawn > capacity) leaves.push(...generatedLeafSequence(stage).slice(0, drawn - capacity).map(generatedLeaf))
  return {
    leaves,
    clusters: [],
    fixedSlotCapacity: capacity,
    visualCapacity: visual,
    drawnLeafCount: drawn,
    totalLeafCount: leafCount,
    representedLeafCount: leafCount,
    leafScale: adaptiveLeafScale(drawn, capacity),
    finalCanopy: leafCount > visual,
  }
}
