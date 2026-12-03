// M1.3-R1 growth story timeline (docs/planning/M1-3-R1-PLAN.md §4).
// Every run uses a brand-new memory storage, simulated clock and ordinary
// repository. The schedule below chooses only pretend inputs (dates, minutes,
// quality, homework, scores, the reward and the holiday). The existing engines
// decide stages, leaves, water, friends, fruits, losses and holiday handling,
// and every number a frame carries is read back from the repository getters.
import { createLocalRepository, type LocalRepository } from '../data/localRepository'
import { selectVisibleCreatures, type CreatureSlot } from '../domain/creatures/creatureCollection'
import type { CreatureId } from '../domain/creatures/creatureCatalog'
import { LEAF_PUNISHMENT_INTERVAL, LEAF_PUNISHMENT_LOSS } from '../domain/leafPunishment'
import { isLeafLossImminent } from '../domain/leafLossWarning'
import { localCalendarDate } from '../domain/localCalendarDate'
import type { ParentReward } from '../domain/parentReward'
import type { StageRequirement } from '../domain/stageProgressionEngine'
import { deriveInactivityTreeState } from '../domain/treeInactivity'
import type { TreeStage } from '../domain/treeStageBlueprints'
import type { HomeworkItemEvaluation, PracticeRecord, TreeState } from '../domain/types'
import { isVacationDay } from '../domain/vacation'
import { createMemoryStorage } from '../storage/scopedStorage'
import { createSimulatedClock, type SimulatedClock } from './simulatedClock'

// Pretend day 1 is a Monday, at noon UTC, so day labels never straddle a
// midnight or a DST change (as in M1.3).
export const STORY_START = '2026-03-02T12:00:00.000Z'
export const STORY_TIME_ZONE = 'UTC'
export const PRACTICE_MINUTES = 20
// The existing rule's constants, shown to explain it; never re-implemented.
export const MISSED_DAYS_PER_LOSS = LEAF_PUNISHMENT_INTERVAL
export const RULE_LEAF_LOSS = LEAF_PUNISHMENT_LOSS

// Pretend schedule (inputs only; plan §4.2). Day N is pretend day N.
export const FIRST_HOMEWORK_DAY = 19
export const FIRST_LESSON_DAY = 20
export const LAST_LESSON_DAY = 174
export const REWARD_GRANT_DAY = 124
export const REWARD_CLAIM_DAY = 125
export const MISSED_DAYS = [133, 134, 135] as const
export const HOLIDAY_ADDED_DAY = 139
export const HOLIDAY_DAYS = [140, 141, 142] as const
export const FINAL_DAY = 179
const EXTRA_PRACTICE_DAYS = new Set([136, 143])
const NO_PRACTICE_DAYS = new Set<number>([...MISSED_DAYS, ...HOLIDAY_DAYS])
/**
 * The existing leaf-loss ledger is switched on through its public opt-in when
 * this pretend day begins (its rule then starts the next day). Plan §4.1
 * switched it on at creation. The engine's reconciliation re-reads every leaf
 * award on each call, which made a run take seconds; before this day the
 * schedule never has two non-practice days in a row, so the rule cannot
 * produce a loss earlier and every frame is identical (asserted in tests).
 */
export const LEAF_RULE_ACTIVATION_DAY = 127

const DAY_MS = 86_400_000
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
// 0 = Monday … 6 = Sunday (day 1 is a Monday).
const weekday = (day: number) => (day - 1) % 7
const SATURDAY = 5

export const isPracticeDay = (day: number) => !NO_PRACTICE_DAYS.has(day)
  && (EXTRA_PRACTICE_DAYS.has(day) || [0, 1, 3, 4, 5].includes(weekday(day)))
export const isLessonDay = (day: number) => day >= FIRST_LESSON_DAY && day <= LAST_LESSON_DAY && weekday(day) === SATURDAY

/** When a beat is captured on its day: before or after that day's inputs. */
export type BeatPhase = 'before' | 'after'
export type BeatSpec = { day: number; phase: BeatPhase }

// Plan §5 storyboard: the pretend day of every beat, per scene.
export const SCENE_BEATS: readonly (readonly BeatSpec[])[] = [
  [{ day: 1, phase: 'before' }],
  [{ day: 1, phase: 'after' }, { day: 8, phase: 'after' }, { day: 18, phase: 'after' }],
  [{ day: 39, phase: 'after' }, { day: 41, phase: 'after' }, { day: 78, phase: 'after' }],
  [{ day: 123, phase: 'after' }, { day: 124, phase: 'after' }, { day: 125, phase: 'after' }],
  [{ day: 135, phase: 'after' }, { day: 136, phase: 'before' }],
  [{ day: 141, phase: 'after' }, { day: 143, phase: 'after' }],
  [{ day: 160, phase: 'after' }, { day: FINAL_DAY, phase: 'after' }],
]
export const STORY_SCENE_COUNT = SCENE_BEATS.length
/**
 * Autoplay length of each scene (ms). Presentation timing only
 * (WELCOME-DEMO-REFINE-001): 1.2 s for the opening beat, then 850 ms per beat,
 * so autoplay reaches the final beat after 13.1 s, inside the PO's 15 s limit
 * with room for rendering. Frames, inputs and engines are unchanged.
 */
