// @vitest-environment jsdom
// Card markup and composition with browser doubles (jsdom has no canvas). The
// real browser path, including preview/export comparison, is covered by the
// task's headless-Chrome evidence. Synthetic data only.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SUBJECT_IMAGE_HEIGHT, SUBJECT_IMAGE_WIDTH, TreeSnapshotCancelledError } from '../snapshotImage'
import { composeOverlaySvg, composePostcardPng, PostcardRenderError, treeFor } from './composePostcard'
import { PostcardCard } from './PostcardCard'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_KINDS, DEFAULT_MESSAGE_POSITION, designReducer, FRAMES, INITIAL_DESIGN, MAX_DECORATIONS, messageLayout, SCENE_PAINT, SCENES, SUBJECT,
  type PostcardDesign,
} from './postcardDesign'
import type { PostcardEnvironment } from './postcardEnvironment'
import { SCENE_IMAGES } from './postcardScenes'

const png = (...bytes: number[]) => new Blob([new Uint8Array([137, 80, 78, 71, ...bytes])], { type: 'image/png' })
const TREE = { plain: png(1), winter: png(2) }
const parse = (markup: string) => new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
const design = (...actions: Parameters<typeof designReducer>[1][]) => actions.reduce(designReducer, INITIAL_DESIGN)
const overlay = (value: PostcardDesign) => parse(composeOverlaySvg(value))
const busy = (kinds: readonly (typeof DECORATION_KINDS[number])[] = DECORATION_KINDS.slice(0, MAX_DECORATIONS)): PostcardDesign => design(
  { type: 'scene', scene: 'spring' },
  ...kinds.map((kind) => ({ type: 'add' as const, kind })),
  { type: 'message', message: 'Happy winter from my Music Tree!' },
)

