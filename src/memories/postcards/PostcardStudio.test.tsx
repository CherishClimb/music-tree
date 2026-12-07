// @vitest-environment jsdom
// Postcard Studio component behaviour (one screen, four tabs) inside a real RepositoryProvider
// with a synthetic saved tree. Layout, rasterization and drawing are doubles (jsdom has
// neither); the real browser path is covered by the task's browser evidence.
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { ReactNode } from 'react'
import { MESSAGES, type Locale } from '../../i18n/messages'
import { RepositoryProvider } from '../../data/RepositoryProvider'
import type { LocalRepository } from '../../data/localRepository'
import { SCENE_FIXTURES, syntheticRepository } from '../testing/snapshotFixtures'
import { SNAPSHOT_LAYOUT_WIDTH, type TemporaryUrls } from '../snapshotImage'
import type { TreeSnapshotContext } from '../treeSnapshot'
import { CARD_HEIGHT, CARD_WIDTH, clampMessagePosition, DECORATION_SIZE, DEFAULT_MESSAGE_POSITION, MAX_DECORATIONS, messageLayout, MOVE_STEP, MOVE_STEP_LARGE, type SceneId } from './postcardDesign'
import { PostcardEnvironmentContext, type PostcardEnvironment, type PostcardPicture } from './postcardEnvironment'
import type { SavePlatform } from './postcardExport'
import { SCENE_IMAGES } from './postcardScenes'
import { DOWNLOAD_GUARD_MS, PostcardEntry } from './PostcardStudio'

configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const ASSET = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='
const GUEST: TreeSnapshotContext = { kind: 'guest', status: 'ready' }
const ACCOUNT: TreeSnapshotContext = { kind: 'account', userId: 'a0a0a0a0-0000-4000-8000-00000000000a', status: 'ready' }
const COMPOSED_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 9])
/** The displayed card is 500 × 700 CSS px at (100, 50): half the card's units. */
const CARD_RECT = { left: 100, top: 50, width: 500, height: 700 }

type Held = { resolve: (blob: Blob) => void; reject: (error: unknown) => void }
let captureRaster: Mock
let drawCard: Mock<PostcardEnvironment['drawCard']>
let holdCapture: boolean
let holdCompose: boolean
let failCapture: number
let failCompose: number
let heldCaptures: Held[]
let heldCompositions: Held[]
let environment: PostcardEnvironment

/** One temporary URL per raster, as the real services make. */
const double = (bytes: Uint8Array<ArrayBuffer>, hold: () => boolean, fail: () => boolean, held: Held[]) => (urls: TemporaryUrls) => {
  urls.create(new Blob(['layer'], { type: 'image/svg+xml' }))
  if (fail()) return Promise.reject(new Error('synthetic raster failure'))
  const png = new Blob([bytes], { type: 'image/png' })
  if (!hold()) return Promise.resolve(png)
  return new Promise<Blob>((resolve, reject) => { held.push({ resolve: () => resolve(png), reject }) })
}

let serial = 0
beforeEach(() => {
  serial = 0
  holdCapture = false
  holdCompose = false
  failCapture = 0
  failCompose = 0
  heldCaptures = []
  heldCompositions = []
  const capture = double(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 7]), () => holdCapture, () => failCapture-- > 0, heldCaptures)
  const compose = double(COMPOSED_BYTES, () => holdCompose, () => failCompose-- > 0, heldCompositions)
  captureRaster = vi.fn((_markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => capture(urls))
  drawCard = vi.fn((_picture: PostcardPicture, _signal: AbortSignal | undefined, urls: TemporaryUrls) => compose(urls))
  environment = { captureImage: { loadAsset: async () => ASSET, rasterize: captureRaster }, drawCard }
  URL.createObjectURL = vi.fn(() => `blob:studio-${++serial}`)
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('postcard-card-svg')) return DOMRect.fromRect({ x: CARD_RECT.left, y: CARD_RECT.top, width: CARD_RECT.width, height: CARD_RECT.height })
    if (this.hasAttribute('data-snapshot-scene') || this.matches('svg.music-tree, [data-snapshot-layer="backdrop"]')) return DOMRect.fromRect({ x: 0, y: 0, width: SNAPSHOT_LAYOUT_WIDTH, height: SNAPSHOT_LAYOUT_WIDTH * 460 / 400 })
    return DOMRect.fromRect({ x: 10, y: 10, width: 80, height: 80 })
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.overflow = '' })

const created = () => vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value as string)
const revoked = () => vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url)
const urlsBalanced = () => expect(revoked().sort()).toEqual(created().sort())

function setup(context: TreeSnapshotContext = GUEST, fixture = 'stage-3-high', locale: Locale = 'en') {
  const { repository, storage } = syntheticRepository(SCENE_FIXTURES[fixture])
  const setItem = vi.spyOn(storage, 'setItem')
  const removeItem = vi.spyOn(storage, 'removeItem')
  const wrap = (children: ReactNode) => <PostcardEnvironmentContext.Provider value={environment}>
    <RepositoryProvider repository={repository}>{children}</RepositoryProvider>
  </PostcardEnvironmentContext.Provider>
  const view = render(wrap(<PostcardEntry context={context} locale={locale} />))
  const rerenderWith = (next: TreeSnapshotContext) => view.rerender(wrap(<PostcardEntry context={next} locale="en" />))
  return { ...view, repository: repository as LocalRepository, storage, writes: () => setItem.mock.calls.length + removeItem.mock.calls.length, rerenderWith }
}

