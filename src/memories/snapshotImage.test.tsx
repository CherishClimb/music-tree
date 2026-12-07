// @vitest-environment jsdom
// MT-E0 PNG pipeline: self-contained composition, failures, cancellation and
// cleanup. jsdom has no layout, SVG painting or canvas, so layout is stubbed
// and the rasterizer/asset loader are injected or driven with doubles. The
// real browser SVG/canvas export path needs separate browser evidence.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  assertPainted, composeSnapshotSvg, loadLocalAsset, localizeUrls, rasterizeWithCanvas, renderTreeSnapshotPng, renderTreeSubjectPngs,
  SNAPSHOT_IMAGE_HEIGHT, SNAPSHOT_IMAGE_WIDTH, SNAPSHOT_LAYOUT_WIDTH, SUBJECT_IMAGE_HEIGHT, SUBJECT_IMAGE_WIDTH, TreeSnapshotCancelledError, TreeSnapshotRenderError,
  type SnapshotImageEnvironment, type TemporaryUrls,
} from './snapshotImage'
import { SCENE_FIXTURES, SNAPSHOT_SENTINELS, snapshotData, syntheticRepository, validSnapshot } from './testing/snapshotFixtures'
import { captureTreeSnapshot, TreeSnapshotValidationError, type TreeSnapshot } from './treeSnapshot'

// Full tree captures are slow in jsdom, above all while other test files run.
vi.setConfig({ testTimeout: 30_000 })

const ASSET = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='
const PNG = () => new Blob([new Uint8Array([137, 80, 78, 71, 1])], { type: 'image/png' })
const LAYOUT_HEIGHT = SNAPSHOT_LAYOUT_WIDTH * 460 / 400

let created: string[]
let revoked: string[]
beforeEach(() => {
  created = []
  revoked = []
  let serial = 0
  URL.createObjectURL = vi.fn(() => { const url = `blob:snapshot-test-${++serial}`; created.push(url); return url })
  URL.revokeObjectURL = vi.fn((url: string) => { revoked.push(url) })
  // jsdom has no layout: the scene gets the capture size, every layer a box inside it.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-snapshot-scene')) return DOMRect.fromRect({ x: -100000, y: 0, width: SNAPSHOT_LAYOUT_WIDTH, height: LAYOUT_HEIGHT })
    if (this.matches('svg.music-tree, [data-snapshot-layer="backdrop"]')) return DOMRect.fromRect({ x: -100000, y: 0, width: SNAPSHOT_LAYOUT_WIDTH, height: LAYOUT_HEIGHT })
    return DOMRect.fromRect({ x: -100000 + 20, y: 30, width: 80, height: 80 })
  })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.head.innerHTML = ''; document.body.innerHTML = '' })

/** An environment whose rasterizer records the composed markup and makes one temporary URL. */
function fakeEnvironment(overrides: Partial<SnapshotImageEnvironment> = {}) {
  const markups: string[] = []
  const loadAsset = vi.fn(async () => ASSET)
  const rasterize = vi.fn(async (markup: string, _width: number, _height: number, _signal: AbortSignal | undefined, urls: TemporaryUrls) => {
    markups.push(markup)
    urls.create(new Blob([markup], { type: 'image/svg+xml' }))
    return PNG()
  })
  return { environment: { loadAsset, rasterize, ...overrides }, markups, loadAsset, rasterize }
}
const deferred = <T,>() => { let resolve!: (value: T) => void; let reject!: (error: unknown) => void; const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej }); return { promise, resolve, reject } }
const hosts = () => document.querySelectorAll('[data-tree-snapshot-host]').length
const parse = (markup: string) => new DOMParser().parseFromString(markup, 'image/svg+xml')