export const SCENE_DURATIONS_MS = [1200, 2550, 2550, 2550, 1700, 1700, 1700] as const
/** The PO limit from Play to the final beat's completion controls. */
export const AUTOPLAY_LIMIT_MS = 15_000
/** One entry per beat, in order: 16 beats over 7 scenes. */
export const STORY_BEATS = SCENE_BEATS.flatMap((beats, scene) => beats.map((_, beat) => ({ scene, beat })))
export const LAST_BEAT = STORY_BEATS.length - 1
export const beatDuration = (index: number) => {
  const { scene } = STORY_BEATS[index]
  return SCENE_DURATIONS_MS[scene] / SCENE_BEATS[scene].length
}

export type StorySession = {
  readonly repository: LocalRepository
  readonly clock: SimulatedClock
  readonly startDate: string
  /** The current pretend day (1 = the first day). */
  day(): number
  today(): string
  dateOf(day: number): string
}

// Where a session is in its pretend time: the day, and whether that day's
// inputs have run. Kept out of the session object so callers cannot move it.
type Position = { day: number; phase: BeatPhase; rewardTitle: string; activationDay: number }
const positions = new WeakMap<StorySession, Position>()

/**
 * A brand-new pretend tree. Nothing is read from or written to the browser, a
 * guest, an account or a profile. `() => 0` goes through the repository's
 * existing creatureRandom parameter only so the friend's species is stable;
 * the creature engine still decides when a friend arrives.
 * `activationDay` exists for the equivalence test only.
 */
export function createStorySession(rewardTitle: string, activationDay = LEAF_RULE_ACTIVATION_DAY): StorySession {
  const clock = createSimulatedClock(STORY_START)
  const repository = createLocalRepository(createMemoryStorage(), STORY_TIME_ZONE, () => 0, clock)
  const today = () => localCalendarDate(clock.now(), STORY_TIME_ZONE)
  const startDate = today()
  const session: StorySession = {
    repository, clock, startDate, today,
    day: () => positions.get(session)!.day,
    dateOf: (day) => addDays(startDate, day - 1),
  }
  positions.set(session, { day: 1, phase: 'before', rewardTitle, activationDay })
  if (activationDay <= 1) repository.activateLeafPunishment()
  return session
}

const pretendPractice = (date: string): Omit<PracticeRecord, 'id' | 'childId' | 'createdAt' | 'updatedAt'> => ({
  date, minutes: PRACTICE_MINUTES, quality: 'focused', achievements: ['assigned_section'], customAchievement: '', improvement: 'clear', parentNote: '',
})

const addTwoPieces = (repository: LocalRepository, day: number) => {
  repository.addHomeworkItem({ title: `Piece ${day}a`, section: '', instruction: '', type: 'piece' })
  repository.addHomeworkItem({ title: `Piece ${day}b`, section: '', instruction: '', type: 'piece' })
}

/** The day's pretend inputs, in a fixed order, through public methods only. */
function runDay(session: StorySession, rewardTitle: string) {
  const { repository } = session
  const day = session.day()
  if (isPracticeDay(day)) repository.savePracticeRecord(pretendPractice(session.today()))
  if (day === FIRST_HOMEWORK_DAY) addTwoPieces(repository, day)
  if (isLessonDay(day)) {
    const items: HomeworkItemEvaluation[] = repository.getHomeworkItems().filter((item) => item.status === 'active')
      .map((item) => ({ homeworkItemId: item.id, score: 80, improvement: 'clear', completed: true }))
    repository.saveLessonEvaluation(items)
    addTwoPieces(repository, day)
  }
  if (day === REWARD_GRANT_DAY) repository.grantParentReward(rewardTitle, 'apple')
  if (day === REWARD_CLAIM_DAY) {
    const reward = repository.getParentRewards().find((item) => item.status === 'available')
    if (reward) repository.claimParentReward(reward.id)
  }
  if (day === HOLIDAY_ADDED_DAY) repository.addVacationPeriod({ startDate: session.dateOf(HOLIDAY_DAYS[0]), endDate: session.dateOf(HOLIDAY_DAYS[HOLIDAY_DAYS.length - 1]), note: '' })
}

export type FrameRequirement = Pick<StageRequirement, 'id' | 'actual' | 'required'>

/** An immutable, plain-JSON picture of the pretend tree at one beat. */
export type SceneFrame = {
  day: number
  date: string
  stage: TreeStage
  /** The tree as the Child view draws it: visible leaves, inactivity dimming unless today is a holiday, and the nibbler only when a leaf loss is imminent. */
  visualTree: TreeState
  visibleLeaves: number
  water: number
  fruitCount: number
  completedPieces: number
  friendsOwned: number
  /** The engine's single visible arrival and its slot, if any. */
  arrival: { creatureId: CreatureId; slot: CreatureSlot } | null
  parentRewards: ParentReward[]
  requirements: FrameRequirement[]
  /** Applied leaf loss so far (ledger total). */
  appliedLoss: number
  /** Missed dates of every assessed block so far. */
  missedDates: string[]
  holidayToday: boolean
  holidayDates: string[]
}