const entry = () => screen.getByRole('button', { name: 'Create a postcard' })
const dialog = () => screen.getByRole('dialog', { name: 'Postcard Studio' })
const card = () => within(dialog()).getByRole('group', { name: /^Your postcard/ })
const svg = () => card() as unknown as SVGSVGElement
async function openStudio() {
  fireEvent.click(entry())
  return await within(dialog()).findByRole('group', { name: /^Your postcard/ })
}
const DECORATION_NAMES = ['Star', 'Music note', 'Two notes', 'Ribbon', 'Snowflake', 'Heart', 'Smiley face', 'Diamond', 'Flower']
const decorations = () => within(dialog()).queryAllByRole('button', { name: new RegExp(`^(${DECORATION_NAMES.join('|')}) \\d+$`) })
const position = (element: Element) => {
  const transform = element.querySelector('g[transform]')?.getAttribute('transform') ?? ''
  const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(transform) ?? []
  return { x: Number(x) + DECORATION_SIZE / 2, y: Number(y) + DECORATION_SIZE / 2 }
}
const button = (name: string) => within(dialog()).getByRole('button', { name })
const tab = (name: string) => within(dialog()).getByRole('tab', { name })
const openTab = (name: string) => { if (tab(name).getAttribute('aria-selected') !== 'true') fireEvent.click(tab(name)) }
const add = (name: string) => { openTab('Decor'); fireEvent.click(button(`Add ${name}`)) }
const choose = (tabName: 'Scene' | 'Frame', name: string) => { openTab(tabName); fireEvent.click(within(dialog()).getByRole('radio', { name })) }
const messageInput = () => { openTab('Text'); return within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement }
const write = (value: string) => fireEvent.change(messageInput(), { target: { value } })
/** The one action button, once the picture of the current card has been composed in the background. */
const action = () => dialog().querySelector<HTMLButtonElement>('.postcard-studio-header .postcard-primary')!
const ready = async () => { await waitFor(() => { expect(action().getAttribute('aria-busy')).toBeNull(); expect(action().getAttribute('aria-disabled')).toBeNull() }); return action() }
/** One capture draws the tree twice: without and with the snowman. */
const captures = () => captureRaster.mock.calls.length / 2
const picture = () => drawCard.mock.calls.at(-1)![0]
const pictureLayer = (name: string) => svg().querySelector(`image[data-postcard-layer="${name}"]`)?.getAttribute('href')

describe('entry', () => {
  it('appears only for a ready guest or account context', () => {
    const ineligible: TreeSnapshotContext[] = [
      { kind: 'welcome-sample' }, { kind: 'tutorial' },
      { kind: 'guest', status: 'loading' }, { kind: 'guest', status: 'paused' }, { kind: 'guest', status: 'safe-hold' },
      { kind: 'guest', status: 'failed-load' }, { kind: 'account', userId: ACCOUNT.kind === 'account' ? ACCOUNT.userId : '', status: 'ownership-blocked' },
      { kind: 'guest', status: 'ready', developerPreview: true }, { kind: 'account', userId: 'Mia', status: 'ready' },
    ]
    for (const context of ineligible) {
      const view = setup(context)
      expect(screen.queryByRole('button', { name: 'Create a postcard' })).toBeNull()
      view.unmount()
    }
    for (const context of [GUEST, ACCOUNT]) {
      const view = setup(context)
      expect(entry()).toBeTruthy()
      view.unmount()
    }
    expect(captureRaster).not.toHaveBeenCalled()
  })
})

