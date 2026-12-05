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
import { CARD_HEIGHT, CARD_WIDTH, DECORATION_SIZE, MAX_DECORATIONS } from './postcardDesign'
import { PostcardEnvironmentContext, readBlobAsDataUrl, type PostcardEnvironment } from './postcardEnvironment'
import { PostcardEntry } from './PostcardStudio'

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
const decorations = () => within(dialog()).queryAllByRole('button', { name: /^(Star|Music note|Two notes|Ribbon) \d+$/ })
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
    expect(within(dialog()).getByText(/This card is not saved\. It disappears when you close the studio/)).toBeTruthy()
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
  it('offers three scenery treatments', async () => {
    setup()
    await openStudio()
    expect(svg().getAttribute('data-treatment')).toBe('frost')
    expect((within(dialog()).getByRole('radio', { name: 'Frosty morning' }) as HTMLInputElement).checked).toBe(true)
    for (const [name, treatment] of [['Starry night', 'night'], ['Cozy cabin', 'cabin'], ['Frosty morning', 'frost']]) {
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
    // No download, share, save or export action exists.
    expect(dialog().querySelectorAll('a, [download]')).toHaveLength(0)
    expect(within(dialog()).queryByRole('button', { name: /download|share|save|export|album/i })).toBeNull()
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
    expect(window.confirm).toHaveBeenLastCalledWith('Close the Postcard Studio? Your card is not saved and will be lost.')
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
