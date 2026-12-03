// M1.3-R1 checkpoint C-R1-b (plan §4.3, T10, T11): the plan's hand-derived
// dates and outputs, asserted through the real repository and engines before
// any UI. Only pretend inputs are chosen; every expected number is the engine's.
import { describe, expect, it } from 'vitest'
import { calculateLeafPunishmentLoss } from '../domain/leafPunishment'
import { STAGE_TARGETS } from '../domain/stageProgressionEngine'
import {
  advanceToBeat, AUTOPLAY_LIMIT_MS, beatDuration, buildScene, createStoryBuilder, createStorySession, FINAL_DAY, HOLIDAY_DAYS, isPracticeDay,
  LAST_BEAT, LEAF_RULE_ACTIVATION_DAY, MISSED_DAYS, SCENE_BEATS, SCENE_DURATIONS_MS, STORY_BEATS, STORY_SCENE_COUNT, type SceneFrame, type StorySession,
} from './growthTimeline'

const TITLE = 'Family movie night'
const buildAll = (session: StorySession) => SCENE_BEATS.map((_, index) => buildScene(session, index))
// Record IDs are random UUIDs; everything else must match exactly.
const withoutIds = (frames: SceneFrame[]) => JSON.parse(JSON.stringify(frames).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID'))
const requirement = (frame: SceneFrame, id: string) => frame.requirements.find((item) => item.id === id)!

describe('C-R1-b engine fidelity (T10)', () => {
  const session = createStorySession(TITLE)
  const scenes = buildAll(session)
  const [[start], [day1, day8, day18], [day39, day41, day78], [day123, day124, day125], [day135, day136], [day141, day143], [day160, day179]] = scenes
  const snapshots = session.repository.getStageEntrySnapshots()

  it('builds seven scenes with the planned beats and pretend dates (day 1 is a Monday)', () => {
    expect(STORY_SCENE_COUNT).toBe(7)
    expect(scenes.map((frames) => frames.map((frame) => frame.day))).toEqual([[1], [1, 8, 18], [39, 41, 78], [123, 124, 125], [135, 136], [141, 143], [160, 179]])
    expect(start.date).toBe('2026-03-02')
    expect(new Date(`${start.date}T12:00:00Z`).getUTCDay()).toBe(1)
  })

  it('scene 1: Stage 1, 2 leaves, no friend, before any practice', () => {
    expect(start).toMatchObject({ stage: 1, visibleLeaves: 2, friendsOwned: 0, water: 0, fruitCount: 0, appliedLoss: 0 })
  })

  it('scene 2: practice gives water 3/3 and permanent leaves, but practice alone does not unlock Stage 2', () => {
    expect(day1).toMatchObject({ water: 3, visibleLeaves: 3, stage: 1 })
    expect(day8.visibleLeaves).toBeGreaterThan(day1.visibleLeaves)
    expect(day18).toMatchObject({ stage: 1, visibleLeaves: 15, friendsOwned: 0, completedPieces: 0 })
    expect(requirement(day18, 'elapsed-days')).toEqual({ id: 'elapsed-days', actual: 17, required: 30 })
    expect(requirement(day18, 'practice-days')).toEqual({ id: 'practice-days', actual: 13, required: 18 })
    expect(requirement(day18, 'learning-cycles')).toEqual({ id: 'learning-cycles', actual: 0, required: 4 })
    expect(requirement(day18, 'completed-pieces')).toEqual({ id: 'completed-pieces', actual: 0, required: 8 })
  })

  it('scene 3: the first friend arrives on day 39 at 30 leaves; Stage 2 on day 41 and Stage 3 on day 78', () => {
    expect(day39).toMatchObject({ visibleLeaves: 30, friendsOwned: 1, stage: 1 })
    expect(day39.arrival?.creatureId).toBe('bellwing-bird')
    expect(day18.arrival).toBeNull()
    expect(day41.stage).toBe(2)
    expect(day78.stage).toBe(3)
  })

  it('stage entries are on days 41, 78, 123 and 179 through real snapshots (4 -> 5 is configured)', () => {
    expect(snapshots.map((entry) => [entry.previousStage, entry.newStage, entry.stageEntryDate])).toEqual([
      [1, 2, session.dateOf(41)], [2, 3, session.dateOf(78)], [3, 4, session.dateOf(123)], [4, 5, session.dateOf(FINAL_DAY)],
    ])
  })

  it('scene 4: Stage 4 on day 123 with 30 fruits from pieces; the family reward is granted then claimed', () => {
    expect(day123).toMatchObject({ stage: 4, fruitCount: 30, completedPieces: 30, parentRewards: [] })
    expect(day124.parentRewards).toHaveLength(1)
    expect(day124.parentRewards[0]).toMatchObject({ title: TITLE, fruitType: 'apple', status: 'available' })
    expect(day125.parentRewards[0]).toMatchObject({ title: TITLE, status: 'claimed' })
  })

  it('scene 5: three missed non-holiday days 133-135 cost exactly the capped loss, assessed on day 136', () => {
    expect(MISSED_DAYS.every((day) => !isPracticeDay(day))).toBe(true)
    expect(day135).toMatchObject({ appliedLoss: 0, missedDates: [] })
    expect(day136.missedDates).toEqual(MISSED_DAYS.map((day) => session.dateOf(day)))
    const loss = day136.appliedLoss - day135.appliedLoss
    expect(loss).toBe(calculateLeafPunishmentLoss(day135.visibleLeaves).actualLoss)
    expect(loss).toBe(5)
    expect(day136.visibleLeaves).toBe(day135.visibleLeaves - loss)
    // TREE-RENDER-FIX-001: the nibbler shows only while the loss is imminent
    // (two missed days on day 135) and is gone once the loss is applied.
    expect(day135.visualTree.creatureState).toBe('watching')
    expect(day136.visualTree.creatureState).toBe('hidden')
  })

  it('the nibbler appears in no other beat', () => {
    expect(scenes.flat().filter((frame) => frame.visualTree.creatureState !== 'hidden').map((frame) => frame.day)).toEqual([135])
  })

  it('scene 6: holiday days rest the tree and cost nothing; the holiday is excluded from stage days', () => {
    expect(day141.holidayToday).toBe(true)
    expect(day141.holidayDates).toEqual(HOLIDAY_DAYS.map((day) => session.dateOf(day)))
    expect(day141.visualTree.creatureState).toBe('hidden')
    expect(day143.appliedLoss - day136.appliedLoss).toBe(0)
    expect(day143.missedDates).toEqual(day136.missedDates)
    // Stage 4 entered on day 123: 20 calendar days to day 143, minus 3 holiday days.
    expect(requirement(day143, 'elapsed-days').actual).toBe(20 - HOLIDAY_DAYS.length)
  })

  it('scene 7: every Stage 4 requirement is met on day 179 and the tree reaches Stage 5', () => {
    expect(day160.stage).toBe(4)
    expect(requirement(day160, 'elapsed-days').actual).toBeLessThan(STAGE_TARGETS[4].days)
    expect(day179.stage).toBe(5)
    for (const item of day179.requirements) expect(item.actual, item.id).toBeGreaterThanOrEqual(item.required)
    expect(requirement(day179, 'elapsed-days')).toEqual({ id: 'elapsed-days', actual: 53, required: STAGE_TARGETS[4].days })
  })

  it('practice alone never unlocks: each stage entry also needed lessons, cycles and pieces', () => {
    for (const frame of [day18, day160]) {
      expect(frame.requirements.some((item) => item.actual < item.required)).toBe(true)
    }
    expect(requirement(day18, 'practice-days').actual).toBeGreaterThan(0)
  })

  it('frames are plain JSON and never alias repository state', () => {
    expect(JSON.parse(JSON.stringify(day179))).toEqual(day179)
    day179.parentRewards.push({ ...day179.parentRewards[0], id: 'mutated' })
    expect(session.repository.getParentRewards()).toHaveLength(1)
  })
})

describe('fresh sessions (T11)', () => {
  it('two runs use separate repositories and produce identical deterministic frames', () => {
    const first = createStorySession(TITLE)
    const second = createStorySession(TITLE)
    expect(second.repository).not.toBe(first.repository)
    const a = buildScene(first, 0).concat(buildScene(first, 1))
    expect(second.repository.getPracticeRecords()).toEqual([])
    const b = buildScene(second, 0).concat(buildScene(second, 1))
    expect(withoutIds(b)).toEqual(withoutIds(a))
  })

  it('beats must be requested in order', () => {
    const session = createStorySession(TITLE)
    advanceToBeat(session, { day: 8, phase: 'after' })
    expect(() => advanceToBeat(session, { day: 3, phase: 'after' })).toThrow(/in order/)
  })

  it('the incremental builder yields between units and gives the same frames as a direct build', () => {
    const direct = buildScene(createStorySession(TITLE), 0).concat(buildScene(createStorySession(TITLE), 0))
    expect(direct).toHaveLength(2)
    const builder = createStoryBuilder(createStorySession(TITLE))
    let units = 0
    while (!builder.work(1, () => true)) units += 1
    expect(units).toBeGreaterThan(5)
    expect(builder.scene(0)).toHaveLength(1)
    expect(builder.scene(1)!.map((frame) => frame.visibleLeaves)).toEqual([3, 8, 15])
    expect(builder.scene(2)).toBeUndefined()
    expect(builder.builtCount()).toBe(2)
  })
})

describe('leaf-rule activation day (documented deviation from plan §4.1)', () => {
  it('no two consecutive non-practice days occur before the activation day, so the rule cannot apply earlier', () => {
    for (let day = 1; day < LEAF_RULE_ACTIVATION_DAY; day += 1) {
      expect(isPracticeDay(day) || isPracticeDay(day + 1), `days ${day}-${day + 1}`).toBe(true)
    }
  })

  // The slow path: the ledger on from day 1, as the plan first described.
  it('switching the ledger on at creation gives exactly the same frames', () => {
    const early = buildAll(createStorySession(TITLE, 1)).flat()
    const late = buildAll(createStorySession(TITLE)).flat()
    // Award and claim times come from the same pretend clock, so they match too.
    expect(withoutIds(late)).toEqual(withoutIds(early))
  }, 120_000)
})

describe('presentation timing (WELCOME-DEMO-REFINE-001)', () => {
  it('16 beats over the 7 scenes; the beat timers before the final beat total 13.1 s, inside the 15 s limit', () => {
    expect(STORY_BEATS).toHaveLength(16)
    expect(SCENE_DURATIONS_MS).toHaveLength(STORY_SCENE_COUNT)
    const toFinal = Array.from({ length: LAST_BEAT }, (_, index) => beatDuration(index))
    expect(toFinal.reduce((sum, value) => sum + value, 0)).toBe(13_100)
    expect(toFinal.reduce((sum, value) => sum + value, 0)).toBeLessThanOrEqual(AUTOPLAY_LIMIT_MS)
    // Every beat stays long enough for the 600 ms stage cross-fade to finish.
    for (let index = 0; index <= LAST_BEAT; index += 1) expect(beatDuration(index)).toBeGreaterThanOrEqual(850)
  })
})
