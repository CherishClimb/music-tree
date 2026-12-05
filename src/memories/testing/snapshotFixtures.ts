// Synthetic, test-only fixtures for MT-E0. No real user, account or browser
// data. Every generated tree embeds sentinel text in the child's name, a
// parent note and a reward title, so a leak into a snapshot, its markup or its
// image composition is detectable.
import { createFreshState, createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type PersistedState } from '../../data/localRepository'
import type { CreatureId } from '../../domain/creatures/creatureCatalog'
import type { CreatureSlot } from '../../domain/creatures/creatureCollection'
import type { CreaturePositions } from '../../domain/creatures/creaturePosition'
import type { RewardFruitType } from '../../domain/parentReward'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import type { AvatarId } from '../../domain/types'
import { createMemoryStorage } from '../../storage/scopedStorage'
import { TREE_SNAPSHOT_KIND, TREE_SNAPSHOT_VERSION, validateTreeSnapshot, type TreeSnapshot } from '../treeSnapshot'

export const SNAPSHOT_SENTINELS = {
  child: 'SENTINEL-E0-child-name',
  note: 'SENTINEL-E0-parent-note',
  reward: 'SENTINEL-E0-reward-title',
  childId: 'child_sentinel_e0',
} as const

export type SyntheticVisitor = { creatureId: CreatureId; slot: CreatureSlot | null; atHome?: boolean; newlyUnlocked?: boolean }
export type SyntheticTree = {
  stage: TreeStage
  earnedLeaves: number
  flowerCount?: number
  fruitCount?: number
  glowLevel?: number
  avatarId?: AvatarId
  /** Practice dates (each with a sentinel parent note); the latest drives inactivity. */
  practiceDates?: string[]
  vacation?: { startDate: string; endDate: string }
  creatures?: SyntheticVisitor[]
  positions?: CreaturePositions
  rewards?: { fruitType: RewardFruitType; status: 'available' | 'claimed'; fruitSlotId: string }[]
}

/** A valid persisted state for the requested scene (no leaf events: the earned count is its baseline). */
export function syntheticState(tree: SyntheticTree): PersistedState {
  const state = createFreshState('2026-11-01')
  const childId = SNAPSHOT_SENTINELS.childId
  state.childProfile = { id: childId, displayName: SNAPSHOT_SENTINELS.child, avatarId: tree.avatarId ?? 'warm_winter_princess' }
  state.rewardProgress.childId = childId
  state.migrationBaseEarnedLeafCount = tree.earnedLeaves
  state.rewardReminderBaselineLeafCount = tree.earnedLeaves
  state.treeState = { ...state.treeState, stage: tree.stage, leafCount: tree.earnedLeaves, flowerCount: tree.flowerCount ?? 2, fruitCount: tree.fruitCount ?? 0, glowLevel: tree.glowLevel ?? 3 }
  state.practiceRecords = (tree.practiceDates ?? []).map((date, index) => ({
    id: `practice_e0_${index + 1}`, childId, date, minutes: 20, quality: 'focused', achievements: ['assigned_section'], customAchievement: '',
    improvement: 'clear', parentNote: `${SNAPSHOT_SENTINELS.note} ${date}`, createdAt: `${date}T12:00:00.000Z`, updatedAt: `${date}T12:00:00.000Z`,
  }))
  if (tree.vacation) state.vacationPeriods = [{ id: 'vacation_e0', childId, startDate: tree.vacation.startDate, endDate: tree.vacation.endDate, createdAt: '2026-11-01T10:00:00.000Z' }]
  state.creatureCollection = {
    baselinePermanentLeafCount: 0,
    ownedCreatures: (tree.creatures ?? []).map((creature) => ({
      creatureId: creature.creatureId, unlockedAt: '2026-11-02T10:00:00.000Z', newlyUnlocked: creature.newlyUnlocked ?? false,
      atHome: creature.atHome ?? false, visibleSlotId: creature.atHome ? null : creature.slot,
    })),
  }
  state.parentRewards = (tree.rewards ?? []).map((reward, index) => ({
    id: `parent_reward_e0_${index + 1}`, childId, title: `${SNAPSHOT_SENTINELS.reward} ${index + 1}`, fruitType: reward.fruitType,
    status: reward.status, grantedAt: '2026-11-03T10:00:00.000Z', ...(reward.status === 'claimed' ? { claimedAt: '2026-11-04T10:00:00.000Z' } : {}), fruitSlotId: reward.fruitSlotId,
  }))
  return state
}

/** A memory-backed repository holding the synthetic tree; fails loudly if the fixture is not a valid saved tree. */
export function syntheticRepository(tree: SyntheticTree, timeZone = 'UTC') {
  const storage = createMemoryStorage()
  storage.setItem(STORAGE_KEY, JSON.stringify(syntheticState(tree)))
  if (tree.positions) storage.setItem(CREATURE_POSITIONS_STORAGE_KEY, JSON.stringify(tree.positions))
  const repository = createLocalRepository(storage, timeZone)
  if (repository.getLoadWarning()) throw new Error(`Synthetic fixture rejected: ${repository.getLoadWarning()}`)
  return { repository, storage }
}

