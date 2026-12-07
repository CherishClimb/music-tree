// MT-E0: the snapshot's PNG, generated in memory from the static SnapshotScene.
//
// The scene is rendered offscreen at the live child scene's widest tree size,
// so the existing placement CSS lays it out exactly as on a desktop screen.
// Every layer is then made self-contained: computed CSS (including SVG paint
// custom properties) is inlined, paint references are localized and verified,
// and creature artwork is embedded as data. The composed SVG is rasterized once
// on a canvas. Nothing is stored, cached or sent anywhere; every temporary
// object URL, React root and DOM node is released on success, failure and
// cancellation.
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { SnapshotScene } from './SnapshotScene'
import { validateTreeSnapshot, type TreeSnapshot } from './treeSnapshot'

/** Output size: a fixed portrait PNG (an E0 implementation detail, not a postcard format). */
export const SNAPSHOT_IMAGE_WIDTH = 800
export const SNAPSHOT_IMAGE_HEIGHT = 920
/** index.css: `.child-tree-scene .music-tree { width: min(100%, 620px) }`, the live desktop tree. */
export const SNAPSHOT_LAYOUT_WIDTH = 620

/** The tree on its own (renderTreeSubjectPngs): the same proportions, sized for a 1000-unit-wide card. */
export const SUBJECT_IMAGE_WIDTH = 1000
export const SUBJECT_IMAGE_HEIGHT = 1150

const SVG_NS = 'http://www.w3.org/2000/svg'

/** .creature-arrival::before in creatures.css (a drift test compares them). */
export const ARRIVAL_HALO = {
  inset: { top: 0.03, right: -0.03, bottom: 0.18, left: -0.03 },
  stops: [
    { offset: 0, color: '#fffaf6', opacity: 0xc9 / 255 },
    { offset: 0.55, color: '#dce9fc', opacity: 0x61 / 255 },
    { offset: 0.72, color: '#dce9fc', opacity: 0 },
  ],
} as const

export class TreeSnapshotRenderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) { super(message, options); this.name = 'TreeSnapshotRenderError' }
}
export class TreeSnapshotCancelledError extends Error {
  constructor() { super('The Music Tree snapshot was cancelled.'); this.name = 'TreeSnapshotCancelledError' }
}

export type SnapshotImageEnvironment = {
  document: Document
  /** Returns a data: URL for a local artwork URL. */
  loadAsset: (url: string, signal: AbortSignal | undefined) => Promise<string>
  /** Rasterizes a self-contained SVG document to a PNG Blob. */
  rasterize: (svgMarkup: string, width: number, height: number, signal: AbortSignal | undefined, temporaryUrls: TemporaryUrls) => Promise<Blob>
}

/** Object URLs created during one render; all are revoked when it ends. */
export type TemporaryUrls = { create: (blob: Blob) => string }

export type RenderTreeSnapshotPngOptions = {
  signal?: AbortSignal
  environment?: Partial<SnapshotImageEnvironment>
}

let renderSerial = 0

export function throwIfCancelled(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw new TreeSnapshotCancelledError()
}

/** Settles with the promise, or rejects as soon as the signal aborts. */
export function untilCancelled<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise
  throwIfCancelled(signal)
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new TreeSnapshotCancelledError())
    signal.addEventListener('abort', abort, { once: true })
    promise.then(
      (value) => { signal.removeEventListener('abort', abort); resolve(value) },
      (error: unknown) => { signal.removeEventListener('abort', abort); reject(error) },
    )
  })
}

/**
 * Renders one snapshot to a PNG Blob. The snapshot is revalidated first, so
 * only well-formed historical data is drawn. Rejects with
 * TreeSnapshotCancelledError when the signal aborts, and with
 * TreeSnapshotRenderError when any layer, asset or rasterization step fails:
 * there is no partial or blank success and no fallback tree.
 */
