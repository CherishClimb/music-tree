// MT-E0: the shared, immutable Music Tree snapshot contract.
//
// A snapshot is a small, versioned, transport-neutral plain-data copy of what
// the child's Music Tree scene looked like at one moment. It is read once,
// synchronously, from a narrow read-only source and is never connected to a
// repository again. It holds no practice history, notes, display name, owner
// or account identifiers, object URLs or device paths: authorization belongs to
// a later memory-record envelope (E1.2), not to this reusable visual payload.
// E0 stores nothing.
import type { LocalRepository } from '../data/localRepository'
import { CHILD_AVATARS, isAvatarId } from '../domain/avatarOptions'
import { isCreatureId, type CreatureId } from '../domain/creatures/creatureCatalog'
import { selectVisibleCreatures, type CreatureSlot } from '../domain/creatures/creatureCollection'
import { isCreaturePosition } from '../domain/creatures/creaturePosition'
import { isLeafLossImminent } from '../domain/leafLossWarning'
import { createLeafRenderPlan } from '../domain/leafRendering'
import { isCalendarDate, localCalendarDate } from '../domain/localCalendarDate'
import { isRewardFruitType, type ParentReward, type RewardFruitType } from '../domain/parentReward'
import { createInitialTreeState } from '../domain/treeGrowthEngine'
import { deriveInactivityTreeState } from '../domain/treeInactivity'
import type { TreeStage } from '../domain/treeStageBlueprints'
import type { AvatarId, TreeState } from '../domain/types'
import { isVacationDay } from '../domain/vacation'

export const TREE_SNAPSHOT_KIND = 'music-tree-snapshot'
export const TREE_SNAPSHOT_VERSION = 1

export type DeepReadonly<T> =
  T extends (infer Item)[] ? readonly DeepReadonly<Item>[] :
  T extends object ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> } :
  T

const CREATURE_SLOTS: readonly CreatureSlot[] = ['left', 'right', 'upper-left', 'upper-right', 'lower-left', 'lower-right']
const NIBBLER_STATES = ['hidden', 'watching', 'nibbling'] as const
const REWARD_STATUSES = ['available', 'claimed'] as const
const REWARD_SLOT_PATTERN = /^reward-(?:slot-[1-6]|overflow-[1-9][0-9]{0,3})$/
const MAX_COUNT = 100_000

type TreeSnapshotData = {
  kind: typeof TREE_SNAPSHOT_KIND
  version: typeof TREE_SNAPSHOT_VERSION
  /** Capture instant, ISO 8601 UTC. */
  capturedAt: string
  /** The local calendar date the scene was resolved for (ChildPage's "today"). */
  localDate: string
  /** E0 keeps the existing winter scene; selectable scenery belongs to E1.1. */
  scene: 'winter'
  /** The already resolved visual tree, exactly as ChildPage passes it to MusicTree. */
  tree: {
    stage: TreeStage
    flowerCount: number
    /** Completed-piece Music Fruits (treeState.fruitCount). */
    fruitCount: number
    /** After the existing vacation/inactivity dimming. */
    glowLevel: number
    /** The leaf-loss nibbler: 'watching' only while a leaf loss is imminent. */
    nibbler: typeof NIBBLER_STATES[number]
  }
  /** The exact balance N is kept separately from what the renderer draws. */
  leaves: {
    /** Lifetime earned leaves (rewards keep using this). */
    earned: number
    /** The remaining visible balance N that MusicTree receives. */
    visible: number
    /** Leaves the accepted renderer drew for N at capture (<= N). */
    drawn: number
    /** N exceeded the stage's visual capacity: the frozen final canopy. */
    finalCanopy: boolean
  }
  /** Presentation conditions that explain the resolved appearance. */
  conditions: {
    vacationDay: boolean
    inactiveDays: number
    leafLossImminent: boolean
  }
  avatar: { avatarId: AvatarId }
  creatures: {
    /** Every owned friend, in collection order; ownership is not visibility. */
    owned: CreatureId[]
    /** Friends actually visiting the tree at capture, in render order. */
    visitors: {
      creatureId: CreatureId
      slot: CreatureSlot
      /** Normalized placement inside the scene, or null for the slot default. */
      position: { x: number; y: number } | null
      /** A not yet acknowledged arrival (shown with its arrival halo). */
      arriving: boolean
    }[]
  }
  /**
   * Parent-reward fruits, in render order. Only what the drawing needs: the
   * parent-entered reward text is not copied (the live tree exposes it only
   * inside its presentational SVG image).
   */
  rewardFruits: {
    fruitType: RewardFruitType
    fruitSlotId: string
    status: typeof REWARD_STATUSES[number]
  }[]
}