/** Typical scenes for rendering and visual evidence: every stage, the 2-leaf start, high counts and final canopies. */
export const SCENE_FIXTURES: Record<string, SyntheticTree> = {
  'stage-1-two-leaf-start': { stage: 1, earnedLeaves: 2, flowerCount: 2, glowLevel: 1, avatarId: 'ice_princess' },
  'stage-1-normal': { stage: 1, earnedLeaves: 12, practiceDates: ['2026-11-30'] },
  'stage-1-final-canopy': { stage: 1, earnedLeaves: 40, practiceDates: ['2026-11-30'] },
  'stage-2-normal': { stage: 2, earnedLeaves: 24, flowerCount: 3, practiceDates: ['2026-11-30'], avatarId: 'friendly_snow_buddy',
    creatures: [{ creatureId: 'bellwing-bird', slot: 'left' }] },
  'stage-3-high': { stage: 3, earnedLeaves: 50, flowerCount: 4, fruitCount: 2, practiceDates: ['2026-11-30'], avatarId: 'rescue_puppy',
    creatures: [{ creatureId: 'bellwing-bird', slot: 'left' }, { creatureId: 'tempo-squirrel', slot: 'right' }],
    rewards: [{ fruitType: 'apple', status: 'available', fruitSlotId: 'reward-slot-1' }] },
  'stage-4-high': { stage: 4, earnedLeaves: 70, flowerCount: 5, fruitCount: 4, practiceDates: ['2026-11-30'], avatarId: 'rainbow_unicorn',
    creatures: [{ creatureId: 'melody-moth', slot: 'upper-left' }, { creatureId: 'chordling', slot: 'right' }, { creatureId: 'humming-bunny', slot: null, atHome: true }],
    positions: { chordling: { x: 0.8, y: 0.72 } },
    rewards: [{ fruitType: 'pear', status: 'claimed', fruitSlotId: 'reward-slot-2' }, { fruitType: 'berry', status: 'available', fruitSlotId: 'reward-slot-3' }] },
  'stage-5-exceptional': { stage: 5, earnedLeaves: 240, flowerCount: 6, fruitCount: 9, glowLevel: 5, practiceDates: ['2026-11-30'],
    creatures: [
      { creatureId: 'bellwing-bird', slot: 'left' }, { creatureId: 'tempo-squirrel', slot: 'right' }, { creatureId: 'melody-moth', slot: 'upper-left' },
      { creatureId: 'chordling', slot: 'upper-right' }, { creatureId: 'humming-bunny', slot: 'lower-left' }, { creatureId: 'rhythm-sprite', slot: 'lower-right', newlyUnlocked: true },
    ],
    positions: { 'bellwing-bird': { x: 0.15, y: 0.42 }, 'tempo-squirrel': { x: 0.86, y: 0.5 } },
    rewards: [
      { fruitType: 'apple', status: 'available', fruitSlotId: 'reward-slot-1' }, { fruitType: 'pear', status: 'available', fruitSlotId: 'reward-slot-2' },
      { fruitType: 'berry', status: 'claimed', fruitSlotId: 'reward-slot-5' }, { fruitType: 'peach', status: 'available', fruitSlotId: 'reward-overflow-1' },
    ] },
}

/** A hand-written valid version 1 snapshot (independent of any repository). */
export function snapshotData(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    kind: TREE_SNAPSHOT_KIND,
    version: TREE_SNAPSHOT_VERSION,
    capturedAt: '2026-12-01T09:30:00.000Z',
    localDate: '2026-12-01',
    scene: 'winter',
    tree: { stage: 3, flowerCount: 4, fruitCount: 2, glowLevel: 3, nibbler: 'hidden' },
    leaves: { earned: 50, visible: 48, drawn: 48, finalCanopy: false },
    conditions: { vacationDay: false, inactiveDays: 1, leafLossImminent: false },
    avatar: { avatarId: 'rescue_puppy' },
    creatures: {
      owned: ['bellwing-bird', 'tempo-squirrel', 'humming-bunny'],
      visitors: [
        { creatureId: 'bellwing-bird', slot: 'left', position: null, arriving: false },
        { creatureId: 'tempo-squirrel', slot: 'right', position: { x: 0.8, y: 0.6 }, arriving: true },
      ],
    },
    rewardFruits: [{ fruitType: 'apple', fruitSlotId: 'reward-slot-1', status: 'available' }],
    ...overrides,
  }
}
export const validSnapshot = (overrides: Partial<Record<string, unknown>> = {}): TreeSnapshot => validateTreeSnapshot(snapshotData(overrides))
