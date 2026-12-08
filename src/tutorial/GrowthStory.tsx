// M1.3-R1 renderer (plan §5-§6): one spacious scene with the real tree and
// creature art, a short caption, an engine-fed requirement strip and native
// controls. It reads only plain frames from its own pretend session: never a
// live repository, browser storage, the profile or the network.
// WELCOME-DEMO-REFINE-001: every frame is prepared before autoplay starts, so
// a playthrough reaches the final beat inside 15 s; large Stage and Leaves
// counters and one highlighted change per beat sit beside the tree, and the
// facts and requirement chips move into a "More details" disclosure.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CreatureIllustration } from '../components/creatures/CreatureIllustration'
import { MusicTree } from '../components/tree/MusicTree'
import { TreeStageTransition } from '../components/tree/TreeStageTransition'
import '../components/creatures/creatures.css'
import { localCalendarDate } from '../domain/localCalendarDate'
import { seasonOf } from '../domain/season'
import { TREE_STAGE_BLUEPRINTS } from '../domain/treeStageBlueprints'
import { formatMessage, LANG_ATTRIBUTE, MESSAGES, type Locale, type Messages } from '../i18n/messages'
import {
  beatDuration, createStoryBuilder, createStorySession, LAST_BEAT, MISSED_DAYS_PER_LOSS, RULE_LEAF_LOSS, STORY_BEATS,
  STORY_SCENE_COUNT, type SceneFrame, type StoryBuilder,
} from './growthTimeline'
import './growthStory.css'

// Prefetch works in slices of this many milliseconds, then yields to the page.
const PREFETCH_SLICE_MS = 12
const LAST_SCENE = STORY_SCENE_COUNT - 1
const REQUIREMENT_STRIP = ['elapsed-days', 'practice-days', 'learning-cycles', 'completed-pieces'] as const

type Run = { id: number; builder: StoryBuilder }
type Slot = 'a' | 'b'
type Shown = { frame: SceneFrame; slot: Slot }
type Display = { current: Shown; outgoing: Shown | null }

/** A brand-new pretend session with Scene 1 built (plan §4.4). */
function startRun(id: number, t: Messages): Run {
  const builder = createStoryBuilder(createStorySession(t.growthStoryReward))
  builder.work(0, () => false)
  return { id, builder }
}

const frameAt = (run: Run, index: number) => {
  const { scene, beat } = STORY_BEATS[index]
  return run.builder.scene(scene)?.[beat]
}

function requirementLabel(t: Messages, id: string): string {
  switch (id) {
    case 'elapsed-days': return t.growthStoryReqDays
    case 'practice-days': return t.growthStoryReqPracticeDays
    case 'learning-cycles': return t.growthStoryReqLessons
    case 'qualified-lessons': return t.growthStoryReqQualifiedLessons
    case 'qualified-improvements': return t.growthStoryReqImprovements
    case 'completed-pieces': return t.growthStoryReqPieces
    default: return id
  }
}

type BeatText = { caption: string; detail?: string; stageName?: string }

/**
 * The caption of one beat. Numbers come only from frames (engine getters) or
 * the rule's constants; a caption that a frame does not support is not shown.
 */
function beatText(t: Messages, run: Run, index: number, frame: SceneFrame): BeatText {
  const { scene, beat } = STORY_BEATS[index]
  const previous = index > 0 ? frameAt(run, index - 1) : undefined
  const stage = { stage: frame.stage }
  const lossSince = (reference: SceneFrame | undefined) => frame.appliedLoss - (reference?.appliedLoss ?? frame.appliedLoss)
  const lossText = (loss: number) => loss > 0 ? formatMessage(t.growthStory5b, { loss }) : t.growthStoryNoLoss
  switch (`${scene}.${beat}`) {
    case '0.0': return { caption: t.growthStory1, detail: t.growthStory1Sub }
    case '1.0': return { caption: t.growthStory2a, detail: formatMessage(t.growthStoryWater, { water: frame.water }) }
    case '1.1': return { caption: t.growthStory2b }
    case '1.2': return { caption: t.growthStory2c }
    case '2.0': return { caption: frame.arrival ? t.growthStory3a : t.growthStory2b }
    case '2.1': return { caption: formatMessage(t.growthStory3b, stage) }
    case '2.2': return { caption: formatMessage(t.growthStory3c, stage) }
    case '3.0': return { caption: formatMessage(t.growthStory4a, stage) }
    case '3.1': return { caption: t.growthStory4b }
    case '3.2': {
      const claimed = frame.parentRewards.find((reward) => reward.status === 'claimed')
      return { caption: claimed ? formatMessage(t.growthStory4c, { reward: claimed.title }) : t.growthStory4b }
    }
    case '4.0': return { caption: formatMessage(t.growthStory5a, { days: MISSED_DAYS_PER_LOSS }) }
    case '4.1': return { caption: lossText(lossSince(previous)), detail: formatMessage(t.growthStory5Rule, { days: MISSED_DAYS_PER_LOSS, max: RULE_LEAF_LOSS }) }
    case '5.0': return { caption: frame.holidayToday ? t.growthStory6a : t.growthStory2b }
    case '5.1': {
      // Loss across the holiday: since the end of the missed-days scene.
      const reference = run.builder.scene(4)?.at(-1)
      return { caption: `${lossText(lossSince(reference))} ${t.growthStory6b}` }
    }
    case '6.0': return { caption: t.growthStory7a }
    default: return { caption: formatMessage(t.growthStory7b, stage), stageName: TREE_STAGE_BLUEPRINTS[frame.stage].name }
  }
}