describe('opening and the fixed source', () => {
  it('captures the actual tree once, shows it live on one screen and writes nothing', async () => {
    const { writes } = setup()
    const before = writes()
    await openStudio()
    expect(captures()).toBe(1)
    expect(dialog().getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(within(dialog()).getByRole('heading', { name: 'Postcard Studio' }))
    // The captured tree is described as captured: stage, leaves, fruits, reward fruits and friends.
    expect(card().getAttribute('aria-label')).toMatch(/^Your postcard: Winter\. Music Tree stage 3, 50 leaves, 2 completed-piece fruits, 1 reward fruit, 2 visiting music friends/)
    expect(pictureLayer('background')).toBe(SCENE_IMAGES.winter.full)
    expect(created()).toContain(pictureLayer('subject'))
    // No separate preview step and exactly one action; no lasting notice.
    await ready()
    expect(within(dialog()).getAllByRole('button').map((item) => item.getAttribute('aria-label') ?? item.textContent)).toEqual(['Close', 'Start over', 'Download PNG'])
    expect(dialog().querySelector('.postcard-notice')).toBeNull()
    expect(writes()).toBe(before)
  })

  it('shows a capturing status until the picture is ready', async () => {
    holdCapture = true
    setup()
    fireEvent.click(entry())
    expect((await within(dialog()).findByText('Taking a picture of your Music Tree…')).getAttribute('role')).toBe('status')
    expect(action()).toBeNull()
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    holdCapture = false
    await act(async () => { heldCaptures[0].resolve(new Blob()) })
    await within(dialog()).findByRole('group', { name: /^Your postcard/ })
  })

  it('keeps the card on the captured scene while live progress changes, through editing and every composition', async () => {
    const { repository } = setup()
    await openStudio()
    const subject = pictureLayer('subject')
    const reads = vi.spyOn(repository, 'getTreeState')
    const leafReads = vi.spyOn(repository, 'getLeafState')
    // Live practice after opening (synthetic): the open card must not follow it.
    repository.savePracticeRecord({ date: '2026-11-29', minutes: 30, quality: 'focused', achievements: ['assigned_section'], improvement: 'small', parentNote: '' } as never)
    await ready()
    add('Star')
    await ready()
    expect(card().getAttribute('aria-label')).toContain('50 leaves')
    expect(pictureLayer('subject')).toBe(subject)
    expect(captures()).toBe(1)
    expect(reads).not.toHaveBeenCalled()
    expect(leafReads).not.toHaveBeenCalled()
    // Every composition used exactly the frozen capture that the live card shows.
    expect(drawCard.mock.calls.length).toBeGreaterThan(1)
    for (const [drawn] of drawCard.mock.calls) expect(drawn.subject).toBe(blobFor(subject!))
  })

  it('reports a failed capture and captures again only on a deliberate retry', async () => {
    failCapture = 1
    setup()
    fireEvent.click(entry())
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('The picture of your Music Tree could not be taken.')
    expect(captureRaster).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Try again'))
    await within(dialog()).findByRole('group', { name: /^Your postcard/ })
    expect(captureRaster).toHaveBeenCalledTimes(3)
  })
})

describe('tabs', () => {
  it('shows only the chosen category, operable with the arrow keys', async () => {
    setup()
    await openStudio()
    expect(within(dialog()).getAllByRole('tab').map((item) => item.textContent)).toEqual(['Scene', 'Frame', 'Decor', 'Text'])
    const panel = () => within(dialog()).getByRole('tabpanel')
    const expectTab = (name: string) => {
      expect(within(dialog()).getAllByRole('tab').filter((item) => item.getAttribute('aria-selected') === 'true')).toEqual([tab(name)])
      expect(within(dialog()).getAllByRole('tab').filter((item) => item.tabIndex === 0)).toEqual([tab(name)])
      expect(panel().getAttribute('aria-labelledby')).toBe(tab(name).id)
    }
    expectTab('Scene')
    expect(within(panel()).getAllByRole('radio')).toHaveLength(12)
    expect(within(panel()).queryByRole('textbox')).toBeNull()
    act(() => tab('Scene').focus())
    fireEvent.keyDown(tab('Scene'), { key: 'ArrowRight' })
    expectTab('Frame')
    expect(document.activeElement).toBe(tab('Frame'))
    expect(within(panel()).getAllByRole('radio')).toHaveLength(4)
    fireEvent.keyDown(tab('Frame'), { key: 'End' })
    expectTab('Text')
    expect(within(panel()).queryByRole('radio')).toBeNull()
    expect(within(panel()).getByRole('textbox')).toBeTruthy()
    fireEvent.keyDown(tab('Text'), { key: 'ArrowRight' })
    expectTab('Scene')
    fireEvent.keyDown(tab('Scene'), { key: 'ArrowLeft' })
    expectTab('Text')
    // The live card stays on screen throughout.
    expect(card()).toBeTruthy()
  })

  it('picking something on the card opens its tab; leaving the tab ends the selection', async () => {
    setup()
    await openStudio()
    write('Hi')
    add('Star')
    openTab('Scene')
    expect(decorations()[0].getAttribute('aria-pressed')).toBe('false')
    const place = position(decorations()[0])
    fireEvent.pointerDown(svg(), { pointerId: 1, clientX: 300, clientY: 300 })
    expect(position(decorations()[0])).toEqual(place)
    act(() => decorations()[0].focus())
    expect(tab('Decor').getAttribute('aria-selected')).toBe('true')
    act(() => within(dialog()).getByRole('button', { name: /^Message on the card/ }).focus())
    expect(tab('Text').getAttribute('aria-selected')).toBe('true')
  })
})

describe('on-screen keyboard', () => {
  afterEach(() => { delete (window as { visualViewport?: unknown }).visualViewport })

  it('fits the studio to the visible area and keeps only the card and the field while typing', async () => {
    const viewport = Object.assign(new EventTarget(), { width: 375, height: 667, offsetTop: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
    const change = (values: Partial<typeof viewport>) => act(() => { Object.assign(viewport, values); viewport.dispatchEvent(new Event('resize')) })
    setup()
    await openStudio()
    const size = () => [dialog().style.getPropertyValue('--studio-height'), dialog().style.getPropertyValue('--studio-top'), dialog().dataset.keyboard]
    expect(size()).toEqual(['667px', '0px', undefined])
    const input = messageInput()
    act(() => input.focus())
    change({ height: 320, offsetTop: 44 })
    expect(size()).toEqual(['320px', '44px', 'open'])
    fireEvent.change(input, { target: { value: 'Hello' } })
    expect(svg().querySelector('[data-postcard-layer="message"] text')?.textContent).toBe('Hello')
    // Return finishes typing; the keyboard closes.
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(document.activeElement).not.toBe(input)
    change({ height: 667, offsetTop: 0 })
    expect(size()).toEqual(['667px', '0px', undefined])
    // A pinch-zoomed page is not a keyboard.
    change({ height: 333, offsetTop: 90, scale: 2 })
    expect(size()).toEqual([`${window.innerHeight}px`, '0px', undefined])
  })
})

describe('editing', () => {
  it('offers the natural and the magical collection as small pictures, natural first and Winter chosen', async () => {
    for (const [locale, scene, natural, magical] of [['en', 'Scene', 'Natural', 'Magical'], ['de', 'Motiv', 'Natur', 'Zauberhaft'], ['zh', '场景', '自然', '梦幻']] as const) {
      const t = MESSAGES[locale]
      setup(GUEST, 'stage-3-high', locale)
      fireEvent.click(screen.getByRole('button', { name: t.postcardCreate }))
      await screen.findByRole('tabpanel')
      const scenes = screen.getByRole('radiogroup', { name: scene })
      const groups = within(scenes).getAllByRole('group')
      expect(groups).toEqual([within(scenes).getByRole('group', { name: natural }), within(scenes).getByRole('group', { name: magical })])
      expect(groups.map((group) => within(group).getAllByRole('radio').map((radio) => radio.closest('label')!.textContent))).toEqual([
        [t.postcardSceneSpring, t.postcardSceneSummer, t.postcardSceneAutumn, t.postcardSceneWinter],
        [t.postcardSceneNight, t.postcardSceneChristmas, t.postcardSceneIce, t.postcardSceneGarden, t.postcardSceneLavender, t.postcardSceneEnchanted, t.postcardSceneSunset, t.postcardSceneCelestial],
      ])
      // One choice across both collections, and the card stays beside it.
      const radios = within(scenes).getAllByRole('radio') as HTMLInputElement[]
      expect(new Set(radios.map((radio) => radio.name)).size).toBe(1)
      expect(radios.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(['winter'])
      expect(Array.from(scenes.querySelectorAll('img'), (image) => image.getAttribute('src'))).toEqual(radios.map((radio) => SCENE_IMAGES[radio.value as SceneId].thumb))
      fireEvent.click(radios[6])
      expect(radios.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(['ice'])
      expect(document.querySelector('.postcard-card-svg')!.getAttribute('data-scene')).toBe('ice')
      cleanup()
    }
  })

  it('scrolls the chosen scene into view when the swipe row hides it', async () => {
    setup()
    await openStudio()
    // A 300 px wide row with 60 px wide thumbnails; jsdom has no layout of its own.
    const row = () => dialog().querySelector<HTMLElement>('.postcard-collections')!
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const index = Array.from(row()?.querySelectorAll('label') ?? []).indexOf(this as HTMLLabelElement)
      return index < 0 ? new DOMRect(0, 0, 300, 90) : new DOMRect(index * 70 - row().scrollLeft, 0, 60, 90)
    })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300)
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) { return this === row() ? 830 : 300 })
    choose('Scene', 'Summer')
    expect(row().scrollLeft).toBe(0)
    choose('Scene', 'Flower garden')
    expect(row().scrollLeft).toBe(7 * 70 + 60 - 300 + 24)
    // Also after another tab was open, when the row is built anew.
    fireEvent.click(tab('Frame'))
    fireEvent.click(tab('Scene'))
    expect(row().scrollLeft).toBe(7 * 70 + 60 - 300 + 24)
  })

  it('shows each scene with its own background, and the snowman only where there is snow', async () => {
    setup()
    await openStudio()
    expect((within(dialog()).getByRole('radio', { name: 'Winter' }) as HTMLInputElement).checked).toBe(true)
    const winterTree = pictureLayer('subject')
    for (const [name, scene] of [['Spring', 'spring'], ['Summer', 'summer'], ['Autumn', 'autumn'], ['Starry night', 'night'], ['Christmas glow', 'christmas'], ['Ice palace', 'ice'], ['Flower garden', 'garden'],
      ['Lavender mist', 'lavender'], ['Enchanted winter', 'enchanted'], ['Pastel sunset', 'sunset'], ['Celestial dreams', 'celestial'], ['Winter', 'winter']] as const) {
      choose('Scene', name)
      expect(svg().getAttribute('data-scene')).toBe(scene)
      expect(card().getAttribute('aria-label')).toContain(`Your postcard: ${name}. Music Tree stage 3`)
      expect(pictureLayer('background')).toBe(SCENE_IMAGES[scene].full)
      expect(pictureLayer('subject') === winterTree).toBe(!['spring', 'summer', 'autumn', 'garden'].includes(scene))
      await ready()
      expect(picture().background).toBe(SCENE_IMAGES[scene].full)
      expect(picture().subject).toBe(blobFor(pictureLayer('subject')!))
    }
    expect(captures()).toBe(1)
  })

  it('offers four frames, the last one being none', async () => {
    setup()
    await openStudio()
    expect(svg().querySelector('[data-postcard-layer="frame"]')?.getAttribute('data-frame')).toBe('leaves')
    for (const [name, frame] of [['Fine line', 'line'], ['Blossoms', 'blossoms'], ['Leaves', 'leaves'], ['None', undefined]] as const) {
      choose('Frame', name)
      expect(svg().querySelector('[data-postcard-layer="frame"]')?.getAttribute('data-frame')).toBe(frame)
    }
  })

  it('adds stars, notes and ribbons up to the limit, then adds no more', async () => {
    setup()
    await openStudio()
    expect(decorations()).toHaveLength(0)
    add('Star')
    expect(decorations().map((item) => item.getAttribute('aria-label'))).toEqual(['Star 1'])
    expect(decorations()[0].getAttribute('aria-pressed')).toBe('true')
    expect(dialog().querySelector('.postcard-live')?.textContent).toBe('Star added.')
    for (const name of ['Music note', 'Two notes', 'Ribbon', 'Star', 'Star', 'Ribbon', 'Music note']) add(name)
    expect(decorations()).toHaveLength(MAX_DECORATIONS)
    for (const name of ['Star', 'Music note', 'Two notes', 'Ribbon']) expect(button(`Add ${name}`).getAttribute('aria-disabled')).toBe('true')
    add('Star')
    expect(decorations()).toHaveLength(MAX_DECORATIONS)
    // Every sticker is drawn inside the card.
    for (const item of decorations()) {
      const { x, y } = position(item)
      expect(x - DECORATION_SIZE / 2).toBeGreaterThanOrEqual(0)
      expect(y + DECORATION_SIZE / 2).toBeLessThanOrEqual(CARD_HEIGHT)
      expect(x + DECORATION_SIZE / 2).toBeLessThanOrEqual(CARD_WIDTH)
    }
  })

  it('moves a decoration with the keyboard and removes it with Delete, keeping focus in the studio', async () => {
    setup()
    await openStudio()
    add('Star')
    add('Ribbon')
    const star = decorations()[0]
    act(() => star.focus())
    const start = position(star)
    fireEvent.keyDown(star, { key: 'ArrowRight' })
    fireEvent.keyDown(decorations()[0], { key: 'ArrowDown', shiftKey: true })
    expect(position(decorations()[0])).toEqual({ x: start.x + 20, y: start.y + 60 })
    fireEvent.keyDown(decorations()[0], { key: 'Delete' })
    expect(decorations().map((item) => item.getAttribute('aria-label'))).toEqual(['Ribbon 1'])
    expect(document.activeElement).toBe(decorations()[0])
    expect(dialog().querySelector('.postcard-live')?.textContent).toBe('Star removed.')
    fireEvent.keyDown(decorations()[0], { key: 'Backspace' })
    expect(decorations()).toHaveLength(0)
    expect(document.activeElement).toBe(within(dialog()).getByRole('button', { name: 'Add Star' }))
  })

  it('moves a decoration by dragging and by tapping a spot, and removes the selected one with a button', async () => {
    setup()
    await openStudio()
    add('Two notes')
    const notes = decorations()[0]
    fireEvent.pointerDown(notes, { pointerId: 3, clientX: 150, clientY: 110 })
    fireEvent.pointerMove(svg(), { pointerId: 3, clientX: 350, clientY: 400 })
    fireEvent.pointerUp(svg(), { pointerId: 3, clientX: 350, clientY: 400 })
    // (350 − 100) / 500 × 1000 = 500; (400 − 50) / 700 × 1400 = 700.
    expect(position(decorations()[0])).toEqual({ x: 500, y: 700 })
    // A move by another pointer after release changes nothing.
    fireEvent.pointerMove(svg(), { pointerId: 3, clientX: 120, clientY: 60 })
    expect(position(decorations()[0])).toEqual({ x: 500, y: 700 })
    // Tap to place (no dragging needed): the selected decoration jumps to the tapped spot.
    fireEvent.pointerDown(svg(), { pointerId: 4, clientX: 200, clientY: 600 })
    fireEvent.pointerUp(svg(), { pointerId: 4, clientX: 200, clientY: 600 })
    expect(position(decorations()[0])).toEqual({ x: 200, y: 1100 })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Remove Two notes 1' }))
    expect(decorations()).toHaveLength(0)
  })

  it('keeps the message to 80 characters of plain text', async () => {
    setup()
    await openStudio()
    const input = messageInput()
    fireEvent.change(input, { target: { value: '<img src=x onerror=alert(1)> Hello <b>Grandma</b>' } })
    const lines = Array.from(svg().querySelectorAll('[data-postcard-layer="message"] text'), (text) => text.textContent).join(' ')
    expect(lines).toBe('<img src=x onerror=alert(1)> Hello <b>Grandma</b>')
    expect(dialog().querySelectorAll('[src=x], b, script')).toHaveLength(0)
    fireEvent.change(input, { target: { value: 'Music '.repeat(30) } })
    expect(Array.from(input.value)).toHaveLength(80)
    expect(svg().querySelectorAll('[data-postcard-layer="message"] text').length).toBeLessThanOrEqual(3)
  })

  it('starts over only after a confirmation', async () => {
    setup()
    await openStudio()
    const startOver = within(dialog()).getByRole('button', { name: 'Start over' }) as HTMLButtonElement
    expect(startOver.disabled).toBe(true)
    add('Star')
    choose('Scene', 'Autumn')
    choose('Frame', 'None')
    write('Hi')
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(startOver)
    expect(window.confirm).toHaveBeenLastCalledWith('Start over? Your changes to the card will be cleared.')
    expect(decorations()).toHaveLength(1)
    fireEvent.click(startOver)
    expect(decorations()).toHaveLength(0)
    expect(svg().getAttribute('data-scene')).toBe('winter')
    expect(svg().querySelector('[data-frame="leaves"]')).not.toBeNull()
    expect(messageInput().value).toBe('')
    expect(startOver.disabled).toBe(true)
    expect(captures()).toBe(1)
  })
})