let serial = 0
beforeEach(() => {
  serial = 0
  URL.createObjectURL = vi.fn(() => `blob:postcard-${++serial}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.restoreAllMocks())
const urlsBalanced = () => expect(vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url).sort())
  .toEqual(vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value).sort())

describe('card markup', () => {
  it('shows the painted season under the unaltered captured tree, and everything else over both', () => {
    const live = parse(renderToStaticMarkup(<PostcardCard design={busy()} pictures={{ background: 'season.webp', subject: 'blob:tree' }} idPrefix="live-" />).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))
    expect(live.getAttribute('viewBox')).toBe(`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`)
    expect(Array.from(live.children, (child) => child.getAttribute('data-postcard-layer'))).toEqual(['background', 'subject', 'frame', 'signature', 'message', 'decorations'])
    const [background, subject] = live.querySelectorAll('image')
    expect(background.getAttribute('href')).toBe('season.webp')
    expect(subject.getAttribute('href')).toBe('blob:tree')
    expect(['x', 'y', 'width', 'height'].map((name) => Number(subject.getAttribute(name)))).toEqual([SUBJECT.x, SUBJECT.y, SUBJECT.width, SUBJECT.height])
    // The tree is never stretched, filtered or faded.
    expect(SUBJECT.width / SUBJECT.height).toBeCloseTo(SUBJECT_IMAGE_WIDTH / SUBJECT_IMAGE_HEIGHT, 6)
    for (const name of ['style', 'filter', 'opacity', 'transform']) expect(subject.getAttribute(name)).toBeNull()
  })

  it('exports exactly the live card without its two pictures', () => {
    for (const value of [INITIAL_DESIGN, busy()]) {
      const live = parse(renderToStaticMarkup(<PostcardCard design={value} pictures={{ background: 'a', subject: 'b' }} idPrefix="live-" />).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))
      for (const image of live.querySelectorAll('image')) image.remove()
      expect(overlay(value).innerHTML).toBe(live.innerHTML)
    }
  })

  it('has one painted picture and thumbnail per scene', () => {
    expect(Object.keys(SCENE_IMAGES).sort()).toEqual([...SCENES].sort())
    expect(new Set(SCENES.flatMap((scene) => [SCENE_IMAGES[scene].full, SCENE_IMAGES[scene].thumb])).size).toBe(2 * SCENES.length)
  })

  it('draws each frame as thin lines in the season\'s soft tone, and none when not wanted', () => {
    for (const scene of SCENES) for (const frame of FRAMES) {
      const layer = overlay(design({ type: 'scene', scene }, { type: 'frame', frame })).querySelector('[data-postcard-layer="frame"]')
      if (frame === 'none') { expect(layer).toBeNull(); continue }
      expect(layer?.getAttribute('data-frame')).toBe(frame)
      expect(layer?.getAttribute('stroke')).toBe(SCENE_PAINT[scene].frame)
      for (const line of layer!.querySelectorAll('rect')) {
        expect(line.getAttribute('fill')).toBe('none')
        expect(Number(line.getAttribute('stroke-width'))).toBeLessThanOrEqual(2)
      }
    }
  })

  it('renders the message as escaped plain text and inserts no names', () => {
    const hostile = '<img src=x onerror=alert(1)> & <b>url(#x)</b>'
    const markup = composeOverlaySvg(design({ type: 'message', message: hostile }))
    const svg = parse(markup)
    expect(svg.querySelectorAll('img, b, script, foreignObject')).toHaveLength(0)
    expect(Array.from(svg.querySelectorAll('[data-postcard-layer="message"] text'), (text) => text.textContent).join(' ')).toBe(hostile)
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    // Only the fixed signature appears without a message.
    expect(Array.from(overlay(INITIAL_DESIGN).querySelectorAll('text'), (text) => text.textContent)).toEqual(['Grown with love and music', 'music.curigrove.com'])
  })

  it('signs every scene with exactly the two approved lines, plain and unobtrusive, and leaves them out when hidden or covered', () => {
    const signature = (value: PostcardDesign) => overlay(value).querySelector('[data-postcard-layer="signature"]')
    for (const scene of SCENES) {
      const layer = signature(design({ type: 'scene', scene }))!
      const lines = Array.from(layer.querySelectorAll('text'))
      expect(lines.map((line) => line.textContent)).toEqual(['Grown with love and music', 'music.curigrove.com'])
      expect(lines.map((line) => line.getAttribute('font-style'))).toEqual(['italic', null])
      expect(lines.map((line) => line.getAttribute('x'))).toEqual([String(CARD_WIDTH / 2), String(CARD_WIDTH / 2)])
      expect(layer.outerHTML).not.toMatch(/font-weight|filter/)
      expect(layer.getAttribute('fill')).toBe(SCENE_PAINT[scene].signature)
    }
    expect(composeOverlaySvg(design({ type: 'signature', show: false }))).not.toMatch(/curigrove|Grown with|MUSIC TREE/)
    expect(signature(design({ type: 'message', message: 'Love, Mia' }, { type: 'messageMove', x: 500, y: 1290 }))).toBeNull()
  })

  it('draws all nine kinds of decoration on top, inside the card, as SVG shapes with no interactive or editor-only markup', () => {
    for (const kinds of [DECORATION_KINDS.slice(0, MAX_DECORATIONS), DECORATION_KINDS.slice(MAX_DECORATIONS - 4)]) {
      const value = busy(kinds)
      const svg = overlay(value)
      const stickers = svg.querySelectorAll('[data-postcard-layer="decorations"] > [data-decoration-kind]')
      expect(Array.from(stickers, (item) => item.getAttribute('data-decoration-kind'))).toEqual([...kinds])
      for (const sticker of stickers) {
        expect(sticker.querySelectorAll('path, circle, ellipse, rect').length).toBeGreaterThan(0)
        // Glyphs never depend on platform emoji or fonts.
        expect(sticker.querySelectorAll('text, image, foreignObject')).toHaveLength(0)
      }
      expect(svg.querySelectorAll('[role], [tabindex], [data-selected], [data-editor-only], .postcard-focus-ring, .postcard-selection-glow, [id]')).toHaveLength(0)
      for (const item of value.decorations) {
        expect(item.x).toBeGreaterThan(0)
        expect(item.x).toBeLessThan(CARD_WIDTH)
        expect(item.y).toBeLessThan(CARD_HEIGHT)
      }
    }
  })

  it('draws the message at its chosen place, fully inside the card', () => {
    const value = design({ type: 'message', message: 'Love from the garden' }, { type: 'messageMove', x: 330, y: 70 })
    const svg = overlay(value)
    const layer = svg.querySelector('[data-postcard-layer="message"]')
    const layout = messageLayout(value)
    expect([layer?.getAttribute('data-message-x'), layer?.getAttribute('data-message-y')]).toEqual([String(value.messagePosition.x), String(value.messagePosition.y)])
    const texts = Array.from(svg.querySelectorAll('[data-postcard-layer="message"] text'))
    expect(texts.map((text) => [text.getAttribute('x'), text.getAttribute('y')])).toEqual(layout.lines.map((_line, index) => [String(layout.x), String(+(layout.firstBaseline + index * layout.lineHeight).toFixed(1))]))
    expect(layout.box.y).toBeGreaterThanOrEqual(0)
    const plain = overlay(design({ type: 'message', message: 'Hi' })).querySelector('[data-postcard-layer="message"] text')
    expect(plain?.getAttribute('x')).toBe(String(DEFAULT_MESSAGE_POSITION.x))
  })

  it('is self-contained: no image, link or paint reference', () => {
    const markup = composeOverlaySvg(busy())
    expect(markup).not.toMatch(/url\(|href|blob:|https?:\/\/(?!www\.w3\.org)/)
    expect(parse(markup).querySelectorAll('image, use, style')).toHaveLength(0)
  })
})

describe('composePostcardPng', () => {
  const drawer = (result: () => Promise<Blob>) => vi.fn<PostcardEnvironment['drawCard']>((picture, _signal, urls) => {
    urls.create(picture.subject)
    urls.create(new Blob([picture.overlay], { type: 'image/svg+xml' }))
    return result()
  })
  const composed = async () => png(9)

  it('draws the chosen scene, the frozen tree and the overlay once, and revokes every temporary URL', async () => {
    for (const scene of SCENES) {
      const drawCard = drawer(composed)
      const value = design({ type: 'scene', scene }, { type: 'message', message: 'Happy winter!' })
      expect((await composePostcardPng(value, TREE, { environment: { drawCard } })).type).toBe('image/png')
      expect(drawCard).toHaveBeenCalledTimes(1)
      const [picture] = drawCard.mock.calls[0]
      expect(picture.background).toBe(SCENE_IMAGES[scene].full)
      // The snowman's picture only where there is snow; the live card uses the same choice.
      expect(picture.subject).toBe(['spring', 'summer', 'autumn', 'garden'].includes(scene) ? TREE.plain : TREE.winter)
      expect(picture.subject).toBe(treeFor(value, TREE))
      expect(picture.overlay).toContain('Happy winter!')
    }
    urlsBalanced()
  })

  it('fails without a partial result on a missing tree, a failed or an empty drawing, and still revokes URLs', async () => {
    const fails = (tree: typeof TREE, drawCard = drawer(composed)) => expect(composePostcardPng(INITIAL_DESIGN, tree, { environment: { drawCard } })).rejects.toBeInstanceOf(PostcardRenderError)
    await fails({ ...TREE, winter: new Blob([], { type: 'image/png' }) })
    await fails({ ...TREE, winter: new Blob(['x'], { type: 'text/plain' }) })
    await fails(TREE, drawer(async () => { throw new Error('draw failed') }))
    await fails(TREE, drawer(async () => new Blob([], { type: 'image/png' })))
    await fails(TREE, drawer(async () => new Blob(['x'], { type: 'image/svg+xml' })))
    urlsBalanced()
  })

  it('cancels before starting and while drawing, delivering nothing', async () => {
    const before = new AbortController()
    before.abort()
    const unused = drawer(composed)
    await expect(composePostcardPng(INITIAL_DESIGN, TREE, { signal: before.signal, environment: { drawCard: unused } })).rejects.toBeInstanceOf(TreeSnapshotCancelledError)
    expect(unused).not.toHaveBeenCalled()

    const drawing = new AbortController()
    let finish: (blob: Blob) => void = () => {}
    const drawCard = drawer(() => new Promise<Blob>((resolve) => { finish = resolve }))
    const drawn = composePostcardPng(INITIAL_DESIGN, TREE, { signal: drawing.signal, environment: { drawCard } })
    await vi.waitFor(() => expect(drawCard).toHaveBeenCalled())
    drawing.abort()
    finish(png(9))
    await expect(drawn).rejects.toBeInstanceOf(TreeSnapshotCancelledError)
    urlsBalanced()
  })
})
