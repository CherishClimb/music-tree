// @vitest-environment jsdom
// MT-E1.1: card markup and composition with browser doubles (jsdom has no
// canvas). The real browser path is covered by the task's headless-Chrome
// evidence. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TreeSnapshotCancelledError, SNAPSHOT_IMAGE_HEIGHT, SNAPSHOT_IMAGE_WIDTH, type TemporaryUrls } from '../snapshotImage'
import { composePostcardPng, composePostcardSvg, PostcardRenderError } from './composePostcard'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_KINDS, designReducer, INITIAL_DESIGN, PHOTO, TREATMENT_PAINT, TREATMENTS, type PostcardDesign,
} from './postcardDesign'
import { readBlobAsDataUrl } from './postcardEnvironment'

const PHOTO_DATA = 'data:image/png;base64,iVBORw0KGgo='
const photoBlob = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' })
const pngResult = () => new Blob([new Uint8Array([137, 80, 78, 71, 1])], { type: 'image/png' })
const parse = (markup: string) => new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
const design = (...actions: Parameters<typeof designReducer>[1][]) => actions.reduce(designReducer, INITIAL_DESIGN)
const busy = (): PostcardDesign => design(
  { type: 'treatment', treatment: 'night' },
  ...DECORATION_KINDS.map((kind) => ({ type: 'add' as const, kind })),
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
  it('places the captured photo once, unscaled and unaltered, inside a portrait card', () => {
    const svg = parse(composePostcardSvg(INITIAL_DESIGN, PHOTO_DATA))
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`)
    expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual([String(CARD_WIDTH), String(CARD_HEIGHT)])
    expect(CARD_HEIGHT).toBeGreaterThan(CARD_WIDTH)
    const images = svg.querySelectorAll('image')
    expect(images).toHaveLength(1)
    expect(images[0].getAttribute('href')).toBe(PHOTO_DATA)
    expect([images[0].getAttribute('x'), images[0].getAttribute('y'), images[0].getAttribute('width'), images[0].getAttribute('height')])
      .toEqual([PHOTO.x, PHOTO.y, SNAPSHOT_IMAGE_WIDTH, SNAPSHOT_IMAGE_HEIGHT].map(String))
    // Nothing is drawn over the photo except the frame line and the child's own stickers.
    expect(images[0].getAttribute('style')).toBeNull()
    expect(images[0].getAttribute('filter')).toBeNull()
    expect(images[0].getAttribute('opacity')).toBeNull()
  })

  it('draws three distinct treatments around the photo, never on it', () => {
    const paints = new Set<string>()
    for (const treatment of TREATMENTS) {
      const svg = parse(composePostcardSvg(design({ type: 'treatment', treatment }), PHOTO_DATA))
      expect(svg.getAttribute('data-treatment')).toBe(treatment)
      const stops = Array.from(svg.querySelectorAll('linearGradient stop'), (stop) => stop.getAttribute('stop-color'))
      expect(stops).toEqual([...TREATMENT_PAINT[treatment].background])
      paints.add(stops.join())
      const layers = Array.from(svg.children).filter((child) => child.hasAttribute('data-postcard-layer')).map((child) => child.getAttribute('data-postcard-layer'))
      expect(layers).toEqual(['scenery', 'photo', 'message', 'footer', 'decorations'])
      // Scenery paints sit in their own layer below the photo.
      expect(svg.querySelector('[data-postcard-layer="scenery"] image')).toBeNull()
    }
    expect(paints.size).toBe(3)
  })

  it('renders the message as escaped plain text and inserts no names', () => {
    const hostile = '<img src=x onerror=alert(1)> & <b>bold</b>'
    const markup = composePostcardSvg(design({ type: 'message', message: hostile }), PHOTO_DATA)
    const svg = parse(markup)
    expect(svg.querySelectorAll('img, b, script, foreignObject')).toHaveLength(0)
    expect(Array.from(svg.querySelectorAll('[data-postcard-layer="message"] text'), (text) => text.textContent).join(' ')).toBe(hostile)
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    // Only the fixed footer appears without a message.
    const empty = parse(composePostcardSvg(INITIAL_DESIGN, PHOTO_DATA))
    expect(empty.querySelectorAll('[data-postcard-layer="message"] text')).toHaveLength(0)
    expect(empty.querySelector('[data-postcard-layer="footer"]')?.textContent).toBe('MUSIC TREE')
  })

  it('draws every decoration on top, inside the card, with no interactive markup', () => {
    const value = busy()
    const svg = parse(composePostcardSvg(value, PHOTO_DATA))
    const stickers = svg.querySelectorAll('[data-postcard-layer="decorations"] > [data-decoration-kind]')
    expect(Array.from(stickers, (item) => item.getAttribute('data-decoration-kind'))).toEqual([...DECORATION_KINDS])
    expect(svg.querySelectorAll('[role], [tabindex], [data-selected]')).toHaveLength(0)
    for (const item of value.decorations) {
      expect(item.x).toBeGreaterThan(0)
      expect(item.x).toBeLessThan(CARD_WIDTH)
      expect(item.y).toBeLessThan(CARD_HEIGHT)
    }
  })

  it('is self-contained: every paint reference is local and the only image is the embedded photo', () => {
    const markup = composePostcardSvg(busy(), PHOTO_DATA)
    expect(markup).not.toMatch(/blob:|https?:\/\/(?!www\.w3\.org)/)
    const svg = parse(markup)
    const ids = new Set(Array.from(svg.querySelectorAll('[id]'), (element) => element.id))
    expect(ids.size).toBe(svg.querySelectorAll('[id]').length)
    for (const match of markup.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(match[1])).toBe(true)
    // Two cards never share paint IDs.
    const other = parse(composePostcardSvg(busy(), PHOTO_DATA))
    for (const element of other.querySelectorAll('[id]')) expect(ids.has(element.id)).toBe(false)
  })

  it('rejects a photo that is not an embedded PNG', () => {
    for (const href of ['blob:http://localhost/x', 'https://example.test/tree.png', 'data:image/svg+xml;base64,PHN2Zz4=', '']) {
      expect(() => composePostcardSvg(INITIAL_DESIGN, href)).toThrow(PostcardRenderError)
    }
  })
})

describe('composePostcardPng', () => {
  const rasterizer = (result: () => Promise<Blob>) => vi.fn((markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => {
    urls.create(new Blob([markup], { type: 'image/svg+xml' }))
    return result()
  })

  it('embeds the frozen photo, rasterizes the card once at 1000 × 1400 and revokes every temporary URL', async () => {
    const rasterize = rasterizer(async () => pngResult())
    const png = await composePostcardPng(busy(), photoBlob(), { environment: { rasterize } })
    expect(png.type).toBe('image/png')
    expect(rasterize).toHaveBeenCalledTimes(1)
    const [markup, width, height] = rasterize.mock.calls[0]
    expect([width, height]).toEqual([CARD_WIDTH, CARD_HEIGHT])
    expect(markup).toContain('href="data:image/png;base64,')
    expect(markup).toContain('Happy winter from my Music Tree!')
    urlsBalanced()
  })

  it('reads the photo with the real FileReader path', async () => {
    const data = await readBlobAsDataUrl(photoBlob(), undefined)
    expect(data).toMatch(/^data:image\/png;base64,/)
  })

  it('fails without a partial result on a missing photo, a failed or empty raster, and still revokes URLs', async () => {
    await expect(composePostcardPng(INITIAL_DESIGN, new Blob([], { type: 'image/png' }), { environment: { rasterize: rasterizer(async () => pngResult()) } })).rejects.toBeInstanceOf(PostcardRenderError)
    await expect(composePostcardPng(INITIAL_DESIGN, new Blob(['x'], { type: 'text/plain' }), { environment: { rasterize: rasterizer(async () => pngResult()) } })).rejects.toBeInstanceOf(PostcardRenderError)
    await expect(composePostcardPng(INITIAL_DESIGN, photoBlob(), { environment: { rasterize: rasterizer(async () => { throw new Error('draw failed') }) } })).rejects.toBeInstanceOf(PostcardRenderError)
    await expect(composePostcardPng(INITIAL_DESIGN, photoBlob(), { environment: { rasterize: rasterizer(async () => new Blob([], { type: 'image/png' })) } })).rejects.toBeInstanceOf(PostcardRenderError)
    await expect(composePostcardPng(INITIAL_DESIGN, photoBlob(), { environment: { readAsDataUrl: async () => 'blob:nope', rasterize: rasterizer(async () => pngResult()) } })).rejects.toBeInstanceOf(PostcardRenderError)
    urlsBalanced()
  })

  it('cancels before starting, while reading and while rasterizing, delivering nothing', async () => {
    const before = new AbortController()
    before.abort()
    await expect(composePostcardPng(INITIAL_DESIGN, photoBlob(), { signal: before.signal })).rejects.toBeInstanceOf(TreeSnapshotCancelledError)

    const reading = new AbortController()
    const read = composePostcardPng(INITIAL_DESIGN, photoBlob(), { signal: reading.signal, environment: { readAsDataUrl: () => new Promise(() => {}) } })
    reading.abort()
    await expect(read).rejects.toBeInstanceOf(TreeSnapshotCancelledError)

    const drawing = new AbortController()
    let finish: (blob: Blob) => void = () => {}
    const rasterize = rasterizer(() => new Promise<Blob>((resolve) => { finish = resolve }))
    const drawn = composePostcardPng(INITIAL_DESIGN, photoBlob(), { signal: drawing.signal, environment: { rasterize } })
    await vi.waitFor(() => expect(rasterize).toHaveBeenCalled())
    drawing.abort()
    finish(pngResult())
    await expect(drawn).rejects.toBeInstanceOf(TreeSnapshotCancelledError)
    urlsBalanced()
  })
})