describe('creative editing polish', () => {
  const messageOnCard = () => within(dialog()).getByRole('button', { name: /^Message on the card: / })
  const messagePlace = () => {
    const layer = svg().querySelector('[data-postcard-layer="message"]')
    return { x: Number(layer?.getAttribute('data-message-x')), y: Number(layer?.getAttribute('data-message-y')) }
  }
  /** Card units → the test's client coordinates (the card is drawn at half size). */
  const client = (x: number, y: number) => ({ clientX: CARD_RECT.left + x / 2, clientY: CARD_RECT.top + y / 2 })
  const expectInside = (message: string) => {
    const layout = messageLayout({ message, messagePosition: messagePlace() })
    expect(layout).toMatchObject(messagePlace())
    expect(layout.box.x).toBeGreaterThanOrEqual(0)
    expect(layout.box.y).toBeGreaterThanOrEqual(0)
    expect(layout.box.x + layout.box.width).toBeLessThanOrEqual(CARD_WIDTH)
    expect(layout.box.y + layout.box.height).toBeLessThanOrEqual(CARD_HEIGHT)
  }

  it('shows a decoration palette of nine icons with localized names, tooltips and no visible words', async () => {
    setup()
    await openStudio()
    openTab('Decor')
    const palette = Array.from(dialog().querySelectorAll<HTMLButtonElement>('.postcard-palette button[data-kind]'))
    expect(palette.map((item) => item.getAttribute('aria-label'))).toEqual(DECORATION_NAMES.map((name) => `Add ${name}`))
    for (const item of palette) {
      expect(item.title).toBe(item.getAttribute('aria-label'))
      expect(item.textContent?.trim()).toBe('')
      expect(item.querySelector('svg.postcard-decoration-icon[aria-hidden="true"]')).not.toBeNull()
      expect(item.querySelector('text')).toBeNull()
    }
    expect((button('Remove the selected decoration') as HTMLButtonElement).disabled).toBe(true)
    // Every new kind is placed, selected and removed like the original four.
    for (const name of ['Snowflake', 'Heart', 'Smiley face', 'Diamond', 'Flower']) {
      add(name)
      expect(decorations().at(-1)?.getAttribute('aria-label')).toBe(`${name} ${decorations().length}`)
      expect(decorations().at(-1)?.getAttribute('aria-pressed')).toBe('true')
    }
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Remove Flower 5' }))
    expect(decorations()).toHaveLength(4)
  })

  it('marks the selected decoration with a soft glow and a solid focus ring, never a dotted circle', async () => {
    setup()
    await openStudio()
    add('Heart')
    add('Diamond')
    const [heart, diamond] = decorations()
    expect(diamond.getAttribute('data-selected')).toBe('true')
    expect(diamond.querySelector('.postcard-selection-glow')).not.toBeNull()
    expect(heart.querySelector('.postcard-selection-glow')).toBeNull()
    expect(svg().querySelectorAll('[stroke-dasharray]')).toHaveLength(0)
    // The keyboard ring exists for every decoration and is shown only by :focus-visible.
    for (const item of decorations()) {
      const rings = item.querySelectorAll('.postcard-focus-ring circle')
      expect(rings).toHaveLength(2)
      for (const ring of rings) expect(ring.getAttribute('stroke-dasharray')).toBeNull()
    }
    // The ring is shown only after keyboard input; a pointer switches to the glow alone.
    expect(dialog().getAttribute('data-input')).toBe('keyboard')
    fireEvent.pointerDown(diamond, { pointerId: 11, clientX: 150, clientY: 110 })
    fireEvent.pointerUp(svg(), { pointerId: 11, clientX: 150, clientY: 110 })
    expect(dialog().getAttribute('data-input')).toBe('pointer')
    fireEvent.keyDown(heart, { key: 'Tab' })
    expect(dialog().getAttribute('data-input')).toBe('keyboard')
    act(() => heart.focus())
    expect(decorations()[0].getAttribute('data-selected')).toBe('true')
    expect(decorations()[0].querySelector('.postcard-selection-glow')).not.toBeNull()
    expect(decorations()[1].querySelector('.postcard-selection-glow')).toBeNull()
  })

  it('moves the message by dragging, tapping a spot and the arrow keys', async () => {
    setup()
    await openStudio()
    expect(within(dialog()).queryByRole('button', { name: /^Message on the card/ })).toBeNull()
    fireEvent.change(messageInput(), { target: { value: 'Hi' } })
    expect(messagePlace()).toEqual(DEFAULT_MESSAGE_POSITION)
    expect(messageOnCard().getAttribute('aria-label')).toBe('Message on the card: Hi')
    // Drag: grabbed 13 units below its centre, it keeps that offset instead of jumping.
    fireEvent.pointerDown(messageOnCard(), { pointerId: 5, ...client(DEFAULT_MESSAGE_POSITION.x, DEFAULT_MESSAGE_POSITION.y + 13) })
    expect(messageOnCard().getAttribute('aria-pressed')).toBe('true')
    expect(messageOnCard().querySelector('.postcard-selection-glow')).not.toBeNull()
    fireEvent.pointerMove(svg(), { pointerId: 5, ...client(400, 713) })
    fireEvent.pointerUp(svg(), { pointerId: 5, ...client(400, 713) })
    expect(messagePlace()).toEqual({ x: 400, y: 700 })
    // Tap to place, clamped so the whole message stays on the card.
    fireEvent.pointerDown(svg(), { pointerId: 6, ...client(100, 20) })
    fireEvent.pointerUp(svg(), { pointerId: 6, ...client(100, 20) })
    expect(messagePlace()).toEqual(clampMessagePosition('Hi', { x: 100, y: 20 }))
    expect(messagePlace().y).toBeGreaterThan(20)
    // Keyboard.
    act(() => messageOnCard().focus())
    const start = messagePlace()
    fireEvent.keyDown(messageOnCard(), { key: 'ArrowRight' })
    fireEvent.keyDown(messageOnCard(), { key: 'ArrowDown', shiftKey: true })
    expect(messagePlace()).toEqual({ x: start.x + MOVE_STEP, y: start.y + MOVE_STEP_LARGE })
    // A selected decoration still gets the tap, not the message.
    add('Flower')
    const before = messagePlace()
    fireEvent.pointerDown(svg(), { pointerId: 7, ...client(600, 900) })
    expect(messagePlace()).toEqual(before)
    expect(decorations()[0].getAttribute('data-selected')).toBe('true')
  })

  it('keeps the whole message inside the card after text edits, longer lines and CJK text', async () => {
    setup()
    await openStudio()
    fireEvent.change(messageInput(), { target: { value: 'Hi' } })
    fireEvent.pointerDown(messageOnCard(), { pointerId: 8, ...client(500, 1163) })
    fireEvent.pointerMove(svg(), { pointerId: 8, ...client(1000, 1400) })
    fireEvent.pointerUp(svg(), { pointerId: 8, ...client(1000, 1400) })
    expectInside('Hi')
    for (const value of ['Hello from my Music Tree', 'W'.repeat(80), '音乐树'.repeat(30), 'Liebe Oma, mein Musikbaum hat heute ein neues Blatt bekommen!']) {
      fireEvent.change(messageInput(), { target: { value } })
      expectInside(value)
      expect(svg().querySelectorAll('[data-postcard-layer="message"] text').length).toBeLessThanOrEqual(3)
    }
  })

  it('clearing the message or starting over brings it back to the message area', async () => {
    setup()
    await openStudio()
    fireEvent.change(messageInput(), { target: { value: 'Hello' } })
    act(() => messageOnCard().focus())
    fireEvent.keyDown(messageOnCard(), { key: 'ArrowUp', shiftKey: true })
    expect(messagePlace()).not.toEqual(DEFAULT_MESSAGE_POSITION)
    fireEvent.change(messageInput(), { target: { value: '' } })
    expect(within(dialog()).queryByRole('button', { name: /^Message on the card/ })).toBeNull()
    fireEvent.change(messageInput(), { target: { value: 'Again' } })
    expect(messagePlace()).toEqual(DEFAULT_MESSAGE_POSITION)
    expect(messageOnCard().getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(messageOnCard(), { key: 'ArrowLeft' })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Start over' }))
    expect(messageInput().value).toBe('')
    fireEvent.change(messageInput(), { target: { value: 'Fresh' } })
    expect(messagePlace()).toEqual(DEFAULT_MESSAGE_POSITION)
  })

  it('exports the exact scene, frame, decorations and message place, without editor-only marks', async () => {
    setup()
    await openStudio()
    choose('Scene', 'Starry night')
    choose('Frame', 'Blossoms')
    add('Snowflake')
    add('Smiley face')
    write('Warm wishes')
    fireEvent.pointerDown(messageOnCard(), { pointerId: 9, ...client(500, 1163) })
    fireEvent.pointerMove(svg(), { pointerId: 9, ...client(420, 640) })
    fireEvent.pointerUp(svg(), { pointerId: 9, ...client(420, 640) })
    act(() => messageOnCard().focus())
    await ready()
    const composed = new DOMParser().parseFromString(picture().overlay, 'image/svg+xml').documentElement
    expect(composed.getAttribute('data-scene')).toBe('night')
    expect(composed.querySelector('[data-postcard-layer="frame"]')?.getAttribute('data-frame')).toBe('blossoms')
    const layer = composed.querySelector('[data-postcard-layer="message"]')
    expect({ x: Number(layer?.getAttribute('data-message-x')), y: Number(layer?.getAttribute('data-message-y')) }).toEqual(messagePlace())
    expect(Array.from(composed.querySelectorAll('[data-postcard-layer="decorations"] > [data-decoration-kind] > g[transform]'), (item) => item.getAttribute('transform')))
      .toEqual(decorations().map((item) => item.querySelector('g[transform]')?.getAttribute('transform')))
    expect(composed.querySelectorAll('[data-editor-only], .postcard-focus-ring, .postcard-selection-glow, [role], [tabindex], [aria-pressed]')).toHaveLength(0)
  })
})

describe('background composition', () => {
  it('keeps the action waiting until the current card is composed, once per pause in editing', async () => {
    holdCompose = true
    setup()
    await openStudio()
    add('Ribbon')
    write('Warm')
    write('Warm wishes')
    expect(action().getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(picture().overlay).toContain('Warm wishes'))
    // A tap before the picture exists does nothing.
    const links = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(action())
    expect(links).not.toHaveBeenCalled()
    const compositions = drawCard.mock.calls.length
    await act(async () => { heldCompositions.at(-1)!.resolve(new Blob()) })
    await ready()
    expect(drawCard).toHaveBeenCalledTimes(compositions)
  })

  it('discards a composition that a later change made outdated', async () => {
    holdCompose = true
    setup()
    await openStudio()
    await waitFor(() => expect(heldCompositions).toHaveLength(1))
    choose('Scene', 'Spring')
    const count = created().length
    await act(async () => { heldCompositions[0].resolve(new Blob()) })
    expect(created()).toHaveLength(count)
    expect(action().getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(heldCompositions).toHaveLength(2))
    await act(async () => { heldCompositions[1].resolve(new Blob()) })
    await ready()
    expect(picture().background).toBe(SCENE_IMAGES.spring.full)
  })

  it('reports a failed composition, keeps the design and composes again with the same button', async () => {
    setup()
    await openStudio()
    await ready()
    failCompose = 1
    add('Star')
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('The picture could not be made. Tap the button to try again.')
    const compositions = drawCard.mock.calls.length
    fireEvent.click(await ready())
    expect(within(dialog()).queryByRole('alert')).toBeNull()
    await ready()
    expect(drawCard).toHaveBeenCalledTimes(compositions + 1)
    expect(within(dialog()).queryByRole('alert')).toBeNull()
    expect(decorations()).toHaveLength(1)
  })
})

// ---- Sharing and saving the card ----

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
type HeldShare = { data: ShareData; resolve: () => void; reject: (error: unknown) => void }
let heldShares: HeldShare[]
const iphonePlatform = (): SavePlatform => ({
  userAgent: IPHONE_UA, platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true,
  canShare: vi.fn(() => true),
  share: vi.fn((data: ShareData) => new Promise<void>((resolve, reject) => { heldShares.push({ data, resolve, reject }) })),
})
const androidPlatform = (): SavePlatform => ({
  userAgent: ANDROID_UA, platform: 'Linux armv8l', maxTouchPoints: 5, coarsePointer: true,
  canShare: vi.fn(() => true), share: vi.fn(async () => undefined),
})
type Click = { href: string; download: string; connected: boolean }
let clicks: Click[]
let failClick: number
const notice = () => dialog().querySelector('.postcard-notice')
/** Blob passed to URL.createObjectURL for a given URL. */
const blobFor = (url: string) => vi.mocked(URL.createObjectURL).mock.calls[created().indexOf(url)][0] as Blob
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())
async function toReadyCard() {
  await openStudio()
  add('Star')
  write('For Grandma')
  return await ready()
}