export function captureFrame(session: StorySession): SceneFrame {
  const { repository } = session
  const today = session.today()
  const treeState = repository.getTreeState()
  const leafState = repository.getLeafState(today)
  const vacations = repository.getVacationPeriods()
  const holidayToday = isVacationDay(today, vacations)
  const withLeaves = { ...treeState, leafCount: leafState.visibleLeafCount }
  const collection = repository.getCreatureCollection()
  const arrival = selectVisibleCreatures(collection).find((owned) => owned.newlyUnlocked)
  const ledger = repository.getLeafPunishmentLedger()
  const dimmedTree = holidayToday ? withLeaves : deriveInactivityTreeState(withLeaves, today)
  const leafLossImminent = isLeafLossImminent({ ledger, practiceRecords: repository.getPracticeRecords(), vacationPeriods: vacations, currentDate: today })
  const holidayDates = vacations.filter((period) => !period.cancelledAt).flatMap((period) => {
    const dates: string[] = []
    for (let date = period.startDate; date <= period.endDate; date = addDays(date, 1)) dates.push(date)
    return dates
  })
  return {
    day: session.day(),
    date: today,
    stage: Math.min(5, Math.max(1, treeState.stage)) as TreeStage,
    visualTree: { ...dimmedTree, creatureState: leafLossImminent ? 'watching' : 'hidden' },
    visibleLeaves: leafState.visibleLeafCount,
    water: repository.getDailyWater(today),
    fruitCount: treeState.fruitCount,
    completedPieces: repository.getCompletedPieces().length,
    friendsOwned: collection.ownedCreatures.length,
    arrival: arrival?.visibleSlotId ? { creatureId: arrival.creatureId, slot: arrival.visibleSlotId } : null,
    parentRewards: repository.getParentRewards(),
    requirements: repository.getCurrentStageProgression().requirements.map(({ id, actual, required }) => ({ id, actual, required })),
    appliedLoss: repository.getLeafPunishmentBalance().appliedLoss,
    missedDates: (ledger?.events ?? []).flatMap((event) => event.missedDates),
    holidayToday,
    holidayDates,
  }
}

/**
 * One bounded unit of work towards a beat: either the current day's inputs or
 * the move to the next day. Returns the beat's frame once it is reached.
 * A new day that shows a "before" beat first runs the public leaf-loss
 * reconciliation, as the live app's lifecycle does when a day begins
 * (practice saves reconcile on their own).
 */
export function stepTowards(session: StorySession, beat: BeatSpec): SceneFrame | null {
  const position = positions.get(session)!
  if (beat.day < position.day || (beat.day === position.day && position.phase === 'after' && beat.phase === 'before')) {
    throw new Error('Story beats must be built in order.')
  }
  if (position.day === beat.day && position.phase === beat.phase) {
    if (beat.phase === 'before' && session.repository.getLeafPunishmentLedger()) session.repository.reconcileLeafPunishment()
    return captureFrame(session)
  }
  if (position.phase === 'before') {
    runDay(session, position.rewardTitle)
    position.phase = 'after'
  } else {
    session.clock.advanceDays(1)
    position.day += 1
    position.phase = 'before'
    if (position.day === position.activationDay) session.repository.activateLeafPunishment()
  }
  return null
}

export function advanceToBeat(session: StorySession, beat: BeatSpec): SceneFrame {
  for (;;) {
    const frame = stepTowards(session, beat)
    if (frame) return frame
  }
}

/** Builds one scene's frames at once (scenes must be built in order). */
export function buildScene(session: StorySession, scene: number): SceneFrame[] {
  const beats = SCENE_BEATS[scene]
  if (!beats) throw new Error(`Unknown story scene ${scene}.`)
  return beats.map((beat) => advanceToBeat(session, beat))
}

export type StoryBuilder = {
  /** How many scenes are built so far. */
  builtCount(): number
  /** The frames of a scene, once it is built. */
  scene(index: number): readonly SceneFrame[] | undefined
  /**
   * Works towards scene `index` in small units until it is built or
   * `shouldYield()` returns true. Returns true when the scene is ready.
   */
  work(index: number, shouldYield: () => boolean): boolean
}

/** Incremental scene building, so a caller can spread the work over ticks. */
export function createStoryBuilder(session: StorySession): StoryBuilder {
  const built: SceneFrame[][] = []
  let pending: SceneFrame[] = []
  return {
    builtCount: () => built.length,
    scene: (index) => built[index],
    work: (index, shouldYield) => {
      while (built.length <= index && built.length < STORY_SCENE_COUNT) {
        const frame = stepTowards(session, SCENE_BEATS[built.length][pending.length])
        if (frame) {
          pending.push(frame)
          if (pending.length === SCENE_BEATS[built.length].length) { built.push(pending); pending = [] }
        }
        if (built.length <= index && shouldYield()) return false
      }
      return built.length > index
    },
  }
}
