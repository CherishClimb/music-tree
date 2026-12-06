// @vitest-environment jsdom
// MT-E1.1 Postcard Studio component behaviour inside a real RepositoryProvider
// with a synthetic saved tree. Layout and rasterization are doubles (jsdom has
// neither); the real browser path is covered by the task's browser evidence.
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { ReactNode } from 'react'
import { RepositoryProvider } from '../../data/RepositoryProvider'
import type { LocalRepository } from '../../data/localRepository'
import { SCENE_FIXTURES, syntheticRepository } from '../testing/snapshotFixtures'
import { SNAPSHOT_LAYOUT_WIDTH, type TemporaryUrls } from '../snapshotImage'
import type { TreeSnapshotContext } from '../treeSnapshot'
import { CARD_HEIGHT, CARD_WIDTH, clampMessagePosition, DECORATION_SIZE, DEFAULT_MESSAGE_POSITION, MAX_DECORATIONS, messageLayout, MOVE_STEP, MOVE_STEP_LARGE } from './postcardDesign'
import { PostcardEnvironmentContext, readBlobAsDataUrl, type PostcardEnvironment } from './postcardEnvironment'
import type { SavePlatform } from './postcardExport'
import { DOWNLOAD_GUARD_MS, PostcardEntry } from './PostcardStudio'

configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const ASSET = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='
const GUEST: TreeSnapshotContext = { kind: 'guest', status: 'ready' }
const ACCOUNT: TreeSnapshotContext = { kind: 'account', userId: 'a0a0a0a0-0000-4000-8000-00000000000a', status: 'ready' }
const CAPTURE_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 7, 7, 7])
const COMPOSED_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 9])
/** The displayed card is 500 × 700 CSS px at (100, 50): half the card's units. */
const CARD_RECT = { left: 100, top: 50, width: 500, height: 700 }

type Held = { resolve: (blob: Blob) => void; reject: (error: unknown) => void }
let captureRaster: Mock
let composeRaster: Mock
let holdCapture: boolean
let holdCompose: boolean
let failCapture: number
let failCompose: number
let heldCaptures: Held[]
let heldCompositions: Held[]
let environment: PostcardEnvironment