describe('composition', () => {
  it('produces one self-contained, well-formed SVG: backdrop, tree, embedded friends and avatar at their layout', async () => {
    const { environment, markups, loadAsset } = fakeEnvironment()
    const png = await renderTreeSnapshotPng(validSnapshot(), { environment })
    expect(png.type).toBe('image/png')
    expect(loadAsset).toHaveBeenCalledTimes(2)
    const markup = markups[0]
    const doc = parse(markup)
    expect(doc.querySelector('parsererror')).toBeNull()
    const root = doc.documentElement
    expect([root.localName, root.namespaceURI, root.getAttribute('width'), root.getAttribute('height')]).toEqual(['svg', 'http://www.w3.org/2000/svg', String(SNAPSHOT_IMAGE_WIDTH), String(SNAPSHOT_IMAGE_HEIGHT)])
    expect(root.getAttribute('viewBox')).toBe(`0 0 ${SNAPSHOT_LAYOUT_WIDTH} ${LAYOUT_HEIGHT}`)
    const layers = Array.from(root.children).map((child) => child.localName === 'g' ? child.firstElementChild!.getAttribute('viewBox') : child.localName)
    // defs, backdrop, tree, first friend, the arriving friend's halo just behind it, that friend, avatar: painting order.
    expect(layers).toEqual(['defs', '0 0 800 920', '0 0 400 460', 'image', 'ellipse', 'image', '0 0 96 96'])
    for (const image of root.querySelectorAll('image')) expect(image.getAttribute('href')).toBe(ASSET)
    expect(root.querySelector('svg[viewBox="0 0 400 460"]')!.getAttribute('x')).toBe('0')
    // Self-contained: no external, temporary or device references and no class-dependent styling.
    expect(markup).not.toMatch(/blob:|https?:\/\/(?!www\.w3\.org)|file:|\/artifacts\/|class="/)
    const ids = Array.from(root.querySelectorAll('[id]'), (element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const match of markup.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(match[1])
    for (const value of Object.values(SNAPSHOT_SENTINELS)) expect(markup).not.toContain(value)
    expect(hosts()).toBe(0)
  })

  it('inlines computed CSS and moves the tree root filter to a wrapper group', async () => {
    const style = document.createElement('style')
    style.textContent = '.music-tree { filter: drop-shadow(rgba(74, 115, 168, 0.22) 0px 18px 28px); } .leaf-twig { stroke: rgb(1, 2, 3); stroke-width: 1.5; } .tree-ground-shadow { fill: rgba(42, 65, 111, 0.24); }'
    document.head.append(style)
    const { environment, markups } = fakeEnvironment()
    await renderTreeSnapshotPng(validSnapshot(), { environment })
    const root = parse(markups[0]).documentElement
    const treeWrapper = root.children[2]
    expect(treeWrapper.getAttribute('style')).toBe('filter:drop-shadow(rgba(74, 115, 168, 0.22) 0px 18px 28px)')
    expect(treeWrapper.firstElementChild!.getAttribute('style') ?? '').not.toContain('filter')
    expect(root.querySelector('.leaf-twig')).toBeNull()
    expect(markups[0]).toContain('stroke:rgb(1, 2, 3)')
    expect(markups[0]).toContain('fill:rgba(42, 65, 111, 0.24)')
    // The tree's custom paint properties are not carried over; its own references remain local.
    expect(markups[0]).not.toContain('--mt-')
  })

  it('localizes absolute paint references and rejects references outside the image', () => {
    const ids = new Set(['tree-capture-1-leafGlow'])
    expect(localizeUrls('url("http://localhost:5173/app/#tree-capture-1-leafGlow") drop-shadow(0 0 5px #fff)', ids)).toBe('url(#tree-capture-1-leafGlow) drop-shadow(0 0 5px #fff)')
    expect(localizeUrls("url('#tree-capture-1-leafGlow')", ids)).toBe('url(#tree-capture-1-leafGlow)')
    expect(() => localizeUrls('url(#leafGlow)', ids)).toThrow(TreeSnapshotRenderError)
    expect(() => localizeUrls('url(https://example.test/paint.svg)', ids)).toThrow(TreeSnapshotRenderError)
  })

  it('a scene without layout is an error, not a blank image', () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(() => DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 }))
    const scene = document.createElement('div')
    expect(() => composeSnapshotSvg(scene, { prefix: 'x-', assets: new Map() })).toThrow(TreeSnapshotRenderError)
  })

  it('renders two captures with distinct namespaces', async () => {
    const { environment, markups } = fakeEnvironment()
    await renderTreeSnapshotPng(validSnapshot(), { environment })
    await renderTreeSnapshotPng(validSnapshot(), { environment })
    const prefix = (markup: string) => /id="(tree-capture-\d+-)trunkCrystal"/.exec(markup)![1]
    expect(prefix(markups[0])).not.toBe(prefix(markups[1]))
  })
})