export async function renderTreeSnapshotPng(snapshot: TreeSnapshot, options: RenderTreeSnapshotPngOptions = {}): Promise<Blob> {
  return renderSnapshot(snapshot, options, (scene, parts, rasterize) => rasterize(composeSnapshotSvg(scene, parts), SNAPSHOT_IMAGE_WIDTH, SNAPSHOT_IMAGE_HEIGHT))
}

/**
 * The same captured tree, leaves, flowers, fruits, child and visiting friends
 * on a transparent ground, for a card that paints its own season. `plain`
 * leaves out the winter-only companions (snowman, snow mound); `winter` keeps
 * them. Both come from one rendered scene.
 */
export async function renderTreeSubjectPngs(snapshot: TreeSnapshot, options: RenderTreeSnapshotPngOptions = {}): Promise<{ plain: Blob; winter: Blob }> {
  return renderSnapshot(snapshot, options, async (scene, parts, rasterize) => {
    scene.dataset.subject = ''
    const markup = composeSubjectSvgs(scene, { ...parts, zoom: subjectZoom(snapshot) })
    const plain = await rasterize(markup.plain, SUBJECT_IMAGE_WIDTH, SUBJECT_IMAGE_HEIGHT)
    return { plain, winter: markup.winter === markup.plain ? plain : await rasterize(markup.winter, SUBJECT_IMAGE_WIDTH, SUBJECT_IMAGE_HEIGHT) }
  })
}

type SceneParts = { prefix: string; assets: ReadonlyMap<string, string> }
type Rasterize = (markup: string, width: number, height: number) => Promise<Blob>

async function renderSnapshot<Result>(snapshot: TreeSnapshot, options: RenderTreeSnapshotPngOptions, draw: (scene: HTMLElement, parts: SceneParts, rasterize: Rasterize) => Promise<Result>): Promise<Result> {
  const { signal } = options
  const checked = validateTreeSnapshot(snapshot)
  const environment: SnapshotImageEnvironment = {
    document: options.environment?.document ?? document,
    loadAsset: options.environment?.loadAsset ?? loadLocalAsset,
    rasterize: options.environment?.rasterize ?? rasterizeWithCanvas,
  }
  const doc = environment.document
  const urls: string[] = []
  const temporaryUrls: TemporaryUrls = { create: (blob) => { const url = URL.createObjectURL(blob); urls.push(url); return url } }
  let host: HTMLDivElement | null = null
  let root: Root | null = null
  try {
    throwIfCancelled(signal)
    // Leave the caller's event or effect before rendering synchronously.
    await untilCancelled(Promise.resolve(), signal)
    host = doc.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    host.setAttribute('data-tree-snapshot-host', '')
    host.inert = true
    Object.assign(host.style, { position: 'fixed', left: '-100000px', top: '0', width: `${SNAPSHOT_LAYOUT_WIDTH}px`, pointerEvents: 'none', zIndex: '-1' })
    doc.body.append(host)
    const prefix = `tree-capture-${++renderSerial}-`
    const sceneRoot = createRoot(host)
    root = sceneRoot
    flushSync(() => sceneRoot.render(createElement(SnapshotScene, { snapshot: checked, idPrefix: prefix })))
    await untilCancelled(doc.fonts?.ready ?? Promise.resolve(), signal)
    const scene = host.querySelector<HTMLElement>('[data-snapshot-scene]')
    if (!scene) throw new TreeSnapshotRenderError('The snapshot scene did not render.')
    const assets = new Map<string, string>()
    for (const image of scene.querySelectorAll<HTMLImageElement>('.creature-visitor img')) {
      const source = image.getAttribute('src') ?? ''
      if (!assets.has(source)) assets.set(source, await untilCancelled(environment.loadAsset(new URL(source, doc.baseURI).href, signal), signal))
    }
    throwIfCancelled(signal)
    return await draw(scene, { prefix, assets }, async (markup, width, height) => {
      const png = await untilCancelled(environment.rasterize(markup, width, height, signal, temporaryUrls), signal)
      throwIfCancelled(signal)
      if (!(png instanceof Blob) || png.size === 0 || png.type !== 'image/png') throw new TreeSnapshotRenderError('The snapshot image is empty.')
      return png
    })
  } catch (error) {
    if (error instanceof TreeSnapshotCancelledError || error instanceof TreeSnapshotRenderError) throw error
    if (signal?.aborted) throw new TreeSnapshotCancelledError()
    throw new TreeSnapshotRenderError('The Music Tree snapshot image could not be created.', { cause: error })
  } finally {
    for (const url of urls) URL.revokeObjectURL(url)
    root?.unmount()
    host?.remove()
  }
}

