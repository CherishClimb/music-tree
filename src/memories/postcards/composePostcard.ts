// MT-E1.1: the composed postcard image, in memory only.
//
// The editor's own PostcardCard is rendered offscreen with the captured E0 PNG
// embedded as data, serialized as one self-contained SVG and rasterized once
// with E0's canvas step. It reads only the frozen capture and the design:
// composing never reads the repository or recaptures the live tree. Nothing
// is stored, cached, downloaded or sent; every temporary URL and React root
// is released on success, failure and cancellation.
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { throwIfCancelled, TreeSnapshotCancelledError, untilCancelled, type TemporaryUrls } from '../snapshotImage'
import { PostcardCard } from './PostcardCard'
import { CARD_HEIGHT, CARD_WIDTH, type PostcardDesign } from './postcardDesign'
import { DEFAULT_POSTCARD_ENVIRONMENT, type PostcardEnvironment } from './postcardEnvironment'

export class PostcardRenderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) { super(message, options); this.name = 'PostcardRenderError' }
}

export type ComposePostcardOptions = {
  signal?: AbortSignal
  environment?: Partial<PostcardEnvironment>
  document?: Document
}

let composeSerial = 0

/** The card as one self-contained SVG document (exported for tests and evidence). */
export function composePostcardSvg(design: PostcardDesign, photoDataUrl: string, doc: Document = document): string {
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(photoDataUrl)) throw new PostcardRenderError('The captured photo is not an embedded PNG.')
  const host = doc.createElement('div')
  let root: Root | null = null
  try {
    root = createRoot(host)
    const target = root
    flushSync(() => target.render(createElement(PostcardCard, { design, imageHref: photoDataUrl, idPrefix: `postcard-${++composeSerial}-` })))
    const svg = host.querySelector('svg')
    if (!svg) throw new PostcardRenderError('The postcard did not render.')
    assertSelfContained(svg)
    return new XMLSerializer().serializeToString(svg)
  } finally {
    root?.unmount()
  }
}

/** Every paint reference names an element of this document; the only image is the embedded photo. */
function assertSelfContained(svg: SVGSVGElement) {
  const ids = new Set(Array.from(svg.querySelectorAll('[id]'), (element) => element.id))
  for (const element of [svg, ...svg.querySelectorAll('*')]) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name === 'href' || attribute.name === 'xlink:href') {
        if (element.localName !== 'image' || !attribute.value.startsWith('data:image/png;base64,')) throw new PostcardRenderError('The postcard references an outside resource.')
        continue
      }
      for (const match of attribute.value.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)) {
        if (!match[2].startsWith('#') || !ids.has(match[2].slice(1))) throw new PostcardRenderError('The postcard references paint that is not inside it.')
      }
    }
  }
  if (svg.querySelectorAll('image').length !== 1) throw new PostcardRenderError('The postcard must contain exactly the captured photo.')
}

/**
 * Composes the postcard PNG (CARD_WIDTH × CARD_HEIGHT) from the frozen
 * captured photo and the current design. Rejects with
 * TreeSnapshotCancelledError when the signal aborts and with
 * PostcardRenderError on any failure; there is no partial result.
 */
export async function composePostcardPng(design: PostcardDesign, photo: Blob, options: ComposePostcardOptions = {}): Promise<Blob> {
  const { signal } = options
  const environment: PostcardEnvironment = { ...DEFAULT_POSTCARD_ENVIRONMENT, ...options.environment }
  const urls: string[] = []
  const temporaryUrls: TemporaryUrls = { create: (blob) => { const url = URL.createObjectURL(blob); urls.push(url); return url } }
  try {
    throwIfCancelled(signal)
    if (!(photo instanceof Blob) || photo.type !== 'image/png' || photo.size === 0) throw new PostcardRenderError('The captured photo is missing.')
    const photoDataUrl = await untilCancelled(environment.readAsDataUrl(photo, signal), signal)
    throwIfCancelled(signal)
    const markup = composePostcardSvg(design, photoDataUrl, options.document)
    const png = await untilCancelled(environment.rasterize(markup, CARD_WIDTH, CARD_HEIGHT, signal, temporaryUrls), signal)
    throwIfCancelled(signal)
    if (!(png instanceof Blob) || png.size === 0 || png.type !== 'image/png') throw new PostcardRenderError('The postcard image is empty.')
    return png
  } catch (error) {
    if (error instanceof TreeSnapshotCancelledError || error instanceof PostcardRenderError) throw error
    if (signal?.aborted) throw new TreeSnapshotCancelledError()
    throw new PostcardRenderError('The postcard image could not be created.', { cause: error })
  } finally {
    for (const url of urls) URL.revokeObjectURL(url)
  }
}