describe('subject: the tree for a card that paints its own season', { timeout: 30_000 }, () => {
  const tree = (markup: string) => parse(markup).documentElement.querySelector('svg[viewBox="0 0 400 460"]')!
  const SHAPES = 'path, circle, rect, polygon'
  /** The artwork of one part of the tree, by path data and positions only. */
  const shapes = (root: Element) => Array.from(root.querySelectorAll(SHAPES), (element) => ['d', 'cx', 'cy', 'r', 'x', 'y', 'points', 'transform'].map((name) => element.getAttribute(name)).join('|'))
  const whole = async (snapshot: TreeSnapshot) => { const { environment, markups } = fakeEnvironment(); await renderTreeSnapshotPng(snapshot, { environment }); return markups[0] }

  it('keeps the same tree and friends without backdrop, winter sky, ground shadow, avatar badge or arrival glow; the snowman only in the winter picture', async () => {
    const full = await whole(validSnapshot())
    const { environment, rasterize } = fakeEnvironment()
    const pngs = await renderTreeSubjectPngs(validSnapshot(), { environment })
    const [plain, winter] = rasterize.mock.calls.map(([markup]) => markup)
    expect(rasterize).toHaveBeenCalledTimes(2)
    expect(pngs.plain).not.toBe(pngs.winter)
    for (const [markup, width, height] of rasterize.mock.calls) {
      expect([width, height]).toEqual([SUBJECT_IMAGE_WIDTH, SUBJECT_IMAGE_HEIGHT])
      const root = parse(markup).documentElement
      expect(Array.from(root.children).map((child) => child.localName === 'g' ? child.firstElementChild!.getAttribute('viewBox') : child.localName)).toEqual(['defs', '0 0 400 460', 'image', 'image'])
      expect(Array.from(tree(markup).children).filter((child) => child.localName === 'ellipse')).toHaveLength(0)
      const ids = Array.from(root.querySelectorAll('[id]'), (element) => element.id)
      for (const match of markup.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(match[1])
      expect(markup).not.toMatch(/blob:|https?:\/\/(?!www\.w3\.org)|class="/)
      for (const value of Object.values(SNAPSHOT_SENTINELS)) expect(markup).not.toContain(value)
    }
    // Only parts are left out; every remaining shape is the renderer's own, in its own order.
    const all = shapes(tree(full))
    const inOrder = (part: string[]) => { let at = 0; for (const shape of part) { at = all.indexOf(shape, at) + 1; if (at === 0) return false } return true }
    expect(shapes(tree(winter)).length).toBeLessThan(all.length)
    expect(inOrder(shapes(tree(winter)))).toBe(true)
    expect(inOrder(shapes(tree(plain)))).toBe(true)
    // The two pictures differ by the snowman and its snow only.
    const winterTree = tree(winter)
    const companions = winterTree.querySelectorAll('[data-winter-only]')
    expect(companions.length).toBeGreaterThan(0)
    for (const element of companions) element.remove()
    expect(shapes(tree(plain))).toEqual(shapes(winterTree))
    expect(full).not.toContain('data-winter-only')
    expect(hosts()).toBe(0)
    expect([...revoked].sort()).toEqual([...created].sort())
  })

  it('brings a young tree without visiting friends closer, with its foot in place', async () => {
    const boxOf = async (snapshot: TreeSnapshot) => {
      const { environment, rasterize } = fakeEnvironment()
      await renderTreeSubjectPngs(snapshot, { environment })
      return parse(rasterize.mock.calls[0][0]).documentElement.getAttribute('viewBox')!.split(' ').map(Number)
    }
    const { repository } = syntheticRepository(SCENE_FIXTURES['stage-1-normal'])
    const young = captureTreeSnapshot({ kind: 'guest', status: 'ready' }, repository, { timeZone: 'UTC' })
    const [x, y, width, height] = await boxOf(young)
    expect(width).toBeLessThan(SNAPSHOT_LAYOUT_WIDTH)
    expect(width / height).toBeCloseTo(SNAPSHOT_LAYOUT_WIDTH / LAYOUT_HEIGHT, 3)
    expect((SNAPSHOT_LAYOUT_WIDTH / 2 - x) / width).toBeCloseTo(0.5, 3)
    expect((LAYOUT_HEIGHT * 424 / 460 - y) / height).toBeCloseTo(424 / 460, 3)
    expect(await boxOf(validSnapshot())).toEqual([0, 0, SNAPSHOT_LAYOUT_WIDTH, LAYOUT_HEIGHT])
  })
})

describe('failures produce no partial success and always clean up', () => {
  const expectCleanedUp = () => {
    expect(hosts()).toBe(0)
    expect([...revoked].sort()).toEqual([...created].sort())
  }

  it('rejects an invalid snapshot before rendering anything', async () => {
    const { environment, rasterize } = fakeEnvironment()
    const invalid = { ...snapshotData(), version: 99 } as unknown as TreeSnapshot
    await expect(renderTreeSnapshotPng(invalid, { environment })).rejects.toThrow(TreeSnapshotValidationError)
    expect(rasterize).not.toHaveBeenCalled()
    expectCleanedUp()
  })

  it.each([
    ['a failed artwork load', { loadAsset: vi.fn(async () => { throw new Error('404') }) }],
    ['a failed rasterization', { rasterize: vi.fn(async (_m: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => { urls.create(new Blob(['x'])); throw new Error('decode') }) }],
    ['an empty PNG', { rasterize: vi.fn(async () => new Blob([], { type: 'image/png' })) }],
    ['a non-PNG result', { rasterize: vi.fn(async () => new Blob(['x'], { type: 'image/jpeg' })) }],
  ] as const)('%s rejects with TreeSnapshotRenderError', async (_label, overrides) => {
    const { environment } = fakeEnvironment(overrides as Partial<SnapshotImageEnvironment>)
    await expect(renderTreeSnapshotPng(validSnapshot(), { environment })).rejects.toThrow(TreeSnapshotRenderError)
    expectCleanedUp()
  })

  it('cleans up after success', async () => {
    const { environment } = fakeEnvironment()
    await renderTreeSnapshotPng(validSnapshot(), { environment })
    expect(created).toHaveLength(1)
    expectCleanedUp()
  })

  it('a missing layout rejects', async () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(() => DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 }))
    const { environment, rasterize } = fakeEnvironment()
    await expect(renderTreeSnapshotPng(validSnapshot(), { environment })).rejects.toThrow('no layout')
    expect(rasterize).not.toHaveBeenCalled()
    expectCleanedUp()
  })
})

