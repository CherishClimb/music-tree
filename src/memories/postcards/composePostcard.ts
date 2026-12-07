// The exported postcard image, in memory only.
//
// The live card's own PostcardCard is rendered offscreen without its two
// pictures and drawn over them (painted season, captured tree) at the same
// geometry. It reads only the frozen capture and the design: composing never
// reads the repository or recaptures the live tree. Nothing is stored or sent;
// every temporary URL and React root is released on success, failure and
// cancellation.
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { throwIfCancelled, TreeSnapshotCancelledError, untilCancelled, type TemporaryUrls } from '../snapshotImage'
import { PostcardCard } from './PostcardCard'
import { isSnowy, type PostcardDesign } from './postcardDesign'
import { DEFAULT_POSTCARD_ENVIRONMENT, type PostcardEnvironment } from './postcardEnvironment'
import { SCENE_IMAGES } from './postcardScenes'

export class PostcardRenderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) { super(message, options); this.name = 'PostcardRenderError' }
}

/** The captured tree: with the snowman for the snowy scenes, without it for the others. */
export type PostcardTree = { plain: Blob; winter: Blob }
export const treeFor = <Picture,>(design: PostcardDesign, tree: { plain: Picture; winter: Picture }): Picture => isSnowy(design.scene) ? tree.winter : tree.plain

/** Everything over the two pictures as one self-contained SVG document (exported for tests). */
export function composeOverlaySvg(design: PostcardDesign, doc: Document = document): string {
  const host = doc.createElement('div')
  const root = createRoot(host)
  try {
    flushSync(() => root.render(createElement(PostcardCard, { design, idPrefix: 'postcard-export-' })))
    const svg = host.querySelector('svg')
    if (!svg) throw new PostcardRenderError('The postcard did not render.')
    const markup = new XMLSerializer().serializeToString(svg)
    if (svg.querySelector('image, [href], foreignObject') || /url\(/.test(markup.replace(/>[^<]*</g, '><'))) throw new PostcardRenderError('The postcard references an outside resource.')
    return markup
  } finally {
    root.unmount()
  }
}

/**
 * Composes the postcard PNG (CARD_WIDTH × CARD_HEIGHT) from the frozen
 * captured tree and the current design. Rejects with
 * TreeSnapshotCancelledError when the signal aborts and with
 * PostcardRenderError on any failure; there is no partial result.
 */
export async function composePostcardPng(design: PostcardDesign, tree: PostcardTree, options: { signal?: AbortSignal; environment?: Partial<PostcardEnvironment> } = {}): Promise<Blob> {
  const { signal } = options
  const { drawCard } = { ...DEFAULT_POSTCARD_ENVIRONMENT, ...options.environment }
  const urls: string[] = []
  const temporaryUrls: TemporaryUrls = { create: (blob) => { const url = URL.createObjectURL(blob); urls.push(url); return url } }
  try {
    throwIfCancelled(signal)
    const subject = treeFor(design, tree)
    if (!(subject instanceof Blob) || subject.type !== 'image/png' || subject.size === 0) throw new PostcardRenderError('The captured tree is missing.')
    const png = await untilCancelled(drawCard({ background: SCENE_IMAGES[design.scene].full, subject, overlay: composeOverlaySvg(design) }, signal, temporaryUrls), signal)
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