// ---------------------------------------------------------------------------
// Self-contained composition
// ---------------------------------------------------------------------------

type Rect = { x: number; y: number; width: number; height: number }
const round = (value: number) => +value.toFixed(3)

/**
 * Builds one self-contained SVG document from the rendered scene: backdrop,
 * tree, visiting friends (their artwork embedded as data) and avatar, at
 * their laid-out positions. Throws if the scene has no layout or a paint
 * reference cannot be resolved inside the document.
 */
export function composeSnapshotSvg(scene: HTMLElement, parts: SceneParts): string {
  return new XMLSerializer().serializeToString(composeScene(scene, parts))
}

/**
 * The live renderer's own winter setting: its sky and snow banks, sparkles,
 * and the top-level auras and flat ground shadow. Everything else is the tree.
 */
const TREE_SETTING = '.storybook-winter-background, .winter-sparkles, :scope > ellipse'
const WINTER_COMPANIONS = '.snow-buddy, .snow-hide'
/** Young trees fill little of the frame; they come closer unless a visiting friend could be cut off. */
const YOUNG_TREE_ZOOM: Partial<Record<number, number>> = { 1: 1.32, 2: 1.16 }
const subjectZoom = (snapshot: TreeSnapshot) => snapshot.creatures.visitors.length === 0 ? YOUNG_TREE_ZOOM[snapshot.tree.stage] ?? 1 : 1

export function composeSubjectSvgs(scene: HTMLElement, { zoom = 1, ...parts }: SceneParts & { zoom?: number }): { plain: string; winter: string } {
  const composite = composeScene(scene, parts, true)
  composite.setAttribute('width', String(SUBJECT_IMAGE_WIDTH))
  composite.setAttribute('height', String(SUBJECT_IMAGE_HEIGHT))
  if (zoom > 1) {
    // Closer around the foot of the trunk (200, 424 in the tree's 400 x 460 units), which stays in place.
    const [, , width, height] = composite.getAttribute('viewBox')!.split(' ').map(Number)
    composite.setAttribute('viewBox', [width * 0.5 * (1 - 1 / zoom), height * 424 / 460 * (1 - 1 / zoom), width / zoom, height / zoom].map(round).join(' '))
  }
  const serializer = new XMLSerializer()
  const winter = serializer.serializeToString(composite)
  const companions = composite.querySelectorAll('[data-winter-only]')
  if (companions.length === 0) return { plain: winter, winter }
  for (const element of companions) element.remove()
  return { plain: serializer.serializeToString(composite), winter }
}

