// @vitest-environment jsdom
// M1.3-R1 renderer and overlay (plan §13: T5-T9, T11, T15c and the caption
// fidelity part of T10). Only setTimeout/clearTimeout are faked; Date and the
// story's pretend clock stay real. jsdom has neither showModal nor inert, so
// modality is asserted through attributes; real paint needs a browser.
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { TREE_STAGE_BLUEPRINTS } from '../domain/treeStageBlueprints'
import { formatMessage, LANG_ATTRIBUTE, MESSAGES, type Locale } from '../i18n/messages'
import GrowthStoryOverlay from './GrowthStoryOverlay'
import { beatDuration, buildScene, createStorySession, LAST_BEAT, SCENE_BEATS, SCENE_DURATIONS_MS, STORY_BEATS, type SceneFrame } from './growthTimeline'

// Walking all 16 beats renders large trees in jsdom, which takes seconds.
vi.setConfig({ testTimeout: 60_000 })

const t = MESSAGES.en
let onClose: Mock<() => void>

/** Reduced-motion media query double; `set` fires its change listeners. */
function stubMotion(reduced: boolean) {
  const listeners = new Set<() => void>()
  const list = {
    matches: reduced, media: '(prefers-reduced-motion: reduce)',
    addEventListener: vi.fn((_: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_: string, listener: () => void) => listeners.delete(listener)),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => list))
  return { list, listeners, set: (value: boolean) => { list.matches = value; act(() => { for (const listener of listeners) listener() }) } }
}

const open = (locale: Locale = 'en', context: 'app' | 'welcome' = 'app') => render(<GrowthStoryOverlay locale={locale} context={context} onClose={onClose} />)
const dialog = () => document.querySelector('dialog.growth-story-overlay') as HTMLDialogElement
const status = () => within(dialog()).getByRole('status').textContent
const button = (name: string) => within(dialog()).getByRole('button', { name })
const queryButton = (name: string) => within(dialog()).queryByRole('button', { name })
/** Runs the pending prefetch work (only while paused: no beat timer is pending). */
const settle = () => act(() => { vi.runOnlyPendingTimers() })
const settleAll = () => { for (let round = 0; round < 400 && vi.getTimerCount() > 0; round += 1) settle() }
const next = () => { fireEvent.click(button(t.growthStoryNext)); settleAll() }
const goTo = (index: number) => { for (let current = 0; current < index; current += 1) next() }
const svgIds = (root: ParentNode) => Array.from(root.querySelectorAll('svg [id]'), (element) => element.id)

