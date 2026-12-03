// Literal historical Music Tree snapshots for preservation tests
// (MUSIC-TREE-INITIAL-TWO-LEAVES-IMPL-001). Synthetic test data, no real user data.
//
// They were captured once from the pre-change factories (16 initial leaves,
// baseline marker 2) and are deliberately NOT derived from createFreshState()
// or createDemoState(): those factories now create 2-leaf trees, while existing
// saved trees must keep their own stored values. Do not compute these values
// from INITIAL_EARNED_LEAF_COUNT.
import { STORAGE_KEY, type PersistedState } from '../../data/localRepository'
import type { StorageLike } from '../../storage/scopedStorage'

const FRESH_16 = {
  version: 1,
  leafRewardConfig: { targetMinutes: 20, rewardOnTarget: true, rewardOnFocusedPractice: true, rewardOnBreakthrough: true },
  leafPunishment: null,
  creatureCollection: { baselinePermanentLeafCount: 0, ownedCreatures: [] },
  childProfile: { id: 'child_001', displayName: 'Lucy', avatarId: 'ice_princess' },
  practiceRecords: [],
  homeworkItems: [],
  teacherEvaluations: [],
  lessonEvaluations: [],
  completedPieces: [],
  concerts: [],
  rewards: [
    { id: 'reward_movie', name: 'Choose the family movie', active: true, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
    { id: 'reward_ice_cream', name: 'Visit an ice-cream shop', active: true, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
    { id: 'reward_playdate', name: 'Invite a friend for a playdate', active: false, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
  ],
  rewardProgress: { childId: 'child_001', rewardPracticeDates: [], rewardCompletedPieceIds: [], rewardHighestTeacherEvaluationIds: [], updatedAt: '2026-11-01' },
  specialFruits: [],
  treeState: {
    treeHealth: 75,
    growthLevel: 2,
    waterBalance: 0,
    rootStrength: 3,
    leafCount: 16,
    flowerCount: 2,
    fruitCount: 0,
    branchLevel: 2,
    glowLevel: 1,
    currentInactivityDays: 0,
    creatureState: 'hidden',
    recoveryState: 'stable',
    unlockedDecorations: ['moon-glow'],
    unlockedCreatures: [],
    completedPieces: [],
    totalPracticeDays: 0,
    totalPracticeMinutes: 0,
    currentPracticeStreak: 0,
    longestPracticeStreak: 0,
    lastPracticeDate: null,
    lastTeacherEvaluationDate: null,
    stage: 1,
    message: 'Your Music Tree is glowing softly tonight.',
  },
  stageEntrySnapshots: [],
  learningCycles: [],
  rewardReminders: [],
  vacationPeriods: [],
  rootAwards: [],
  parentRewards: [],
  leafGrowthEvents: [],
  migrationBaseEarnedLeafCount: 16,
  rewardReminderBaselineLeafCount: 16,
  initialLeafBaselineVersion: 2,
}

const SAVED_DEMO_16 = {
  version: 1,
  leafRewardConfig: { targetMinutes: 20, rewardOnTarget: true, rewardOnFocusedPractice: true, rewardOnBreakthrough: true },
  leafPunishment: null,
  creatureCollection: { baselinePermanentLeafCount: 0, ownedCreatures: [] },
  childProfile: { id: 'child_001', displayName: 'Lucy', avatarId: 'ice_princess' },
  practiceRecords: [
    {
      id: 'practice_001',
      childId: 'child_001',
      date: '2026-07-28',
      minutes: 15,
      quality: 'focused',
      achievements: ['assigned_section', 'rhythm_improved'],
      customAchievement: '',
      improvement: 'small',
      parentNote: 'Steady and musical today.',
      createdAt: '2026-07-28T12:00:00.000Z',
      updatedAt: '2026-07-28T12:00:00.000Z',
    },
    {
      id: 'practice_002',
      childId: 'child_001',
      date: '2026-07-29',
      minutes: 20,
      quality: 'focused',
      achievements: ['completed_today_task', 'tried_without_help'],
      customAchievement: '',
      improvement: 'clear',
      parentNote: 'The phrase sounded more even.',
      createdAt: '2026-07-29T12:00:00.000Z',
      updatedAt: '2026-07-29T12:00:00.000Z',
    },
    {
      id: 'practice_003',
      childId: 'child_001',
      date: '2026-07-30',
      minutes: 10,
      quality: 'normal',
      achievements: ['assigned_section'],
      customAchievement: '',
      improvement: 'small',
      parentNote: 'A little slower today but careful.',
      createdAt: '2026-07-30T12:00:00.000Z',
      updatedAt: '2026-07-30T12:00:00.000Z',
    },
    {
      id: 'practice_004',
      childId: 'child_001',
      date: '2026-07-31',
      minutes: 25,
      quality: 'focused',
      achievements: ['played_difficult_section', 'remembered_notes_independently'],
      customAchievement: '',
      improvement: 'clear',
      parentNote: 'Lovely focus and confidence.',
      createdAt: '2026-07-31T12:00:00.000Z',
      updatedAt: '2026-07-31T12:00:00.000Z',
    },
    {
      id: 'practice_005',
      childId: 'child_001',
      date: '2026-08-01',
      minutes: 18,
      quality: 'focused',
      achievements: ['assigned_section'],
      customAchievement: '',
      improvement: 'small',
      parentNote: 'Nice calm start to the week.',
      createdAt: '2026-08-01T12:00:00.000Z',
      updatedAt: '2026-08-01T12:00:00.000Z',
    },
    {
      id: 'practice_006',
      childId: 'child_001',
      date: '2026-08-02',
      minutes: 12,
      quality: 'normal',
      achievements: ['played_whole_piece'],
      customAchievement: '',
      improvement: 'clear',
      parentNote: 'A cheerful, strong run through the piece.',
      createdAt: '2026-08-02T12:00:00.000Z',
      updatedAt: '2026-08-02T12:00:00.000Z',
    },
  ],
  homeworkItems: [
    {
      id: 'homework_item_001',
      childId: 'child_001',
      title: 'Little Snow Waltz',
      type: 'piece',
      section: 'Bars 1–16',
      instruction: 'Practise slowly with steady rhythm',
      status: 'active',
      createdAt: '2026-08-01',
    },
    {
      id: 'homework_item_002',
      childId: 'child_001',
      title: 'C major scale',
      type: 'scale',
      instruction: 'Two times with each hand',
      status: 'active',
      createdAt: '2026-08-01',
    },
    {
      id: 'homework_item_003',
      childId: 'child_001',
      title: 'Rhythm exercise',
      type: 'rhythm',
      section: 'Page 8',
      status: 'active',
      createdAt: '2026-08-01',
    },
  ],
  teacherEvaluations: [],
  lessonEvaluations: [],
  completedPieces: [{ id: 'completed_piece_001', pieceName: 'Little Star', completionDate: '2026-08-02', confirmedBy: 'teacher', note: 'Lovely relaxed playing.' }],
  concerts: [],
  rewards: [
    { id: 'reward_movie', name: 'Choose the family movie', active: true, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
    { id: 'reward_ice_cream', name: 'Visit an ice-cream shop', active: true, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
    { id: 'reward_playdate', name: 'Invite a friend for a playdate', active: false, createdAt: '2026-08-01', updatedAt: '2026-08-01' },
  ],
  rewardProgress: {
    childId: 'child_001',
    rewardPracticeDates: [],
    rewardCompletedPieceIds: ['completed_piece_001'],
    rewardHighestTeacherEvaluationIds: [],
    updatedAt: '2026-08-01',
  },
  specialFruits: [],
  treeState: {
    treeHealth: 75,
    growthLevel: 2,
    waterBalance: 0,
    rootStrength: 3,
    leafCount: 16,
    flowerCount: 3,
    fruitCount: 0,
    branchLevel: 2,
    glowLevel: 2,
    currentInactivityDays: 0,
    creatureState: 'hidden',
    recoveryState: 'stable',
    unlockedDecorations: ['moon-glow'],
    unlockedCreatures: [],
    completedPieces: [],
    totalPracticeDays: 0,
    totalPracticeMinutes: 0,
    currentPracticeStreak: 0,
    longestPracticeStreak: 0,
    lastPracticeDate: null,
    lastTeacherEvaluationDate: null,
    stage: 1,
    message: 'The tree is glowing with happy practice memories.',
  },
  stageEntrySnapshots: [],
  learningCycles: [],
  rewardReminders: [],
  vacationPeriods: [],
  rootAwards: [],
  parentRewards: [],
  leafGrowthEvents: [],
  migrationBaseEarnedLeafCount: 16,
  rewardReminderBaselineLeafCount: 16,
  initialLeafBaselineVersion: 2,
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** An untouched fresh tree saved by the 16-leaf build (marker 2). */
export const legacyFresh16 = (): PersistedState => clone(FRESH_16) as unknown as PersistedState

/** An untouched fresh tree saved by the earlier 12-leaf build (marker 1). */
export const legacyFresh12 = (): PersistedState => {
  const state = legacyFresh16()
  state.treeState.leafCount = 12
  state.migrationBaseEarnedLeafCount = 12
  state.rewardReminderBaselineLeafCount = 12
  state.initialLeafBaselineVersion = 1
  return state
}

/** A developer demo saved by the 16-leaf build (marker 2). */
export const savedDemo16 = (): PersistedState => clone(SAVED_DEMO_16) as unknown as PersistedState

/** The untouched legacy 29-leaf demo, saved before baseline markers existed. */
export const legacyDemo29 = (): PersistedState => {
  const state = savedDemo16()
  delete state.initialLeafBaselineVersion
  state.treeState.leafCount = 29
  state.migrationBaseEarnedLeafCount = 29
  state.rewardReminderBaselineLeafCount = 29
  return state
}

/** Stores a snapshot under the repository key, so the next repository load reads it as an existing tree. */
export const seedSnapshot = <S extends Pick<StorageLike, 'setItem'>>(storage: S, state: PersistedState = legacyFresh16()): S => {
  storage.setItem(STORAGE_KEY, JSON.stringify(state))
  return storage
}