function composeScene(scene: HTMLElement, { prefix, assets }: SceneParts, subjectOnly = false): SVGSVGElement {
  const doc = scene.ownerDocument
  const sceneRect = scene.getBoundingClientRect()
  if (!(sceneRect.width > 0 && sceneRect.height > 0)) throw new TreeSnapshotRenderError('The snapshot scene has no layout.')
  const relative = (element: Element): Rect => {
    const rect = element.getBoundingClientRect()
    if (!(rect.width > 0 && rect.height > 0)) throw new TreeSnapshotRenderError('A snapshot layer has no layout.')
    return { x: round(rect.left - sceneRect.left), y: round(rect.top - sceneRect.top), width: round(rect.width), height: round(rect.height) }
  }
  const backdrop = scene.querySelector<SVGSVGElement>('[data-snapshot-layer="backdrop"]')
  const tree = scene.querySelector<SVGSVGElement>('[data-snapshot-layer="world"] svg.music-tree')
  const avatar = scene.querySelector<SVGSVGElement>('[data-snapshot-layer="avatar"] svg')
  if (!backdrop || !tree || !avatar) throw new TreeSnapshotRenderError('A snapshot layer is missing.')

  const composite = doc.createElementNS(SVG_NS, 'svg')
  composite.setAttribute('width', String(SNAPSHOT_IMAGE_WIDTH))
  composite.setAttribute('height', String(SNAPSHOT_IMAGE_HEIGHT))
  composite.setAttribute('viewBox', `0 0 ${round(sceneRect.width)} ${round(sceneRect.height)}`)
  composite.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  const defs = doc.createElementNS(SVG_NS, 'defs')
  composite.append(defs)

  if (!subjectOnly) composite.append(styledLayer(backdrop, relative(backdrop)))
  composite.append(styledLayer(tree, relative(tree), subjectOnly))
  let halo = 0
  for (const visitor of scene.querySelectorAll<HTMLElement>('[data-snapshot-layer="world"] .creature-visitor')) {
    const image = visitor.querySelector('img')
    const data = assets.get(image?.getAttribute('src') ?? '')
    if (!image || !data) throw new TreeSnapshotRenderError('A visiting friend\'s artwork is missing.')
    if (!subjectOnly && visitor.dataset.arriving === 'true') composite.append(arrivalHalo(doc, defs, `${prefix}arrival-halo-${++halo}`, relative(visitor)))
    const rect = relative(image)
    const element = doc.createElementNS(SVG_NS, 'image')
    element.setAttribute('href', data)
    element.setAttribute('x', String(rect.x)); element.setAttribute('y', String(rect.y))
    element.setAttribute('width', String(rect.width)); element.setAttribute('height', String(rect.height))
    element.setAttribute('preserveAspectRatio', 'xMidYMid meet')
    composite.append(element)
  }
  if (!subjectOnly) composite.append(styledLayer(avatar, relative(avatar)))

  // Every url(#…) must name an element inside this one document.
  const ids = new Set(Array.from(composite.querySelectorAll('[id]'), (element) => element.id))
  if (ids.size !== composite.querySelectorAll('[id]').length) throw new TreeSnapshotRenderError('The snapshot image has duplicate IDs.')
  for (const element of composite.querySelectorAll('*')) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name === 'href') continue
      if (attribute.value.includes('url(')) element.setAttribute(attribute.name, localizeUrls(attribute.value, ids))
    }
  }
  return composite
}

function arrivalHalo(doc: Document, defs: SVGDefsElement, id: string, box: Rect) {
  const { inset, stops } = ARRIVAL_HALO
  const x = box.x + inset.left * box.width
  const y = box.y + inset.top * box.height
  const width = box.width * (1 - inset.left - inset.right)
  const height = box.height * (1 - inset.top - inset.bottom)
  const gradient = doc.createElementNS(SVG_NS, 'radialGradient')
  gradient.setAttribute('id', id)
  gradient.setAttribute('gradientUnits', 'userSpaceOnUse')
  gradient.setAttribute('cx', String(round(x + width / 2)))
  gradient.setAttribute('cy', String(round(y + height / 2)))
  gradient.setAttribute('r', String(round(Math.hypot(width / 2, height / 2))))
  for (const stop of stops) {
    const element = doc.createElementNS(SVG_NS, 'stop')
    element.setAttribute('offset', String(stop.offset))
    element.setAttribute('stop-color', stop.color)
    element.setAttribute('stop-opacity', String(round(stop.opacity)))
    gradient.append(element)
  }
  defs.append(gradient)
  const ellipse = doc.createElementNS(SVG_NS, 'ellipse')
  ellipse.setAttribute('cx', String(round(x + width / 2))); ellipse.setAttribute('cy', String(round(y + height / 2)))
  ellipse.setAttribute('rx', String(round(width / 2))); ellipse.setAttribute('ry', String(round(height / 2)))
  ellipse.setAttribute('fill', `url(#${id})`)
  return ellipse
}