/** Independently built frames for the same deterministic schedule. */
const reference: SceneFrame[] = (() => {
  const session = createStorySession(t.growthStoryReward)
  return SCENE_BEATS.flatMap((_, scene) => buildScene(session, scene))
})()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onClose = vi.fn<() => void>()
  stubMotion(false)
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('T5 controls', () => {
  it('opens paused on Scene 1 with Play focused, a modal dialog, a pretend label and Back unavailable', () => {
    open()
    expect(dialog().hasAttribute('open')).toBe(true)
    expect(dialog().getAttribute('aria-modal')).toBe('true')
    expect(within(dialog()).getByRole('heading', { name: t.growthStoryOpen })).toBeTruthy()
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    expect(within(dialog()).getByRole('note').textContent).toBe('Pretend story · day 1 · nothing is saved')
    expect(document.activeElement).toBe(button(t.growthStoryPlay))
    expect(button(t.growthStoryBack).getAttribute('aria-disabled')).toBe('true')
    // Paused: time passing does not change the beat.
    settleAll()
    act(() => { vi.advanceTimersByTime(120_000) })
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
  })

  it('native buttons in a labelled nav in the order Back, Play, Next, Close', () => {
    open()
    const nav = within(dialog()).getByRole('navigation', { name: t.growthStoryControls })
    expect(within(nav).getAllByRole('button').map((element) => element.textContent)).toEqual([t.growthStoryBack, t.growthStoryPlay, t.growthStoryNext, t.growthStoryClose])
    for (const element of within(nav).getAllByRole('button')) expect(element.getAttribute('type')).toBe('button')
  })

  it('Play/Pause toggles one button; autoplay takes about one minute and ends on Replay / Back to my tree with focus on Replay', () => {
    expect(SCENE_DURATIONS_MS.reduce((sum, value) => sum + value, 0)).toBe(60_000)
    open()
    settleAll()
    fireEvent.click(button(t.growthStoryPlay))
    expect(button(t.growthStoryPause)).toBeTruthy()
    let elapsed = 0
    for (let index = 0; index < LAST_BEAT; index += 1) {
      expect(status()).toMatch(new RegExp(`^Scene ${STORY_BEATS[index].scene + 1} of 7\\. `))
      act(() => { vi.advanceTimersByTime(beatDuration(index)) })
      elapsed += beatDuration(index)
      // Build the scene that playback now needs, if prefetch has not finished.
      for (let round = 0; round < 400 && /Preparing/.test(status()!); round += 1) act(() => { vi.advanceTimersByTime(0) })
    }
    // The last beat is the end screen (no timer): 60 s of scenes in total.
    expect(elapsed + beatDuration(LAST_BEAT)).toBe(60_000)
    expect(status()).toMatch(/^Scene 7 of 7\. Stage 5: Grand Memory Tree!$/)
    expect(queryButton(t.growthStoryPause)).toBeNull()
    expect(queryButton(t.growthStoryNext)).toBeNull()
    expect(document.activeElement).toBe(button(t.growthStoryReplay))
    expect(button(t.growthStoryReturnApp)).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('Back and Next move beat by beat and pause playback; Back at the start does nothing', () => {
    open()
    settleAll()
    fireEvent.click(button(t.growthStoryBack))
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    fireEvent.click(button(t.growthStoryPlay))
    next()
    expect(button(t.growthStoryPlay)).toBeTruthy()
    expect(status()).toBe(`Scene 2 of 7. ${t.growthStory2a}`)
    next()
    expect(status()).toBe(`Scene 2 of 7. ${t.growthStory2b}`)
    fireEvent.click(button(t.growthStoryBack))
    expect(status()).toBe(`Scene 2 of 7. ${t.growthStory2a}`)
  })

  it('Close, Escape and the final action call onClose; the welcome context ends with Back to start', () => {
    open('en', 'welcome')
    fireEvent.click(button(t.growthStoryClose))
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(3)
    goTo(LAST_BEAT)
    fireEvent.click(button(t.growthStoryReturnWelcome))
    expect(onClose).toHaveBeenCalledTimes(4)
  })

  it('Tab and Shift+Tab stay inside the dialog (fallback trap)', () => {
    open()
    const controls = within(dialog()).getAllByRole('button')
    controls.at(-1)!.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(controls[0])
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(controls.at(-1))
  })
})

describe('T6 reduced motion', () => {
  it('shows still frames with Back/Next only, no autoplay and no fade', () => {
    const motion = stubMotion(true)
    open()
    expect(queryButton(t.growthStoryPlay)).toBeNull()
    expect(document.activeElement).toBe(button(t.growthStoryNext))
    expect(dialog().querySelector('.growth-story')!.getAttribute('data-reduced-motion')).toBe('true')
    goTo(5) // into Scene 3, across the Stage 1 -> 2 change
    expect(status()).toBe(`Scene 3 of 7. ${formatMessage(t.growthStory3b, { stage: 2 })}`)
    expect(dialog().querySelectorAll('.growth-story-tree')).toHaveLength(1)
    expect(dialog().querySelector('.growth-story-transition')).toBeNull()
    act(() => { vi.advanceTimersByTime(120_000) })
    expect(status()).toBe(`Scene 3 of 7. ${formatMessage(t.growthStory3b, { stage: 2 })}`)
    expect(motion.list.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })

  it('a change to reduced motion while playing pauses and switches to manual', () => {
    const motion = stubMotion(false)
    open()
    settleAll()
    fireEvent.click(button(t.growthStoryPlay))
    motion.set(true)
    expect(queryButton(t.growthStoryPause)).toBeNull()
    expect(queryButton(t.growthStoryPlay)).toBeNull()
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
  })
})

describe('T7 visibility', () => {
  it('a hidden page pauses and never resumes on its own', () => {
    open()
    settleAll()
    fireEvent.click(button(t.growthStoryPlay))
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(button(t.growthStoryPlay)).toBeTruthy()
    state.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    expect(button(t.growthStoryPlay)).toBeTruthy()
  })
})

describe('T8 timers, listeners, portal and inert cleanup', () => {
  it.each(['pause', 'close mid-prefetch', 'unmount while playing'] as const)('%s leaves no pending timer; unmount removes listeners, portal and inert', (how) => {
    const other = document.body.appendChild(document.createElement('div'))
    const preInert = document.body.appendChild(document.createElement('div'))
    preInert.setAttribute('inert', '')
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    const view = open()
    expect(other.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    if (how === 'pause') {
      settleAll()
      fireEvent.click(button(t.growthStoryPlay))
      expect(vi.getTimerCount()).toBeGreaterThan(0)
      fireEvent.click(button(t.growthStoryPause))
      settleAll()
      expect(vi.getTimerCount()).toBe(0)
    }
    if (how === 'unmount while playing') { settleAll(); fireEvent.click(button(t.growthStoryPlay)) }
    // 'close mid-prefetch': the Scene 2 prefetch timeout is still pending here.
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(document.querySelector('.growth-story-portal')).toBeNull()
    expect(other.hasAttribute('inert')).toBe(false)
    expect(preInert.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('')
    for (const type of ['keydown', 'visibilitychange']) {
      const listener = added.mock.calls.find(([name]) => name === type)?.[1]
      expect(listener, type).toBeDefined()
      expect(removed.mock.calls.some(([name, fn]) => name === type && fn === listener), type).toBe(true)
    }
    const motion = (window.matchMedia as unknown as ReturnType<typeof vi.fn>).mock.results[0].value
    expect(motion.removeEventListener).toHaveBeenCalledWith('change', motion.addEventListener.mock.calls[0][1])
    other.remove(); preInert.remove()
  })

  it('unmount never moves focus (a recovery or account switch must not focus a stale element)', () => {
    const outside = document.body.appendChild(document.createElement('button'))
    const view = open()
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    view.unmount()
    expect(focus).not.toHaveBeenCalled()
    outside.remove()
  })

  it('uses showModal and close when the browser has them', () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    const close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.assign(HTMLDialogElement.prototype, { showModal, close })
    Object.defineProperty(HTMLDialogElement.prototype, 'open', { configurable: true, get(this: HTMLDialogElement) { return this.hasAttribute('open') } })
    try {
      const view = open()
      expect(showModal).toHaveBeenCalledTimes(1)
      view.unmount()
      expect(close).toHaveBeenCalledTimes(1)
    } finally {
      delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal
      delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).close
      delete (HTMLDialogElement.prototype as { open?: boolean }).open
    }
  })
})

describe('T9 announcements and localization', () => {
  it.each(['en', 'de', 'zh'] as const)('%s: one atomic status region, the story lang, localized controls and captions', (locale) => {
    const m = MESSAGES[locale]
    open(locale)
    expect(within(dialog()).getAllByRole('status')).toHaveLength(1)
    expect(within(dialog()).getByRole('status').getAttribute('aria-atomic')).toBe('true')
    expect(dialog().querySelector('.growth-story')!.getAttribute('lang')).toBe(LANG_ATTRIBUTE[locale])
    expect(status()).toBe(`${formatMessage(m.growthStorySceneOf, { scene: 1, total: 7 })}. ${m.growthStory1}`)
    fireEvent.click(within(dialog()).getByRole('button', { name: m.growthStoryNext })); settleAll()
    expect(status()).toBe(`${formatMessage(m.growthStorySceneOf, { scene: 2, total: 7 })}. ${m.growthStory2a}`)
    // The tree's own English label is hidden; the caption describes the scene.
    expect(dialog().querySelector('.growth-story-scene')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('the final stage name is the English blueprint name, marked lang="en"', () => {
    open('de')
    for (let index = 0; index < LAST_BEAT; index += 1) { fireEvent.click(within(dialog()).getByRole('button', { name: MESSAGES.de.growthStoryNext })); settleAll() }
    const name = dialog().querySelector('.growth-story-caption span[lang="en"]')!
    expect(name.textContent).toBe(TREE_STAGE_BLUEPRINTS[5].name)
    expect(status()).toBe(`Szene 7 von 7. Stufe 5: ${TREE_STAGE_BLUEPRINTS[5].name}!`)
  })
})

describe('T10 (UI) every number shown comes from a frame or a rule constant', () => {
  it('pretend day, facts, requirement chips and the accessible requirement list match independently built frames at every beat', () => {
    open()
    for (let index = 0; index <= LAST_BEAT; index += 1) {
      const frame = reference[index]
      expect(within(dialog()).getByRole('note').textContent).toBe(`Pretend story · day ${frame.day} · nothing is saved`)
      expect(dialog().querySelector('.growth-story-facts')!.textContent).toBe(formatMessage(t.growthStoryFacts, { stage: frame.stage, leaves: frame.visibleLeaves, fruits: frame.fruitCount, friends: frame.friendsOwned }))
      const chips = Array.from(dialog().querySelectorAll('.growth-story-strip strong'), (element) => element.textContent)
      expect(chips).toEqual(['elapsed-days', 'practice-days', 'learning-cycles', 'completed-pieces'].map((id) => { const item = frame.requirements.find((entry) => entry.id === id)!; return `${item.actual}/${item.required}` }))
      expect(within(dialog()).getByRole('list', { name: t.growthStoryRequirements }).querySelectorAll('li')).toHaveLength(6)
      if (index < LAST_BEAT) next()
    }
  })

  it('Scene 5 shows the engine loss and the rule constants; Scene 6 shows no loss across the holiday', () => {
    open()
    goTo(10)
    expect(status()).toBe('Scene 5 of 7. 3 days without practice, and they are not holidays…')
    next()
    const loss = reference[11].appliedLoss - reference[10].appliedLoss
    expect(loss).toBe(5)
    expect(status()).toBe(`Scene 5 of 7. The tree lost ${loss} leaves.`)
    expect(dialog().querySelector('.growth-story-detail')!.textContent).toBe('3 missed days → up to 5 leaves.')
    next()
    expect(status()).toBe(`Scene 6 of 7. ${t.growthStory6a}`)
    next()
    expect(status()).toBe(`Scene 6 of 7. ${t.growthStoryNoLoss} ${t.growthStory6b}`)
  })

  it('Scene 4 reveals the family reward title the engine stored, and the friend arrives in Scene 3', () => {
    open()
    goTo(4)
    expect(status()).toBe(`Scene 3 of 7. ${t.growthStory3a}`)
    expect(dialog().querySelector('.creature-visitor.creature-arrival img')!.getAttribute('alt')).toBe('')
    goTo(5) // continues from beat 4 (goTo counts from the start, so this is 5 more)
    expect(status()).toBe(`Scene 4 of 7. A surprise: ${t.growthStoryReward}!`)
  })
})

describe('T11 replay and T15c per-instance SVG IDs', () => {
  it('a stage change cross-fades two prefixed instances with disjoint IDs; afterwards one remains', () => {
    open()
    goTo(5) // Stage 1 -> 2
    const trees = dialog().querySelectorAll<HTMLElement>('.growth-story-tree')
    expect(trees).toHaveLength(2)
    const [leaving, entering] = trees
    const base = /^(growth-story-\d+-)/.exec(svgIds(leaving)[0])![1]
    for (const id of svgIds(leaving)) expect(id.startsWith(`${base}a-`), id).toBe(true)
    for (const id of svgIds(entering)) expect(id.startsWith(`${base}b-`), id).toBe(true)
    expect(dialog().querySelector('.growth-story-transition')).not.toBeNull()
    fireEvent.animationEnd(leaving)
    expect(dialog().querySelectorAll('.growth-story-tree')).toHaveLength(1)
    expect(dialog().querySelector('.growth-story-transition')).toBeNull()
    const ids = svgIds(document)
    expect(new Set(ids).size).toBe(ids.length)
    // Every url(#...) reference stays inside its own <svg>.
    for (const svg of Array.from(dialog().querySelectorAll('svg.music-tree'))) {
      const own = new Set(svgIds(svg.parentElement!))
      const references = [...svg.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1])
      expect(references.length).toBeGreaterThan(0)
      for (const reference of references) expect(own.has(reference), reference).toBe(true)
    }
  })

  it('Replay discards the run: a new session, Scene 1 paused with focus on Play, fresh frames and unique IDs', () => {
    const view = open()
    goTo(LAST_BEAT)
    const finalIds = svgIds(document)
    fireEvent.click(button(t.growthStoryReplay))
    expect(status()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    expect(document.activeElement).toBe(button(t.growthStoryPlay))
    expect(within(dialog()).getByRole('note').textContent).toBe('Pretend story · day 1 · nothing is saved')
    expect(dialog().querySelector('.growth-story-facts')!.textContent).toBe(formatMessage(t.growthStoryFacts, { stage: 1, leaves: 16, fruits: 0, friends: 0 }))
    const ids = svgIds(document)
    expect(new Set(ids).size).toBe(ids.length)
    expect(finalIds.length).toBeGreaterThan(0)
    view.unmount()
    // Reopen: a new mount number, so no ID of the closed story is reused.
    open()
    const reopened = svgIds(document)
    expect(reopened.some((id) => finalIds.includes(id))).toBe(false)
  })
})