type BeatChange = { kind: 'start' | 'stage' | 'friends' | 'leaves-up' | 'leaves-down' | 'none'; text: string }

/**
 * The one highlighted change of a beat, from the beat's frame and the frame of
 * the beat before it in story order (never interpolated): a new stage first,
 * then a new music friend, then the change in visible leaves.
 */
function beatChange(t: Messages, frame: SceneFrame, previous: SceneFrame | undefined): BeatChange {
  if (!previous) return { kind: 'start', text: t.growthStoryChangeStart }
  if (frame.stage !== previous.stage) return { kind: 'stage', text: formatMessage(t.growthStoryChangeStage, { from: previous.stage, to: frame.stage }) }
  const friends = frame.friendsOwned - previous.friendsOwned
  if (friends > 0) return { kind: 'friends', text: formatMessage(t.growthStoryChangeFriends, { count: friends }) }
  const leaves = frame.visibleLeaves - previous.visibleLeaves
  if (leaves > 0) return { kind: 'leaves-up', text: formatMessage(t.growthStoryChangeLeavesUp, { count: leaves }) }
  if (leaves < 0) return { kind: 'leaves-down', text: formatMessage(t.growthStoryChangeLeavesDown, { count: -leaves }) }
  return { kind: 'none', text: t.growthStoryChangeNone }
}

/** Fills {name} with the English blueprint name, marked as English. */
function withStageName(text: BeatText): ReactNode {
  if (!text.stageName) return text.caption
  const [before, after = ''] = text.caption.split('{name}')
  return <>{before}<span lang="en">{text.stageName}</span>{after}</>
}
const plainCaption = (text: BeatText) => text.stageName ? text.caption.replace('{name}', text.stageName) : text.caption