export type TreeSnapshot = DeepReadonly<TreeSnapshotData>
export type TreeSnapshotVisitor = TreeSnapshot['creatures']['visitors'][number]
export type TreeSnapshotRewardFruit = TreeSnapshot['rewardFruits'][number]

/** The only repository reads a capture performs. All are synchronous getters. */
export type TreeSnapshotSource = Pick<LocalRepository,
  'getChildProfile' | 'getTreeState' | 'getLeafState' | 'getPracticeRecords' | 'getVacationPeriods' |
  'getLeafPunishmentLedger' | 'getParentRewards' | 'getCreatureCollection' | 'getCreaturePositions'>

export class TreeSnapshotValidationError extends Error {
  constructor(message: string) { super(`Invalid Music Tree snapshot: ${message}`); this.name = 'TreeSnapshotValidationError' }
}

// ---------------------------------------------------------------------------
// Capture contexts
// ---------------------------------------------------------------------------

/**
 * The caller's already resolved context. It is supplied by trusted entry code
 * (the keyed account or guest provider), never inferred from profile content,
 * names or the repeated child ID. `status` must describe a usable, loaded
 * source; every other state is ineligible.
 */
export type TreeSnapshotContextStatus = 'ready' | 'loading' | 'safe-hold' | 'failed-load' | 'ownership-blocked' | 'paused'
export type TreeSnapshotContext =
  | { readonly kind: 'account'; readonly userId: string; readonly status: TreeSnapshotContextStatus; readonly developerPreview?: boolean }
  | { readonly kind: 'guest'; readonly status: TreeSnapshotContextStatus; readonly developerPreview?: boolean }
  | { readonly kind: 'welcome-sample' | 'tutorial' }

export class TreeSnapshotContextError extends Error {
  constructor(message: string) { super(message); this.name = 'TreeSnapshotContextError' }
}

const ACCOUNT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Returns the context's binding key, or throws before any source is read.
 * Welcome samples, the tutorial, developer previews, the safe hold, failed or
 * blocked loads and any not-ready state are ineligible.
 */
export function assertSnapshotContextEligible(context: TreeSnapshotContext | null | undefined): string {
  if (!context || typeof context !== 'object') throw new TreeSnapshotContextError('A resolved account or guest context is required.')
  if (context.kind === 'welcome-sample' || context.kind === 'tutorial') throw new TreeSnapshotContextError(`The ${context.kind} tree cannot be captured.`)
  if (context.kind !== 'account' && context.kind !== 'guest') throw new TreeSnapshotContextError('Unknown capture context.')
  if (context.developerPreview) throw new TreeSnapshotContextError('A developer preview cannot be captured.')
  if (context.status !== 'ready') throw new TreeSnapshotContextError(`The Music Tree is not ready to capture (${String(context.status)}).`)
  if (context.kind === 'guest') return 'guest'
  if (typeof context.userId !== 'string' || !ACCOUNT_ID_PATTERN.test(context.userId)) throw new TreeSnapshotContextError('A resolved account ID is required.')
  return `account:${context.userId.toLowerCase()}`
}