const rasterDouble = (bytes: Uint8Array<ArrayBuffer>, hold: () => boolean, fail: () => boolean, held: Held[]) =>
  vi.fn((markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => {
    urls.create(new Blob([markup], { type: 'image/svg+xml' }))
    if (fail()) return Promise.reject(new Error('synthetic raster failure'))
    const png = new Blob([bytes], { type: 'image/png' })
    if (!hold()) return Promise.resolve(png)
    return new Promise<Blob>((resolve, reject) => { held.push({ resolve: () => resolve(png), reject }) })
  })

let serial = 0
beforeEach(() => {
  serial = 0
  holdCapture = false
  holdCompose = false
  failCapture = 0
  failCompose = 0
  heldCaptures = []
  heldCompositions = []
  captureRaster = rasterDouble(CAPTURE_BYTES, () => holdCapture, () => failCapture-- > 0, heldCaptures)
  composeRaster = rasterDouble(COMPOSED_BYTES, () => holdCompose, () => failCompose-- > 0, heldCompositions)
  environment = { captureImage: { loadAsset: async () => ASSET, rasterize: captureRaster }, readAsDataUrl: readBlobAsDataUrl, rasterize: composeRaster }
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

function setup(context: TreeSnapshotContext = GUEST, fixture = 'stage-3-high') {
  const { repository, storage } = syntheticRepository(SCENE_FIXTURES[fixture])
  const setItem = vi.spyOn(storage, 'setItem')
  const removeItem = vi.spyOn(storage, 'removeItem')
  const wrap = (children: ReactNode) => <PostcardEnvironmentContext.Provider value={environment}>
    <RepositoryProvider repository={repository}>{children}</RepositoryProvider>
  </PostcardEnvironmentContext.Provider>
  const view = render(wrap(<PostcardEntry context={context} locale="en" />))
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
const add = (name: string) => fireEvent.click(within(dialog()).getByRole('button', { name: `Add ${name}` }))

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
  it('captures the actual tree once, says the card is not saved and writes nothing', async () => {
    const { writes } = setup()
    const before = writes()
    await openStudio()
    expect(captureRaster).toHaveBeenCalledTimes(1)
    expect(dialog().getAttribute('aria-modal')).toBe('true')
    expect(within(dialog()).getByText(/^Music Tree does not keep this card\. It disappears when you close the studio/)).toBeTruthy()
    // The editor itself offers no save action (MT-E1.2: only the finished preview does).
    expect(within(dialog()).queryByRole('button', { name: /download|save|share|export|album/i })).toBeNull()
    expect(document.activeElement).toBe(within(dialog()).getByRole('heading', { name: 'Postcard Studio' }))
    // The captured photo is shown as captured: stage, leaves, fruits, reward fruits and friends in the description.
    expect(card().getAttribute('aria-label')).toMatch(/^Your postcard: Music Tree stage 3, 50 leaves, 2 completed-piece fruits, 1 reward fruit, 2 visiting music friends/)
    const image = svg().querySelector('image')
    expect(image?.getAttribute('href')).toBe(created()[1])
    expect(writes()).toBe(before)
  })

  it('shows a capturing status until the picture is ready', async () => {
    holdCapture = true
    setup()
    fireEvent.click(entry())
    expect((await within(dialog()).findByText('Taking a picture of your Music Tree…')).getAttribute('role')).toBe('status')
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    await act(async () => { heldCaptures[0].resolve(new Blob()) })
    await within(dialog()).findByRole('group', { name: /^Your postcard/ })
  })

  it('keeps the card on the captured scene while live progress changes, through editing, preview and retry', async () => {
    const { repository } = setup()
    await openStudio()
    const label = card().getAttribute('aria-label')
    const href = svg().querySelector('image')?.getAttribute('href')
    const reads = vi.spyOn(repository, 'getTreeState')
    const leafReads = vi.spyOn(repository, 'getLeafState')
    // Live practice after opening (synthetic): the open card must not follow it.
    repository.savePracticeRecord({ date: '2026-11-29', minutes: 30, quality: 'focused', achievements: ['assigned_section'], improvement: 'small', parentNote: '' } as never)
    add('Star')
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Starry night' }))
    failCompose = 1
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    fireEvent.click(await within(dialog()).findByRole('button', { name: 'Try again' }))
    await within(dialog()).findByRole('img', { name: /^Your finished postcard/ })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    expect(card().getAttribute('aria-label')).toBe(label)
    expect(svg().querySelector('image')?.getAttribute('href')).toBe(href)
    expect(captureRaster).toHaveBeenCalledTimes(1)
    expect(reads).not.toHaveBeenCalled()
    expect(leafReads).not.toHaveBeenCalled()
    // Both compositions embedded exactly the captured PNG.
    const expected = `data:image/png;base64,${btoa(String.fromCharCode(...CAPTURE_BYTES))}`
    for (const [markup] of composeRaster.mock.calls) expect(markup).toContain(`href="${expected}"`)
  })

  it('reports a failed capture and captures again only on a deliberate retry', async () => {
    failCapture = 1
    setup()
    fireEvent.click(entry())
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('The picture of your Music Tree could not be taken.')
    expect(captureRaster).toHaveBeenCalledTimes(1)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Try again' }))
    await within(dialog()).findByRole('group', { name: /^Your postcard/ })
    expect(captureRaster).toHaveBeenCalledTimes(2)
  })
})

describe('editing', () => {
  it('offers six scenery treatments', async () => {
    setup()
    await openStudio()
    expect(svg().getAttribute('data-treatment')).toBe('frost')
    expect((within(dialog()).getByRole('radio', { name: 'Frosty morning' }) as HTMLInputElement).checked).toBe(true)
    expect(within(dialog()).getAllByRole('radio')).toHaveLength(6)
    for (const [name, treatment] of [['Starry night', 'night'], ['Cozy cabin', 'cabin'], ['Christmas Glow', 'christmas'], ['Ice Palace', 'ice'],
      ['Enchanted Flower Garden', 'garden'], ['Frosty morning', 'frost']]) {
      fireEvent.click(within(dialog()).getByRole('radio', { name }))
      expect(svg().getAttribute('data-treatment')).toBe(treatment)
    }
  })

  it('adds stars, notes and ribbons up to the limit, then disables adding', async () => {
    setup()
    await openStudio()
    expect(decorations()).toHaveLength(0)
    add('Star')
    expect(decorations().map((item) => item.getAttribute('aria-label'))).toEqual(['Star 1'])
    expect(decorations()[0].getAttribute('aria-pressed')).toBe('true')
    expect(dialog().querySelector('.postcard-live')?.textContent).toBe('Star added.')
    for (const name of ['Music note', 'Two notes', 'Ribbon', 'Star', 'Star', 'Ribbon', 'Music note']) add(name)
    expect(decorations()).toHaveLength(MAX_DECORATIONS)
    expect(within(dialog()).getByText('8 of 8 on the card')).toBeTruthy()
    expect(within(dialog()).getByText('All 8 decorations are on the card. Remove one to add another.')).toBeTruthy()
    for (const name of ['Star', 'Music note', 'Two notes', 'Ribbon']) expect((within(dialog()).getByRole('button', { name: `Add ${name}` }) as HTMLButtonElement).disabled).toBe(true)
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
    const input = within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '<img src=x onerror=alert(1)> Hello <b>Grandma</b>' } })
    const lines = Array.from(svg().querySelectorAll('[data-postcard-layer="message"] text'), (text) => text.textContent).join(' ')
    expect(lines).toBe('<img src=x onerror=alert(1)> Hello <b>Grandma</b>')
    expect(dialog().querySelectorAll('img, b, script')).toHaveLength(0)
    fireEvent.change(input, { target: { value: 'Music '.repeat(30) } })
    expect(Array.from(input.value)).toHaveLength(80)
    expect(within(dialog()).getByText('80/80')).toBeTruthy()
    expect(svg().querySelectorAll('[data-postcard-layer="message"] text').length).toBeLessThanOrEqual(3)
  })

  it('starts over only after a confirmation', async () => {
    setup()
    await openStudio()
    const startOver = within(dialog()).getByRole('button', { name: 'Start over' }) as HTMLButtonElement
    expect(startOver.disabled).toBe(true)
    add('Star')
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Cozy cabin' }))
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Message (optional)' }), { target: { value: 'Hi' } })
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(startOver)
    expect(window.confirm).toHaveBeenLastCalledWith('Start over? The scenery, decorations and message will be cleared.')
    expect(decorations()).toHaveLength(1)
    fireEvent.click(startOver)
    expect(decorations()).toHaveLength(0)
    expect(svg().getAttribute('data-treatment')).toBe('frost')
    expect((within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement).value).toBe('')
    expect(captureRaster).toHaveBeenCalledTimes(1)
  })
})