describe('cancellation', () => {
  it('an already aborted signal renders nothing', async () => {
    const controller = new AbortController()
    controller.abort()
    const { environment, loadAsset } = fakeEnvironment()
    await expect(renderTreeSnapshotPng(validSnapshot(), { environment, signal: controller.signal })).rejects.toThrow(TreeSnapshotCancelledError)
    expect(loadAsset).not.toHaveBeenCalled()
    expect(hosts()).toBe(0)
  })

  it('aborting while artwork loads rejects promptly and removes the offscreen scene', async () => {
    const pending = deferred<string>()
    const controller = new AbortController()
    const { environment, rasterize } = fakeEnvironment({ loadAsset: vi.fn(() => pending.promise) })
    const result = renderTreeSnapshotPng(validSnapshot(), { environment, signal: controller.signal })
    await vi.waitFor(() => expect(environment.loadAsset).toHaveBeenCalled())
    expect(hosts()).toBe(1)
    controller.abort()
    await expect(result).rejects.toThrow(TreeSnapshotCancelledError)
    expect(hosts()).toBe(0)
    pending.resolve(ASSET)
    await Promise.resolve()
    expect(rasterize).not.toHaveBeenCalled()
  })

  it('aborting during rasterization discards the late PNG and revokes its temporary URL', async () => {
    const pending = deferred<Blob>()
    const controller = new AbortController()
    const rasterize = vi.fn((markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => { urls.create(new Blob([markup])); return pending.promise })
    const { environment } = fakeEnvironment({ rasterize })
    const result = renderTreeSnapshotPng(validSnapshot(), { environment, signal: controller.signal })
    await vi.waitFor(() => expect(rasterize).toHaveBeenCalled())
    controller.abort()
    await expect(result).rejects.toThrow(TreeSnapshotCancelledError)
    pending.resolve(PNG())
    expect(created).toHaveLength(1)
    expect(revoked).toEqual(created)
    expect(hosts()).toBe(0)
  })
})

describe('default browser rasterizer and asset loader (with doubles)', () => {
  type Listener = (() => void) | null
  function stubImage(outcome: 'load' | 'error', size = { width: 800, height: 920 }) {
    const images: { src: string }[] = []
    class FakeImage {
      onload: Listener = null
      onerror: Listener = null
      naturalWidth = 0
      naturalHeight = 0
      private current = ''
      constructor() { images.push(this) }
      get src() { return this.current }
      set src(value: string) {
        this.current = value
        queueMicrotask(() => {
          if (outcome === 'load') { this.naturalWidth = size.width; this.naturalHeight = size.height; this.onload?.() } else this.onerror?.()
        })
      }
      removeAttribute(name: string) { if (name === 'src') this.current = '' }
    }
    vi.stubGlobal('Image', FakeImage)
    return images
  }
  function stubCanvas({ pixels = new Uint8ClampedArray([10, 20, 30, 255, 200, 210, 220, 255]), blob = PNG() as Blob | null, context = true } = {}) {
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context ? { drawImage, getImageData: () => ({ data: pixels }) } : null) as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback: BlobCallback) { queueMicrotask(() => callback(blob)) })
    return { drawImage }
  }
  const urls = (): TemporaryUrls => ({ create: (blob) => URL.createObjectURL(blob) })

  it('draws the SVG once at the output size and encodes PNG', async () => {
    const images = stubImage('load')
    const { drawImage } = stubCanvas()
    const png = await rasterizeWithCanvas('<svg xmlns="http://www.w3.org/2000/svg"/>', 800, 920, undefined, urls())
    expect(png.type).toBe('image/png')
    expect(drawImage).toHaveBeenCalledWith(images[0], 0, 0, 800, 920)
    expect(images[0].src).toBe('')
  })

  it.each([
    ['an image that fails to load', () => { stubImage('error'); stubCanvas() }, 'could not be drawn'],
    ['an image without size', () => { stubImage('load', { width: 0, height: 0 }); stubCanvas() }, 'could not be drawn'],
    ['no 2D context', () => { stubImage('load'); stubCanvas({ context: false }) }, 'not available'],
    ['a blank canvas', () => { stubImage('load'); stubCanvas({ pixels: new Uint8ClampedArray(16) }) }, 'blank'],
    ['a single-colour canvas', () => { stubImage('load'); stubCanvas({ pixels: new Uint8ClampedArray([9, 9, 9, 255, 9, 9, 9, 255]) }) }, 'blank'],
    ['an empty encoding', () => { stubImage('load'); stubCanvas({ blob: null }) }, 'empty'],
  ])('%s is an error', async (_label, arrange, message) => {
    arrange()
    await expect(rasterizeWithCanvas('<svg xmlns="http://www.w3.org/2000/svg"/>', 800, 920, undefined, urls())).rejects.toThrow(message)
  })

  it('through the full pipeline, the composed SVG URL is revoked on success and failure', async () => {
    stubImage('load')
    stubCanvas()
    await renderTreeSnapshotPng(validSnapshot(), { environment: { loadAsset: async () => ASSET } })
    stubCanvas({ pixels: new Uint8ClampedArray(8) })
    await expect(renderTreeSnapshotPng(validSnapshot(), { environment: { loadAsset: async () => ASSET } })).rejects.toThrow('blank')
    expect(created).toHaveLength(2)
    expect(revoked).toEqual(created)
    expect(hosts()).toBe(0)
  })

  it('assertPainted accepts varied opaque pixels only', () => {
    expect(() => assertPainted(new Uint8ClampedArray([0, 0, 0, 0, 1, 2, 3, 255]))).not.toThrow()
    expect(() => assertPainted(new Uint8ClampedArray([5, 5, 5, 0, 6, 6, 6, 0]))).toThrow('blank')
  })

  it('embeds local artwork only', async () => {
    expect(await loadLocalAsset(ASSET, undefined)).toBe(ASSET)
    await expect(loadLocalAsset('data:text/html;base64,PGI+', undefined)).rejects.toThrow('unsupported')
    // A Response-like double keeps the Blob in jsdom's realm (FileReader is jsdom's).
    const response = (status: number, body: string, type: string) => ({ ok: status >= 200 && status < 300, status, blob: async () => new Blob([body], { type }) })
    const fetchSpy = vi.fn(async () => response(200, '<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml'))
    vi.stubGlobal('fetch', fetchSpy)
    await expect(loadLocalAsset('https://example.test/creature.svg', undefined)).rejects.toThrow('local')
    expect(fetchSpy).not.toHaveBeenCalled()
    const local = await loadLocalAsset(new URL('/artifacts/creatures/current/chordling.svg', window.location.href).href, undefined)
    expect(local).toMatch(/^data:image\/svg\+xml;base64,/)
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/artifacts/creatures/current/chordling.svg'), expect.objectContaining({ credentials: 'same-origin' }))
    fetchSpy.mockImplementationOnce(async () => response(404, 'missing', 'text/plain'))
    await expect(loadLocalAsset(new URL('/missing.svg', window.location.href).href, undefined)).rejects.toThrow('404')
    fetchSpy.mockImplementationOnce(async () => response(200, '<html>', 'text/html'))
    await expect(loadLocalAsset(new URL('/page.html', window.location.href).href, undefined)).rejects.toThrow('unsupported')
  })
})