// ---------------------------------------------------------------------------
// Capture
// ---------------------------------------------------------------------------

export type CaptureTreeSnapshotOptions = {
  /** The capture instant; defaults to the current time. */
  now?: Date
  /** The local time zone ChildPage would use; defaults to the system zone. */
  timeZone?: string
}

const clampStage = (stage: number) => Math.min(5, Math.max(1, Math.trunc(stage) || 1)) as TreeStage

/**
 * Reads the eligible context's current scene into a detached, validated and
 * deep-frozen snapshot. Eligibility is checked before the first source read.
 * The appearance is resolved exactly as ChildPage resolves it for its date:
 * getLeafState(date).visibleLeafCount, the vacation/inactivity presentation,
 * the read-only leaf-loss warning, the stage, fruits, parent rewards and the
 * currently visiting friends with their saved positions. Nothing is written,
 * awarded, recalculated, acknowledged, shown, hidden or moved.
 */
export function captureTreeSnapshot(context: TreeSnapshotContext, source: TreeSnapshotSource, options: CaptureTreeSnapshotOptions = {}): TreeSnapshot {
  assertSnapshotContextEligible(context)
  const now = options.now ?? new Date()
  if (Number.isNaN(now.getTime())) throw new TreeSnapshotValidationError('capture time is not a valid date')
  const localDate = options.timeZone ? localCalendarDate(now, options.timeZone) : localCalendarDate(now)

  // Synchronous reads only; each getter already returns its own deep copy.
  const profile = source.getChildProfile()
  const treeState: TreeState = { ...createInitialTreeState(), ...source.getTreeState() }
  const practiceRecords = source.getPracticeRecords()
  const vacationPeriods = source.getVacationPeriods()
  const leafState = source.getLeafState(localDate)
  const ledger = source.getLeafPunishmentLedger()
  const parentRewards = source.getParentRewards()
  const collection = source.getCreatureCollection()
  const positions = source.getCreaturePositions()

  // ChildPage's visual tree state, unchanged in meaning.
  const vacationDay = isVacationDay(localDate, vacationPeriods)
  const leafLossImminent = isLeafLossImminent({
    ledger, practiceRecords, vacationPeriods,
    currentDate: ledger ? localCalendarDate(now, ledger.timeZone) : localDate,
  })
  const withVisibleLeaves = { ...treeState, leafCount: leafState.visibleLeafCount }
  const dimmed = vacationDay ? withVisibleLeaves : deriveInactivityTreeState(withVisibleLeaves, localDate)
  const stage = clampStage(treeState.stage)
  const plan = createLeafRenderPlan(stage, leafState.visibleLeafCount)

  const avatarId = CHILD_AVATARS.find((option) => option.id === profile.avatarId)?.id ?? CHILD_AVATARS[0].id
  const visitors = selectVisibleCreatures(collection).map((owned) => {
    const position = positions[owned.creatureId]
    return {
      creatureId: owned.creatureId,
      slot: owned.visibleSlotId as CreatureSlot,
      position: position ? { x: position.x, y: position.y } : null,
      arriving: owned.newlyUnlocked,
    }
  })

  const data: TreeSnapshotData = {
    kind: TREE_SNAPSHOT_KIND,
    version: TREE_SNAPSHOT_VERSION,
    capturedAt: now.toISOString(),
    localDate,
    scene: 'winter',
    tree: {
      stage,
      flowerCount: dimmed.flowerCount,
      fruitCount: dimmed.fruitCount,
      glowLevel: dimmed.glowLevel,
      nibbler: leafLossImminent ? 'watching' : 'hidden',
    },
    leaves: {
      earned: leafState.earnedLeafCount,
      visible: leafState.visibleLeafCount,
      drawn: plan.drawnLeafCount,
      finalCanopy: plan.finalCanopy,
    },
    conditions: { vacationDay, inactiveDays: dimmed.currentInactivityDays, leafLossImminent },
    avatar: { avatarId },
    creatures: { owned: collection.ownedCreatures.map((owned) => owned.creatureId), visitors },
    rewardFruits: parentRewards.map((reward) => ({ fruitType: reward.fruitType, fruitSlotId: reward.fruitSlotId, status: reward.status })),
  }
  // Validation copies again, so nothing returned shares a reference with a getter result.
  return validateTreeSnapshot(data)
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

type Path = string
const fail = (path: Path, problem: string): never => { throw new TreeSnapshotValidationError(`${path} ${problem}`) }
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)