describe('creative editing polish', () => {
  const messageInput = () => within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement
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
    const palette = Array.from(dialog().querySelectorAll<HTMLButtonElement>('.postcard-add-button'))
    expect(palette.map((item) => item.getAttribute('aria-label'))).toEqual(DECORATION_NAMES.map((name) => `Add ${name}`))
    for (const item of palette) {
      expect(item.title).toBe(item.getAttribute('aria-label'))
      expect(item.textContent?.trim()).toBe('')
      expect(item.querySelector('svg.postcard-decoration-icon[aria-hidden="true"]')).not.toBeNull()
      expect(item.querySelector('text')).toBeNull()
    }
    // Essential labels stay.
    expect(within(dialog()).getByText('Decorations')).toBeTruthy()
    expect(within(dialog()).getByText('Scenery')).toBeTruthy()
    expect(within(dialog()).getByRole('button', { name: 'Preview card' })).toBeTruthy()
    expect(within(dialog()).getByText(/^Music Tree does not keep this card/)).toBeTruthy()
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
    expect(svg().querySelectorAll('[stroke-dasharray]:not([data-postcard-layer="scenery"] *)')).toHaveLength(0)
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
    expect(within(dialog()).getByText(/^To move your message, pick it on the card/)).toBeTruthy()
    expect(messageOnCard().getAttribute('aria-label')).toBe('Message on the card: Hi')
    // Drag: grabbed 13 units below its centre, it keeps that offset instead of jumping.
    fireEvent.pointerDown(messageOnCard(), { pointerId: 5, ...client(500, 1206) })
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
    fireEvent.pointerDown(messageOnCard(), { pointerId: 8, ...client(500, 1193) })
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

  it('preview and download use the exact scene, decorations and message place, without editor-only marks; Back keeps them', async () => {
    setup()
    await openStudio()
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Ice Palace' }))
    add('Snowflake')
    add('Smiley face')
    fireEvent.change(messageInput(), { target: { value: 'Warm wishes' } })
    fireEvent.pointerDown(messageOnCard(), { pointerId: 9, ...client(500, 1193) })
    fireEvent.pointerMove(svg(), { pointerId: 9, ...client(420, 640) })
    fireEvent.pointerUp(svg(), { pointerId: 9, ...client(420, 640) })
    act(() => messageOnCard().focus())
    const place = messagePlace()
    const stickers = decorations().map((item) => item.querySelector('g[transform]')?.getAttribute('transform'))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    await within(dialog()).findByRole('img', { name: /^Your finished postcard\. Ice Palace\. “Warm wishes”/ })
    const markup = composeRaster.mock.calls[0][0] as string
    const composed = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
    expect(composed.getAttribute('data-treatment')).toBe('ice')
    expect(composed.querySelector('[data-scene="ice"]')).not.toBeNull()
    const layer = composed.querySelector('[data-postcard-layer="message"]')
    expect({ x: Number(layer?.getAttribute('data-message-x')), y: Number(layer?.getAttribute('data-message-y')) }).toEqual(place)
    expect(Array.from(composed.querySelectorAll('[data-postcard-layer="decorations"] > [data-decoration-kind] > g[transform]'), (item) => item.getAttribute('transform'))).toEqual(stickers)
    expect(composed.querySelectorAll('[data-editor-only], .postcard-focus-ring, .postcard-selection-glow, [role], [tabindex], [aria-pressed]')).toHaveLength(0)
    expect(markup).not.toMatch(/selection-glow|focus-ring|stroke-dasharray/)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    expect(messagePlace()).toEqual(place)
    expect(decorations().map((item) => item.querySelector('g[transform]')?.getAttribute('transform'))).toEqual(stickers)
    expect(svg().getAttribute('data-treatment')).toBe('ice')
    expect(messageInput().value).toBe('Warm wishes')
  })
})