/** Inherited SVG properties: written where they differ from the parent. */
const INHERITED = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'paint-order', 'visibility', 'font-family', 'font-size', 'font-style',
  'font-weight', 'letter-spacing', 'text-anchor', 'dominant-baseline'] as const
/** Non-inherited properties: written where they differ from their initial value. */
const OWN: Record<string, string> = { opacity: '1', filter: 'none', 'clip-path': 'none', mask: 'none', 'mix-blend-mode': 'normal', 'stop-opacity': '1' }
const LAYER_ATTRIBUTES_TO_DROP = ['class', 'style', 'role', 'tabindex', 'focusable', 'aria-label', 'aria-hidden', 'data-snapshot-layer']

/**
 * A layer's clone with its computed CSS written inline, placed at its
 * laid-out rectangle. The root's own filter/opacity (for example the tree's
 * drop shadow) moves to a wrapper group, which SVG applies like CSS does.
 */
function styledLayer(source: SVGSVGElement, rect: Rect, subjectOnly = false): SVGGElement {
  const doc = source.ownerDocument
  const view = doc.defaultView
  if (!view) throw new TreeSnapshotRenderError('The snapshot scene is not attached to a window.')
  const clone = source.cloneNode(true) as SVGSVGElement
  // The clone still has its classes here; the walk below needs both trees in step, so the setting goes afterwards.
  const setting = subjectOnly ? Array.from(clone.querySelectorAll(TREE_SETTING)) : []
  if (subjectOnly) for (const element of clone.querySelectorAll(WINTER_COMPANIONS)) element.setAttribute('data-winter-only', '')
  const computed = (element: Element) => view.getComputedStyle(element)
  const walk = (original: Element, copy: Element, parent: CSSStyleDeclaration | null) => {
    const style = computed(original)
    const declarations: string[] = []
    for (const property of INHERITED) {
      const value = style.getPropertyValue(property)
      if (value && (!parent || parent.getPropertyValue(property) !== value)) declarations.push(`${property}:${value}`)
    }
    if (original !== source) {
      for (const [property, initial] of Object.entries(OWN)) {
        const value = style.getPropertyValue(property)
        if (value && value !== initial) declarations.push(`${property}:${value}`)
      }
      if (original.localName === 'stop') {
        const color = style.getPropertyValue('stop-color')
        if (color) declarations.push(`stop-color:${color}`)
      }
    }
    if (style.getPropertyValue('display') === 'none') declarations.push('display:none')
    for (const name of ['class', 'style', 'tabindex', 'role']) copy.removeAttribute(name)
    if (declarations.length > 0) copy.setAttribute('style', declarations.join(';'))
    for (let index = 0; index < original.children.length; index += 1) walk(original.children[index], copy.children[index], style)
  }
  walk(source, clone, null)
  for (const element of setting) element.remove()
  for (const name of LAYER_ATTRIBUTES_TO_DROP) if (name !== 'style') clone.removeAttribute(name)
  clone.setAttribute('x', String(rect.x)); clone.setAttribute('y', String(rect.y))
  clone.setAttribute('width', String(rect.width)); clone.setAttribute('height', String(rect.height))
  clone.setAttribute('overflow', 'visible')

  const group = doc.createElementNS(SVG_NS, 'g')
  const rootStyle = computed(source)
  const wrapper = Object.entries({ filter: 'none', opacity: '1' }).flatMap(([property, initial]) => {
    const value = rootStyle.getPropertyValue(property)
    return value && value !== initial ? [`${property}:${value}`] : []
  })
  if (wrapper.length > 0) group.setAttribute('style', wrapper.join(';'))
  group.append(clone)
  return group
}