describe('Share & Save or Download', () => {
  const desktopPlatform = (): SavePlatform => ({ ...iphonePlatform(), userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0', platform: 'Win32', maxTouchPoints: 0, coarsePointer: false })
  beforeEach(() => {
    heldShares = []
    clicks = []
    failClick = 0
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.getAttribute('href') ?? '', download: this.download, connected: this.isConnected })
      if (failClick-- > 0) throw new Error('synthetic download block')
    })
  })

  it('desktop: one Download PNG button hands over exactly the composed PNG with a neutral name, and writes nothing', async () => {
    const platform = desktopPlatform()
    environment.savePlatform = () => platform
    const { writes } = setup(ACCOUNT)
    const before = writes()
    const download = await toReadyCard()
    expect(download.textContent).toBe('Download PNG')
    expect(within(dialog()).queryByRole('button', { name: /share|photos/i })).toBeNull()
    act(() => download.focus())
    const urlsBefore = created().length
    const compositions = drawCard.mock.calls.length
    fireEvent.click(download)
    expect(clicks).toHaveLength(1)
    const [click] = clicks
    expect(click.connected).toBe(true)
    expect(click.download).toMatch(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/)
    expect(notice()?.textContent).toBe('Download started.')
    const blob = blobFor(click.href)
    expect(blob).toBe(await drawCard.mock.results.at(-1)!.value)
    expect(blob.type).toBe('image/png')
    expect(await bytesOf(blob)).toEqual(COMPOSED_BYTES)
    expect(dialog().querySelectorAll('a, [download]')).toHaveLength(0)
    expect(document.activeElement).toBe(download)
    // No recapture, recomposition, new URL, share menu or write; no identifier in the name.
    expect(captures()).toBe(1)
    expect(drawCard).toHaveBeenCalledTimes(compositions)
    expect(created()).toHaveLength(urlsBefore)
    expect(platform.share).not.toHaveBeenCalled()
    expect(click.download).not.toContain(ACCOUNT.kind === 'account' ? ACCOUNT.userId : '')
    expect(writes()).toBe(before)
    // The notice leaves by itself.
    await waitFor(() => expect(notice()).toBeNull())
  })

  it('ignores an accidental second click during the guard, then allows another download', async () => {
    setup()
    await toReadyCard()
    fireEvent.click(action())
    fireEvent.click(action())
    expect(clicks).toHaveLength(1)
    expect(action().getAttribute('aria-disabled')).toBe('true')
    await waitFor(() => expect(action().getAttribute('aria-disabled')).toBeNull(), { timeout: DOWNLOAD_GUARD_MS + 3000 })
    fireEvent.click(action())
    expect(clicks).toHaveLength(2)
  })

  it('a blocked download keeps the card and design for another try', async () => {
    failClick = 1
    setup()
    await toReadyCard()
    fireEvent.click(action())
    expect(within(dialog()).getByRole('alert').textContent).toBe('The download did not work. Please try again.')
    expect(dialog().querySelectorAll('a')).toHaveLength(0)
    fireEvent.click(action())
    expect(clicks).toHaveLength(2)
    expect(notice()?.textContent).toBe('Download started.')
    expect(decorations()).toHaveLength(1)
    expect(messageInput().value).toBe('For Grandma')
  })

  it.each([
    ['account, iPhone', ACCOUNT, iphonePlatform],
    ['guest, iPhone', GUEST, iphonePlatform],
    ['guest, Android', GUEST, () => ({ ...androidPlatform(), share: iphonePlatform().share })],
  ])('%s: one Share & Save button opens the system menu within the tap with only the composed PNG, and claims nothing', async (_name, context, makePlatform) => {
    const platform = makePlatform()
    environment.savePlatform = () => platform
    const { writes } = setup(context)
    const before = writes()
    const share = await toReadyCard()
    expect(share.textContent).toBe('Share & Save')
    expect(within(dialog()).queryByRole('button', { name: /download|photos/i })).toBeNull()
    // The parent hint is the button's description, not a paragraph on the screen.
    expect(document.getElementById(share.getAttribute('aria-describedby')!)?.textContent).toBe('Share together with a parent.')
    expect(platform.share).not.toHaveBeenCalled()
    const compositions = drawCard.mock.calls.length
    fireEvent.click(share)
    // Synchronously, as the browser requires.
    expect(platform.share).toHaveBeenCalledTimes(1)
    const [{ data }] = heldShares
    expect(Object.keys(data)).toEqual(['files'])
    expect(data.files).toHaveLength(1)
    expect(data.files![0].type).toBe('image/png')
    expect(data.files![0].name).toMatch(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/)
    expect(await bytesOf(data.files![0])).toEqual(COMPOSED_BYTES)
    // While the menu is open nothing else starts.
    expect(share.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(share)
    expect(platform.share).toHaveBeenCalledTimes(1)
    await act(async () => { heldShares[0].resolve() })
    expect(share.getAttribute('aria-disabled')).toBeNull()
    expect(notice()).toBeNull()
    expect(clicks).toHaveLength(0)
    expect(drawCard).toHaveBeenCalledTimes(compositions)
    expect(captures()).toBe(1)
    expect(writes()).toBe(before)
  })

  it('a dismissed menu says nothing; a failed one offers the download instead', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    setup()
    await toReadyCard()
    fireEvent.click(action())
    await act(async () => { heldShares[0].reject(new DOMException('dismissed', 'AbortError')) })
    expect(notice()).toBeNull()
    expect(action().textContent).toBe('Share & Save')
    fireEvent.click(action())
    await act(async () => { heldShares[1].reject(new DOMException('denied', 'NotAllowedError')) })
    expect(within(dialog()).getByRole('alert').textContent).toBe('Sharing did not work. You can download the picture instead.')
    expect(action().textContent).toBe('Download PNG')
    fireEvent.click(action())
    expect(clicks).toHaveLength(1)
    expect(platform.share).toHaveBeenCalledTimes(2)
  })

  it('a phone whose browser cannot share files gets Download PNG', async () => {
    environment.savePlatform = () => ({ ...iphonePlatform(), canShare: vi.fn(() => false) })
    setup()
    const download = await toReadyCard()
    expect(download.textContent).toBe('Download PNG')
    expect(download.getAttribute('aria-describedby')).toBeNull()
    fireEvent.click(download)
    expect(clicks).toHaveLength(1)
  })

  it('a menu result after unmount or a lost context is dropped', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    const first = setup()
    await toReadyCard()
    fireEvent.click(action())
    first.unmount()
    await act(async () => { heldShares[0].resolve() })
    const { rerenderWith, writes } = setup()
    const before = writes()
    await toReadyCard()
    fireEvent.click(action())
    rerenderWith({ kind: 'guest', status: 'paused' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => { heldShares[1].reject(new Error('late')) })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(clicks).toHaveLength(0)
    expect(writes()).toBe(before)
    urlsBalanced()
  })
})