function useReducedMotion(): boolean {
  const query = () => typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const [reduced, setReduced] = useState(() => query()?.matches ?? false)
  useEffect(() => {
    const list = query()
    if (!list) return
    const onChange = () => setReduced(list.matches)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export type GrowthStoryProps = {
  locale: Locale
  /** "Back to my tree" in the app views, "Back to start" on Welcome. */
  returnLabel: string
  /** Owned by the overlay: unique per mount, so no story ID is ever reused. */
  idPrefixBase: string
  onClose: () => void
}

export function GrowthStory({ locale, returnLabel, idPrefixBase, onClose }: GrowthStoryProps) {
  const t = MESSAGES[locale]
  const [run, setRun] = useState(() => startRun(0, t))
  // The real season when the demo opens, not the pretend date's: one palette throughout.
  const [leafSeason] = useState(() => seasonOf(localCalendarDate()))
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  // Re-renders once a prefetched scene is ready.
  const [, setBuilt] = useState(1)
  const reducedMotion = useReducedMotion()
  const firstFrame = frameAt(run, 0)!
  const [display, setDisplay] = useState<Display>({ current: { frame: firstFrame, slot: 'a' }, outgoing: null })
  const [displayRun, setDisplayRun] = useState(run.id)
  const playRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const replayRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const focusAfterReplay = useRef(false)
  // Where uninterrupted autoplay started: its beat and time. Each beat is due
  // at a fixed offset from here, so render time never adds up (15 s limit).
  const playAnchor = useRef<{ index: number; at: number } | null>(null)

  const target = frameAt(run, index)
  const ready = target !== undefined
  // Autoplay starts only once every scene is built, so it never stalls.
  const allBuilt = run.builder.builtCount() === STORY_SCENE_COUNT
  const isLast = index === LAST_BEAT
  const canPlay = !reducedMotion

  // Keep the drawn tree in step with the beat (adjusting state while
  // rendering). A stage change cross-fades two prefixed instances; otherwise
  // the same instance re-renders, so only new leaves animate in.
  if (displayRun !== run.id) {
    setDisplayRun(run.id)
    setDisplay({ current: { frame: firstFrame, slot: 'a' }, outgoing: null })
  } else if (target && target !== display.current.frame) {
    const stageChanged = target.stage !== display.current.frame.stage
    const otherSlot: Slot = display.current.slot === 'a' ? 'b' : 'a'
    setDisplay(stageChanged && !reducedMotion
      ? { current: { frame: target, slot: otherSlot }, outgoing: display.current }
      : { current: { frame: target, slot: display.current.slot }, outgoing: null })
  }
  // Reduced motion switches to still frames: no autoplay and no fade.
  if (reducedMotion && playing) setPlaying(false)
  if (reducedMotion && display.outgoing) setDisplay({ current: display.current, outgoing: null })

  // At most one beat timer while playing; cleared on pause, navigation,
  // replay and unmount by this effect's cleanup. Pause, Back, Next, Replay,
  // a hidden page and reduced motion all stop playing, which drops the anchor.
  useEffect(() => {
    if (!playing || !ready || !allBuilt || isLast) {
      if (!playing) playAnchor.current = null
      return
    }
    const anchor = playAnchor.current ??= { index, at: performance.now() }
    let due = anchor.at
    for (let beat = anchor.index; beat <= index; beat += 1) due += beatDuration(beat)
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === LAST_BEAT) setPlaying(false)
    }, Math.max(0, due - performance.now()))
    return () => window.clearTimeout(timer)
  }, [playing, ready, allBuilt, isLast, index, run])

  // One cancellable prefetch timeout: builds every remaining scene in story
  // order (so the scene on screen comes first), in small slices so the page
  // stays responsive. It only touches this run's pretend session.
  useEffect(() => {
    if (run.builder.scene(LAST_SCENE)) return
    let timer = 0
    const tick = () => {
      const started = performance.now()
      const before = run.builder.builtCount()
      const done = run.builder.work(LAST_SCENE, () => performance.now() - started > PREFETCH_SLICE_MS)
      if (run.builder.builtCount() !== before) setBuilt(run.builder.builtCount())
      if (!done) timer = window.setTimeout(tick, 0)
    }
    timer = window.setTimeout(tick, 0)
    return () => window.clearTimeout(timer)
  }, [run])

  // The cross-fade ends when the leaving tree's own fade ends (no timer).
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const onAnimationEnd = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.classList.contains('growth-story-leaving')) return
      setDisplay((current) => current.outgoing ? { current: current.current, outgoing: null } : current)
    }
    scene.addEventListener('animationend', onAnimationEnd)
    return () => scene.removeEventListener('animationend', onAnimationEnd)
  }, [])

  // Hidden pages pause; they never resume on their own.
  useEffect(() => {
    const onVisibility = () => { if (document.visibilityState === 'hidden') setPlaying(false) }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Focus moves only inside the story, and only after the user's own action:
  // to Replay when the last beat replaces Play/Next, to Play (or Next) after Replay.
  useEffect(() => {
    if (!isLast) return
    const root = rootRef.current
    if (root && (document.activeElement === document.body || root.contains(document.activeElement))) replayRef.current?.focus()
  }, [isLast])
  useEffect(() => {
    if (!focusAfterReplay.current) return
    focusAfterReplay.current = false
    ;(playRef.current ?? nextRef.current)?.focus()
  }, [run])

  const back = () => { if (index === 0) return; setPlaying(false); setIndex(index - 1) }
  const next = () => { if (isLast) return; setPlaying(false); setIndex(index + 1) }
  const replay = () => {
    focusAfterReplay.current = true
    setPlaying(false)
    setIndex(0)
    setRun(startRun(run.id + 1, t))
  }

  const shown = display.current.frame
  const text = ready ? beatText(t, run, index, shown) : null
  const change = ready ? beatChange(t, shown, index > 0 ? frameAt(run, index - 1) : undefined) : null
  // Play was pressed before every scene was ready: say so instead of stalling silently.
  const waiting = playing && !allBuilt
  const sceneOf = formatMessage(t.growthStorySceneOf, { scene: STORY_BEATS[index].scene + 1, total: STORY_SCENE_COUNT })
  const announcement = text ? `${sceneOf}. ${plainCaption(text)}` : `${sceneOf}. ${t.growthStoryPreparing}`
  const requirement = (id: string) => shown.requirements.find((item) => item.id === id)
  const slots = display.outgoing ? [display.outgoing, display.current] : [display.current]

  return <div ref={rootRef} className="growth-story" lang={LANG_ATTRIBUTE[locale]} data-beat={index} data-playing={playing ? 'true' : 'false'} data-reduced-motion={reducedMotion ? 'true' : 'false'}>
    <header className="growth-story-header">
      <h2 id="growth-story-title">{t.growthStoryOpen}</h2>
      <p className="growth-story-day">{formatMessage(t.growthStoryDay, { day: shown.day })}</p>
      <p className="growth-story-count">{sceneOf}</p>
    </header>
    {/* The localized caption and requirement list describe the scene; the
        tree's built-in English label must not. */}
    <div ref={sceneRef} className="growth-story-scene" aria-hidden="true" data-busy={ready ? undefined : 'true'}>
      {slots.map(({ frame, slot }) => {
        const leaving = display.outgoing?.slot === slot
        return <div key={slot} className={`growth-story-tree${leaving ? ' growth-story-leaving' : display.outgoing ? ' growth-story-entering' : ''}`} data-slot={slot} data-day={frame.day}>
          <MusicTree treeState={frame.visualTree} stage={frame.stage} parentRewards={frame.parentRewards} idPrefix={`${idPrefixBase}${slot}-`} leafSeason={leafSeason} />
        </div>
      })}
      {display.outgoing && <svg className="growth-story-transition" viewBox="0 0 320 300">
        <TreeStageTransition active fromStage={display.outgoing.frame.stage} toStage={display.current.frame.stage} />
      </svg>}
      {shown.arrival && <div className={`creature-visitor creature-slot-${shown.arrival.slot} creature-arrival`}>
        <CreatureIllustration creatureId={shown.arrival.creatureId} decorative />
      </div>}
    </div>
    <div className="growth-story-panel">
      {/* Outside the artwork: the tree itself carries no numbers. Values are
          the shown frame's; while a scene is still being prepared, none. */}
      <dl className="growth-story-counters" data-day={ready ? shown.day : undefined}>
        <div className="growth-story-counter"><dt>{t.growthStoryStageLabel}</dt><dd>{ready ? shown.stage : '…'}</dd></div>
        <div className="growth-story-counter"><dt>{t.growthStoryLeavesLabel}</dt><dd>{ready ? shown.visibleLeaves : '…'}</dd></div>
      </dl>
      {change && <p className="growth-story-change" data-change={change.kind}>
        <span className="growth-story-visually-hidden">{t.growthStoryChangeLabel}: </span>{change.text}
      </p>}
      <div className="growth-story-text">
        <p className="growth-story-caption" data-day={ready ? shown.day : undefined}>{text ? withStageName(text) : t.growthStoryPreparing}</p>
        {text?.detail && <p className="growth-story-detail">{text.detail}</p>}
        {waiting && <p className="growth-story-loading">{t.growthStoryLoading}</p>}
        <details className="growth-story-more">
          <summary>{t.growthStoryMore}</summary>
          <p className="growth-story-facts">{formatMessage(t.growthStoryFacts, { stage: shown.stage, leaves: shown.visibleLeaves, fruits: shown.fruitCount, friends: shown.friendsOwned })}</p>
          <ul className="growth-story-strip" aria-hidden="true">
            {REQUIREMENT_STRIP.map((id) => {
              const item = requirement(id)
              return item && <li key={id} className={item.actual >= item.required ? 'met' : undefined}>
                <span>{requirementLabel(t, id)}</span> <strong>{item.actual}/{item.required}</strong>
              </li>
            })}
          </ul>
        </details>
        <div className="growth-story-visually-hidden">
          <p id="growth-story-requirements">{t.growthStoryRequirements}</p>
          <ul aria-labelledby="growth-story-requirements">
            {shown.requirements.map((item) => <li key={item.id}>{formatMessage(t.growthStoryReqValue, { label: requirementLabel(t, item.id), actual: item.actual, required: item.required })}</li>)}
          </ul>
        </div>
      </div>
    </div>
    {/* Announced on beat changes only; never by a timer alone. */}
    <div className="growth-story-visually-hidden" role="status" aria-atomic="true">{announcement}</div>
    <nav className="growth-story-controls" aria-label={t.growthStoryControls}>
      <button type="button" aria-disabled={index === 0 ? 'true' : undefined} onClick={back}>{t.growthStoryBack}</button>
      {isLast
        ? <>
          <button ref={replayRef} type="button" className="growth-story-primary" onClick={replay}>{t.growthStoryReplay}</button>
          <button type="button" onClick={onClose}>{returnLabel}</button>
        </>
        : <>
          {canPlay && <button ref={playRef} type="button" className="growth-story-primary" data-initial-focus="" onClick={() => setPlaying(!playing)}>
            {playing ? t.growthStoryPause : t.growthStoryPlay}
          </button>}
          <button ref={nextRef} type="button" data-initial-focus={canPlay ? undefined : ''} onClick={next}>{t.growthStoryNext}</button>
        </>}
      <button type="button" onClick={onClose}>{t.growthStoryClose}</button>
    </nav>
  </div>
}