/** Rewrites every url(…) to a local url(#id) that exists in the document. */
export function localizeUrls(value: string, ids: ReadonlySet<string>): string {
  return value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g, (_match, _quote: string, target: string) => {
    const hash = target.lastIndexOf('#')
    const id = hash >= 0 ? target.slice(hash + 1) : ''
    if (!id || !ids.has(id)) throw new TreeSnapshotRenderError(`The snapshot image references paint that is not inside it (${target}).`)
    return `url(#${id})`
  })
}

// ---------------------------------------------------------------------------
// Default browser environment
// ---------------------------------------------------------------------------

const ALLOWED_ASSET_TYPES = ['image/svg+xml', 'image/png']

/** Local, same-origin artwork only, embedded as a data: URL. No remote fetch. */
export async function loadLocalAsset(url: string, signal: AbortSignal | undefined): Promise<string> {
  const parsed = new URL(url)
  if (parsed.protocol === 'data:') {
    if (!ALLOWED_ASSET_TYPES.some((type) => url.startsWith(`data:${type}`))) throw new TreeSnapshotRenderError('A creature artwork has an unsupported format.')
    return url
  }
  if (parsed.origin !== globalThis.location?.origin) throw new TreeSnapshotRenderError('Creature artwork must be local to Music Tree.')
  const response = await fetch(parsed.href, { signal, credentials: 'same-origin', cache: 'force-cache' })
  if (!response.ok) throw new TreeSnapshotRenderError(`A creature artwork could not be loaded (${response.status}).`)
  const blob = await response.blob()
  const type = blob.type.split(';')[0]
  if (!ALLOWED_ASSET_TYPES.includes(type) || blob.size === 0) throw new TreeSnapshotRenderError('A creature artwork has an unsupported format.')
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;,]*/, `data:${type}`))
    reader.onerror = () => reject(new TreeSnapshotRenderError('A creature artwork could not be read.'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Draws the composed SVG on a canvas and encodes it as PNG. A failed image
 * load, missing 2D context, tainted canvas, fully transparent or uniform
 * result, or empty encoding is an error.
 */
export async function rasterizeWithCanvas(svgMarkup: string, width: number, height: number, signal: AbortSignal | undefined, temporaryUrls: TemporaryUrls): Promise<Blob> {
  const url = temporaryUrls.create(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }))
  const image = new Image(width, height)
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new TreeSnapshotRenderError('The snapshot image could not be drawn.'))
  })
  image.src = url
  try {
    await untilCancelled(loaded, signal)
    if (!image.naturalWidth || !image.naturalHeight) throw new TreeSnapshotRenderError('The snapshot image could not be drawn.')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new TreeSnapshotRenderError('Drawing is not available in this browser.')
    context.drawImage(image, 0, 0, width, height)
    assertPainted(context.getImageData(0, 0, width, height).data)
    const png = await untilCancelled(new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')), signal)
    canvas.width = 0
    canvas.height = 0
    if (!png || png.size === 0) throw new TreeSnapshotRenderError('The snapshot image is empty.')
    return png
  } finally {
    image.onload = null
    image.onerror = null
    image.removeAttribute('src')
  }
}

/** Rejects a transparent or single-colour canvas (a blank or failed draw). */
export function assertPainted(pixels: Uint8ClampedArray) {
  let opaque = false
  let varied = false
  for (let offset = 0; offset < pixels.length && !(opaque && varied); offset += 4) {
    if (pixels[offset + 3] > 0) opaque = true
    if (!varied && (pixels[offset] !== pixels[0] || pixels[offset + 1] !== pixels[1] || pixels[offset + 2] !== pixels[2] || pixels[offset + 3] !== pixels[3])) varied = true
  }
  if (!opaque || !varied) throw new TreeSnapshotRenderError('The snapshot image is blank.')
}