function record(value: unknown, path: Path, keys: readonly string[]): Record<string, unknown> {
  if (!isPlainObject(value)) return fail(path, 'must be a plain object')
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${path}.${key}`, 'is not part of the snapshot contract')
  for (const key of keys) if (!Object.prototype.hasOwnProperty.call(value, key)) fail(`${path}.${key}`, 'is missing')
  return value
}
function count(value: unknown, path: Path, max = MAX_COUNT): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max) fail(path, `must be a whole number from 0 to ${max}`)
  return value as number
}
function bool(value: unknown, path: Path): boolean {
  if (typeof value !== 'boolean') fail(path, 'must be true or false')
  return value as boolean
}
function oneOf<T extends string>(value: unknown, path: Path, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) fail(path, `must be one of ${allowed.join(', ')}`)
  return value as T
}
function unitInterval(value: unknown, path: Path): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) fail(path, 'must be a finite number from 0 to 1')
  return value as number
}
function list(value: unknown, path: Path, max: number): unknown[] {
  if (!Array.isArray(value)) fail(path, 'must be a list')
  if ((value as unknown[]).length > max) fail(path, `has more than ${max} entries`)
  return value as unknown[]
}
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

/** Deep-freezes a plain-data tree in place and returns it. */
export function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key])
    Object.freeze(value)
  }
  return value as DeepReadonly<T>
}

/**
 * Validates unknown input against the version 1 contract and returns a new,
 * deep-frozen copy. The input is never modified, upgraded, normalized or
 * completed: unknown fields, unsupported versions, invalid dates, non-finite or
 * out-of-range numbers, unknown artwork IDs and unbounded positions are
 * rejected with a TreeSnapshotValidationError.
 */
export function validateTreeSnapshot(input: unknown): TreeSnapshot {
  const root = record(input, 'snapshot', ['kind', 'version', 'capturedAt', 'localDate', 'scene', 'tree', 'leaves', 'conditions', 'avatar', 'creatures', 'rewardFruits'])
  if (root.kind !== TREE_SNAPSHOT_KIND) fail('snapshot.kind', `must be ${TREE_SNAPSHOT_KIND}`)
  if (root.version !== TREE_SNAPSHOT_VERSION) fail('snapshot.version', `${JSON.stringify(root.version)} is not supported (expected ${TREE_SNAPSHOT_VERSION})`)
  const capturedAt = root.capturedAt
  if (typeof capturedAt !== 'string' || !ISO_INSTANT.test(capturedAt) || Number.isNaN(Date.parse(capturedAt)) || new Date(capturedAt).toISOString() !== capturedAt) fail('snapshot.capturedAt', 'must be an ISO 8601 UTC instant')
  if (!isCalendarDate(root.localDate)) fail('snapshot.localDate', 'must be a calendar date (YYYY-MM-DD)')
  // Local time is at most 14 hours ahead of or 12 hours behind UTC, so the
  // instant lies in [local midnight - 14 h, next local midnight + 12 h).
  const localMidnight = Date.parse(`${root.localDate as string}T00:00:00.000Z`)
  const instant = Date.parse(capturedAt as string)
  if (instant < localMidnight - 14 * 3_600_000 || instant >= localMidnight + 36 * 3_600_000) fail('snapshot.localDate', 'does not match capturedAt in any time zone')
  oneOf(root.scene, 'snapshot.scene', ['winter'] as const)

  const tree = record(root.tree, 'snapshot.tree', ['stage', 'flowerCount', 'fruitCount', 'glowLevel', 'nibbler'])
  const stage = count(tree.stage, 'snapshot.tree.stage', 5)
  if (stage < 1) fail('snapshot.tree.stage', 'must be from 1 to 5')
  count(tree.flowerCount, 'snapshot.tree.flowerCount')
  count(tree.fruitCount, 'snapshot.tree.fruitCount')
  count(tree.glowLevel, 'snapshot.tree.glowLevel', 100)
  oneOf(tree.nibbler, 'snapshot.tree.nibbler', NIBBLER_STATES)

  const leaves = record(root.leaves, 'snapshot.leaves', ['earned', 'visible', 'drawn', 'finalCanopy'])
  const earned = count(leaves.earned, 'snapshot.leaves.earned')
  const visible = count(leaves.visible, 'snapshot.leaves.visible')
  const drawn = count(leaves.drawn, 'snapshot.leaves.drawn')
  const finalCanopy = bool(leaves.finalCanopy, 'snapshot.leaves.finalCanopy')
  if (visible > earned) fail('snapshot.leaves.visible', 'cannot exceed the earned leaves')
  if (drawn > visible) fail('snapshot.leaves.drawn', 'cannot exceed the visible balance')
  if (finalCanopy !== (drawn < visible)) fail('snapshot.leaves.finalCanopy', 'must be true exactly when fewer leaves are drawn than the visible balance')

  const conditions = record(root.conditions, 'snapshot.conditions', ['vacationDay', 'inactiveDays', 'leafLossImminent'])
  bool(conditions.vacationDay, 'snapshot.conditions.vacationDay')
  count(conditions.inactiveDays, 'snapshot.conditions.inactiveDays')
  const imminent = bool(conditions.leafLossImminent, 'snapshot.conditions.leafLossImminent')
  if ((tree.nibbler === 'watching') !== imminent || tree.nibbler === 'nibbling') fail('snapshot.tree.nibbler', 'must be watching exactly when a leaf loss is imminent')

  const avatar = record(root.avatar, 'snapshot.avatar', ['avatarId'])
  if (!isAvatarId(avatar.avatarId)) fail('snapshot.avatar.avatarId', 'is not a known avatar')

  const creatures = record(root.creatures, 'snapshot.creatures', ['owned', 'visitors'])
  const owned = list(creatures.owned, 'snapshot.creatures.owned', CREATURE_SLOTS.length)
  owned.forEach((id, index) => { if (!isCreatureId(id)) fail(`snapshot.creatures.owned[${index}]`, 'is not a known creature') })
  if (new Set(owned).size !== owned.length) fail('snapshot.creatures.owned', 'contains a creature twice')
  const visitors = list(creatures.visitors, 'snapshot.creatures.visitors', CREATURE_SLOTS.length)
  const visitorIds = new Set<unknown>()
  const slots = new Set<unknown>()
  let arrivals = 0
  visitors.forEach((value, index) => {
    const path = `snapshot.creatures.visitors[${index}]`
    const visitor = record(value, path, ['creatureId', 'slot', 'position', 'arriving'])
    if (!isCreatureId(visitor.creatureId)) fail(`${path}.creatureId`, 'is not a known creature')
    if (!owned.includes(visitor.creatureId)) fail(`${path}.creatureId`, 'is not an owned creature')
    if (visitorIds.has(visitor.creatureId)) fail(`${path}.creatureId`, 'visits twice')
    visitorIds.add(visitor.creatureId)
    oneOf(visitor.slot, `${path}.slot`, CREATURE_SLOTS)
    if (slots.has(visitor.slot)) fail(`${path}.slot`, 'is already used')
    slots.add(visitor.slot)
    if (visitor.position !== null) {
      const position = record(visitor.position, `${path}.position`, ['x', 'y'])
      unitInterval(position.x, `${path}.position.x`)
      unitInterval(position.y, `${path}.position.y`)
      if (!isCreaturePosition(position)) fail(`${path}.position`, 'is not a valid scene position')
    }
    if (bool(visitor.arriving, `${path}.arriving`)) arrivals += 1
  })
  if (arrivals > 1) fail('snapshot.creatures.visitors', 'can show only one arriving friend')

  const fruits = list(root.rewardFruits, 'snapshot.rewardFruits', 500)
  const fruitSlots = new Set<unknown>()
  fruits.forEach((value, index) => {
    const path = `snapshot.rewardFruits[${index}]`
    const fruit = record(value, path, ['fruitType', 'fruitSlotId', 'status'])
    if (!isRewardFruitType(fruit.fruitType)) fail(`${path}.fruitType`, 'is not a supported reward fruit')
    if (typeof fruit.fruitSlotId !== 'string' || !REWARD_SLOT_PATTERN.test(fruit.fruitSlotId)) fail(`${path}.fruitSlotId`, 'is not a reward fruit slot')
    if (fruitSlots.has(fruit.fruitSlotId)) fail(`${path}.fruitSlotId`, 'is already used')
    fruitSlots.add(fruit.fruitSlotId)
    oneOf(fruit.status, `${path}.status`, REWARD_STATUSES)
  })

  // All checks passed: return an independent frozen copy (plain data, so JSON is exact).
  return deepFreeze(JSON.parse(JSON.stringify(input)) as TreeSnapshotData)
}

/** A short accessible description of the captured scene (no names). */
export function describeTreeSnapshot(snapshot: TreeSnapshot): string {
  const parts = [`Music Tree stage ${snapshot.tree.stage}`, `${snapshot.leaves.visible} ${snapshot.leaves.visible === 1 ? 'leaf' : 'leaves'}`]
  if (snapshot.tree.fruitCount > 0) parts.push(`${snapshot.tree.fruitCount} completed-piece ${snapshot.tree.fruitCount === 1 ? 'fruit' : 'fruits'}`)
  if (snapshot.rewardFruits.length > 0) parts.push(`${snapshot.rewardFruits.length} reward ${snapshot.rewardFruits.length === 1 ? 'fruit' : 'fruits'}`)
  if (snapshot.creatures.visitors.length > 0) parts.push(`${snapshot.creatures.visitors.length} visiting music ${snapshot.creatures.visitors.length === 1 ? 'friend' : 'friends'}`)
  if (snapshot.conditions.vacationDay) parts.push('resting on holiday')
  return `${parts.join(', ')} — ${snapshot.localDate}`
}

// ---------------------------------------------------------------------------
// Render inputs (historical rendering reads the snapshot only)
// ---------------------------------------------------------------------------

/** The MusicTree input for a snapshot: defaults plus the captured, already resolved values. */
export function snapshotTreeState(snapshot: TreeSnapshot): TreeState {
  return {
    ...createInitialTreeState(),
    stage: snapshot.tree.stage,
    leafCount: snapshot.leaves.visible,
    flowerCount: snapshot.tree.flowerCount,
    fruitCount: snapshot.tree.fruitCount,
    glowLevel: snapshot.tree.glowLevel,
    currentInactivityDays: snapshot.conditions.inactiveDays,
    creatureState: snapshot.tree.nibbler,
  }
}

/**
 * ParentRewardFruits input. IDs are local render keys; the label is generic
 * because no reward text is captured. No owner or child identifier is used.
 */
export function snapshotParentRewards(snapshot: TreeSnapshot): ParentReward[] {
  return snapshot.rewardFruits.map((fruit, index) => ({
    id: `snapshot-reward-${index + 1}`, childId: '', title: `${fruit.fruitType} reward`,
    fruitType: fruit.fruitType, status: fruit.status, grantedAt: '', fruitSlotId: fruit.fruitSlotId,
  }))
}