describe('Music Tree signature', () => {
  const mark = () => svg().querySelector('[data-postcard-layer="signature"]')
  const toggle = () => { openTab('Text'); return within(dialog()).getByRole('checkbox', { name: /^Music Tree signature/ }) as HTMLInputElement }

  it('is on by default, can be hidden for the card and its export, and returns with Start over', async () => {
    setup()
    await openStudio()
    expect(toggle().checked).toBe(true)
    expect(Array.from(mark()!.querySelectorAll('text'), (line) => line.textContent)).toEqual(['Grown with love and music', 'music.curigrove.com'])
    fireEvent.click(toggle())
    expect(mark()).toBeNull()
    await ready()
    expect(picture().overlay).not.toContain('curigrove')
    fireEvent.click(button('Start over'))
    expect(toggle().checked).toBe(true)
    expect(mark()).toBeTruthy()
  })

  it('gives way to a message moved onto its spot, says so, and returns when the spot is free', async () => {
    setup()
    await openStudio()
    write('Love from all of us')
    expect(mark()).toBeTruthy()
    const message = within(dialog()).getByRole('button', { name: /^Message on the card/ })
    for (let step = 0; step < 2; step += 1) fireEvent.keyDown(message, { key: 'ArrowDown', shiftKey: true })
    expect(mark()).toBeNull()
    expect(toggle().checked).toBe(true)
    expect(within(dialog()).getByText('Music Tree signature (covered)')).toBeTruthy()
    write('')
    expect(mark()).toBeTruthy()
    expect(within(dialog()).getByText('Music Tree signature')).toBeTruthy()
  })
})

