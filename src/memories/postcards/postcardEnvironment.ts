import { createContext, useContext } from 'react'
import { untilCancelled, type SnapshotImageEnvironment, type TemporaryUrls } from '../snapshotImage'
import { CARD_HEIGHT, CARD_WIDTH, SUBJECT } from './postcardDesign'
import type { SavePlatform } from './postcardExport'

export type PostcardPicture = {
  /** The painted season (a local asset). */
  background: string
  /** The captured tree on a transparent ground. */
  subject: Blob
  /** Frame, signature, message and stickers as one self-contained SVG. */
  overlay: string
}

/**
 * The browser services the studio uses. Production uses the defaults below;
 * tests provide doubles through PostcardEnvironmentContext (jsdom has no
 * layout, canvas, image decoding or system menu). Nothing here stores or sends
 * anything.
 */
export type PostcardEnvironment = {
  /** Passed to the E0 capture unchanged (undefined in production: E0's own defaults). */
  captureImage?: Partial<SnapshotImageEnvironment>
  drawCard: (picture: PostcardPicture, signal: AbortSignal | undefined, temporaryUrls: TemporaryUrls) => Promise<Blob>
  /** The browser facts for saving and sharing (browserSavePlatform() when absent). */
  savePlatform?: () => SavePlatform
}

async function loadImage(source: string, signal: AbortSignal | undefined): Promise<HTMLImageElement> {
  const image = new Image()
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('A postcard layer could not be loaded.'))
  })
  image.src = source
  await untilCancelled(loaded, signal)
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('A postcard layer is empty.')
  return image
}

/**
 * Draws the three layers at the live card's own geometry. They are drawn one
 * by one instead of as images nested in one SVG, which Safari may paint
 * before the nested pictures are decoded.
 */
export const drawCardWithCanvas: PostcardEnvironment['drawCard'] = async ({ background, subject, overlay }, signal, temporaryUrls) => {
  const sources = [background, temporaryUrls.create(subject), temporaryUrls.create(new Blob([overlay], { type: 'image/svg+xml;charset=utf-8' }))]
  const [back, tree, front] = await Promise.all(sources.map((source) => loadImage(source, signal)))
  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Drawing is not available in this browser.')
    context.drawImage(back, 0, 0, CARD_WIDTH, CARD_HEIGHT)
    context.drawImage(tree, SUBJECT.x, SUBJECT.y, SUBJECT.width, SUBJECT.height)
    context.drawImage(front, 0, 0, CARD_WIDTH, CARD_HEIGHT)
    const png = await untilCancelled(new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')), signal)
    if (!png) throw new Error('The postcard could not be encoded.')
    return png
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export const DEFAULT_POSTCARD_ENVIRONMENT: PostcardEnvironment = Object.freeze({ drawCard: drawCardWithCanvas })

export const PostcardEnvironmentContext = createContext<PostcardEnvironment>(DEFAULT_POSTCARD_ENVIRONMENT)
export const usePostcardEnvironment = () => useContext(PostcardEnvironmentContext)