describe('preview', () => {
  it('shows the composed card, then returns to the same design and revokes the preview URL', async () => {
    holdCompose = true
    const { writes } = setup()
    const before = writes()
    await openStudio()
    add('Ribbon')
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Message (optional)' }), { target: { value: 'Warm wishes' } })
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Starry night' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    expect(within(dialog()).getByText('Making your postcard…')).toBeTruthy()
    expect(document.activeElement).toBe(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    await waitFor(() => expect(heldCompositions).toHaveLength(1))
    await act(async () => { heldCompositions[0].resolve(new Blob()) })
    const image = await within(dialog()).findByRole('img', { name: /^Your finished postcard\. Starry night\. “Warm wishes” Music Tree stage 3/ })
    const previewUrl = image.getAttribute('src')
    expect(previewUrl).toBe(created().at(-1))
    // MT-E1.2: the finished card offers Download PNG on a desktop; still no
    // share, export or album feature and no lingering link.
    expect(within(dialog()).getByRole('button', { name: 'Download PNG' })).toBeTruthy()
    expect(within(dialog()).queryByRole('button', { name: /share|export|album|photos/i })).toBeNull()
    expect(dialog().querySelectorAll('a, [download]')).toHaveLength(0)
    expect(revoked()).not.toContain(previewUrl)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    expect(revoked()).toContain(previewUrl)
    expect(decorations().map((item) => item.getAttribute('aria-label'))).toEqual(['Ribbon 1'])
    expect(svg().getAttribute('data-treatment')).toBe('night')
    expect((within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement).value).toBe('Warm wishes')
    expect(document.activeElement).toBe(within(dialog()).getByRole('button', { name: 'Preview card' }))
    expect(writes()).toBe(before)
  })

  it('keeps the design after a failed preview and composes again on Try again', async () => {
    failCompose = 1
    setup()
    await openStudio()
    add('Star')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('The postcard could not be made. Your design is still here.')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Try again' }))
    await within(dialog()).findByRole('img', { name: /^Your finished postcard/ })
    expect(composeRaster).toHaveBeenCalledTimes(2)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    expect(decorations()).toHaveLength(1)
  })

  it('discards a composition that finishes after Back to editing', async () => {
    holdCompose = true
    setup()
    await openStudio()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    await waitFor(() => expect(heldCompositions).toHaveLength(1))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back to editing' }))
    const count = created().length
    await act(async () => { heldCompositions[0].resolve(new Blob()) })
    expect(created().length).toBe(count)
    expect(within(dialog()).queryByRole('img')).toBeNull()
  })
})

// ---- MT-E1.2: saving the finished card as a local picture ----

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
const button = (name: string) => within(dialog()).getByRole('button', { name })
const saveStatus = () => dialog().querySelector('.postcard-save-status')
/** Blob passed to URL.createObjectURL for a given URL. */
const blobFor = (url: string) => vi.mocked(URL.createObjectURL).mock.calls[created().indexOf(url)][0] as Blob
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())
async function toFinishedCard() {
  await openStudio()
  add('Star')
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Message (optional)' }), { target: { value: 'For Grandma' } })
  fireEvent.click(button('Preview card'))
  return await within(dialog()).findByRole('img', { name: /^Your finished postcard/ })
}