describe('closing and lifetime', () => {
  it('closes an unchanged card at once and returns focus to the entry; every URL is revoked', async () => {
    setup()
    await openStudio()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }))
    expect(window.confirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(entry())
    expect(document.body.style.overflow).toBe('')
    urlsBalanced()
  })

  it('asks before closing a changed card, by button or Escape', async () => {
    setup()
    await openStudio()
    add('Star')
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(window.confirm).toHaveBeenLastCalledWith('Close the Postcard Studio? Your design will be lost. Pictures you already saved stay on your device.')
    expect(dialog()).toBeTruthy()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    // Reopening starts a new, empty card from a new capture.
    await openStudio()
    expect(decorations()).toHaveLength(0)
    expect(captures()).toBe(2)
  })

  it('keeps Tab inside the studio', async () => {
    setup()
    await openStudio()
    const close = within(dialog()).getByRole('button', { name: 'Close' })
    // The last stop is the checked scene; unchecked radios and unselected tabs are no stops.
    const last = within(dialog()).getByRole('radio', { name: 'Winter' })
    act(() => close.focus())
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(close)
  })

  it('closes and discards when the context stops being eligible, and never reopens by itself', async () => {
    const { rerenderWith } = setup()
    await openStudio()
    add('Star')
    rerenderWith({ kind: 'guest', status: 'paused' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Create a postcard' })).toBeNull()
    rerenderWith(GUEST)
    expect(entry()).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.confirm).not.toHaveBeenCalled()
    urlsBalanced()
  })

  it('unmounting during the capture or a composition cancels it and leaves no URL behind', async () => {
    holdCapture = true
    const first = setup()
    fireEvent.click(entry())
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    first.unmount()
    await act(async () => { heldCaptures[0].resolve(new Blob()) })
    urlsBalanced()

    holdCapture = false
    holdCompose = true
    const second = setup()
    await openStudio()
    await waitFor(() => expect(heldCompositions).toHaveLength(1))
    second.unmount()
    const count = created().length
    await act(async () => { heldCompositions[0].resolve(new Blob()) })
    expect(created().length).toBe(count)
    urlsBalanced()
  })
})