describe('saving the finished card (MT-E1.2)', () => {
  beforeEach(() => {
    heldShares = []
    clicks = []
    failClick = 0
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.getAttribute('href') ?? '', download: this.download, connected: this.isConnected })
      if (failClick-- > 0) throw new Error('synthetic download block')
    })
  })

  it('desktop: Download PNG hands over exactly the composed preview PNG with a neutral name, once, and writes nothing', async () => {
    const { writes } = setup(ACCOUNT)
    const before = writes()
    const image = await toFinishedCard()
    expect(within(dialog()).queryByRole('button', { name: 'Save to Photos' })).toBeNull()
    expect(within(dialog()).queryByText(/press and hold/)).toBeNull()
    const download = button('Download PNG')
    act(() => download.focus())
    const urlsBefore = created().length
    fireEvent.click(download)
    expect(clicks).toHaveLength(1)
    const [click] = clicks
    expect(click.connected).toBe(true)
    expect(click.href).toBe(image.getAttribute('src'))
    expect(click.download).toMatch(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/)
    // The downloaded URL is the preview's own URL for the composed Blob: real PNG bytes, image/png.
    const blob = blobFor(click.href)
    expect(blob).toBe(await composeRaster.mock.results[0].value)
    expect(blob.type).toBe('image/png')
    expect(await bytesOf(blob)).toEqual(COMPOSED_BYTES)
    expect(saveStatus()?.textContent).toBe(`Download started: ${click.download}. Look in your downloads.`)
    expect(saveStatus()?.getAttribute('role')).toBe('status')
    expect(dialog().querySelectorAll('a, [download]')).toHaveLength(0)
    expect(document.activeElement).toBe(download)
    // No recapture, no recomposition, no new URL, no write; no identifier in the name.
    expect(captureRaster).toHaveBeenCalledTimes(1)
    expect(composeRaster).toHaveBeenCalledTimes(1)
    expect(created()).toHaveLength(urlsBefore)
    expect(click.download).not.toContain(ACCOUNT.kind === 'account' ? ACCOUNT.userId : '')
    expect(writes()).toBe(before)
  })

  it('ignores an accidental second click during the guard, then allows another download', async () => {
    setup()
    await toFinishedCard()
    fireEvent.click(button('Download PNG'))
    fireEvent.click(button('Download PNG'))
    expect(clicks).toHaveLength(1)
    expect(button('Download PNG').getAttribute('aria-disabled')).toBe('true')
    await waitFor(() => expect(button('Download PNG').getAttribute('aria-disabled')).toBeNull(), { timeout: DOWNLOAD_GUARD_MS + 3000 })
    fireEvent.click(button('Download PNG'))
    expect(clicks).toHaveLength(2)
    expect(composeRaster).toHaveBeenCalledTimes(1)
  })

  it('a blocked download keeps the card and design for another try', async () => {
    failClick = 1
    setup()
    await toFinishedCard()
    fireEvent.click(button('Download PNG'))
    expect(within(dialog()).getByRole('alert').textContent).toBe('The picture could not be saved. Your card is still here, so you can try again.')
    expect(dialog().querySelectorAll('a')).toHaveLength(0)
    expect(within(dialog()).getByRole('img', { name: /^Your finished postcard/ })).toBeTruthy()
    fireEvent.click(button('Download PNG'))
    expect(clicks).toHaveLength(2)
    expect(saveStatus()?.textContent).toMatch(/^Download started: /)
    fireEvent.click(button('Back to editing'))
    expect(decorations()).toHaveLength(1)
    expect((within(dialog()).getByRole('textbox', { name: 'Message (optional)' }) as HTMLInputElement).value).toBe('For Grandma')
  })

  it('iPhone: Save to Photos opens the system menu with the composed PNG and never claims a save', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    setup()
    await toFinishedCard()
    expect(within(dialog()).getByText('Save to Photos opens your device’s menu. Choose “Save Image” there to add the postcard to Photos.')).toBeTruthy()
    expect(within(dialog()).getByText('You can also press and hold the picture to save it.')).toBeTruthy()
    expect(button('Download PNG')).toBeTruthy()
    fireEvent.click(button('Save to Photos'))
    expect(platform.share).toHaveBeenCalledTimes(1)
    const [{ data }] = heldShares
    expect(data.files).toHaveLength(1)
    const file = data.files![0]
    expect(file.type).toBe('image/png')
    expect(file.name).toMatch(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/)
    expect(await bytesOf(file)).toEqual(COMPOSED_BYTES)
    expect(saveStatus()?.textContent).toBe('The menu is open. Choose “Save Image” to add the postcard to Photos.')
    // While the menu is open nothing else starts.
    expect(button('Save to Photos').getAttribute('aria-disabled')).toBe('true')
    expect(button('Download PNG').getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button('Save to Photos'))
    fireEvent.click(button('Download PNG'))
    expect(platform.share).toHaveBeenCalledTimes(1)
    expect(clicks).toHaveLength(0)
    await act(async () => { heldShares[0].resolve() })
    expect(saveStatus()?.textContent).toBe('The menu has closed. If you chose “Save Image”, the postcard is in your Photos.')
    expect(dialog().textContent).not.toMatch(/saved to photos/i)
    expect(captureRaster).toHaveBeenCalledTimes(1)
    expect(composeRaster).toHaveBeenCalledTimes(1)
  })

  it('iPhone: a dismissed menu is reported as cancelled; a failed one as an error, with retry', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    setup()
    await toFinishedCard()
    fireEvent.click(button('Save to Photos'))
    await act(async () => { heldShares[0].reject(new DOMException('dismissed', 'AbortError')) })
    expect(saveStatus()?.textContent).toBe('Saving was cancelled. Your card is still here.')
    fireEvent.click(button('Save to Photos'))
    await act(async () => { heldShares[1].reject(new DOMException('denied', 'NotAllowedError')) })
    expect(within(dialog()).getByRole('alert').textContent).toBe('The picture could not be saved. Your card is still here, so you can try again.')
    fireEvent.click(button('Save to Photos'))
    expect(platform.share).toHaveBeenCalledTimes(3)
    expect(within(dialog()).getByRole('img', { name: /^Your finished postcard/ })).toBeTruthy()
  })

  it('iPhone without file sharing falls back to Download PNG with phone wording', async () => {
    environment.savePlatform = () => ({ ...iphonePlatform(), canShare: vi.fn(() => false) })
    setup()
    await toFinishedCard()
    expect(within(dialog()).queryByRole('button', { name: 'Save to Photos' })).toBeNull()
    fireEvent.click(button('Download PNG'))
    expect(saveStatus()?.textContent).toMatch(/^Download started: music-tree-postcard-.*\.png\. On a phone or tablet, look in the Files or Gallery app\.$/)
  })

  it('Android: only Download PNG and the press-and-hold hint; the system menu is never opened', async () => {
    const platform = androidPlatform()
    environment.savePlatform = () => platform
    setup()
    await toFinishedCard()
    expect(within(dialog()).queryByRole('button', { name: 'Save to Photos' })).toBeNull()
    expect(within(dialog()).getByText('You can also press and hold the picture to save it.')).toBeTruthy()
    fireEvent.click(button('Download PNG'))
    expect(clicks).toHaveLength(1)
    expect(platform.share).not.toHaveBeenCalled()
    expect(saveStatus()?.textContent).toMatch(/On a phone or tablet, look in the Files or Gallery app\.$/)
  })

  it('a menu result after Back to editing, a new preview or unmount is dropped', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    const view = setup()
    const image = await toFinishedCard()
    const previewUrl = image.getAttribute('src')
    fireEvent.click(button('Save to Photos'))
    fireEvent.click(button('Back to editing'))
    expect(revoked()).toContain(previewUrl)
    await act(async () => { heldShares[0].resolve() })
    expect(within(dialog()).queryByText(/The menu has closed/)).toBeNull()
    // A new preview starts with a clean save row; the old menu result cannot reach it.
    fireEvent.click(button('Preview card'))
    await within(dialog()).findByRole('img', { name: /^Your finished postcard/ })
    expect(saveStatus()?.textContent).toBe('')
    fireEvent.click(button('Save to Photos'))
    expect(platform.share).toHaveBeenCalledTimes(2)
    view.unmount()
    await act(async () => { heldShares[1].resolve() })
    expect(document.querySelectorAll('a')).toHaveLength(0)
    urlsBalanced()
  })

  it('a context change while the menu is open closes the studio; nothing is delivered afterwards', async () => {
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    const { rerenderWith, writes } = setup()
    const before = writes()
    await toFinishedCard()
    fireEvent.click(button('Save to Photos'))
    rerenderWith({ kind: 'guest', status: 'paused' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => { heldShares[0].resolve() })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(platform.share).toHaveBeenCalledTimes(1)
    expect(clicks).toHaveLength(0)
    expect(writes()).toBe(before)
    urlsBalanced()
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
    expect(captureRaster).toHaveBeenCalledTimes(2)
  })

  it('keeps Tab inside the studio', async () => {
    setup()
    await openStudio()
    const close = within(dialog()).getByRole('button', { name: 'Close' })
    const last = within(dialog()).getByRole('button', { name: 'Preview card' })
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
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Preview card' }))
    await waitFor(() => expect(heldCompositions).toHaveLength(1))
    second.unmount()
    const count = created().length
    await act(async () => { heldCompositions[0].resolve(new Blob()) })
    expect(created().length).toBe(count)
    urlsBalanced()
  })
})
