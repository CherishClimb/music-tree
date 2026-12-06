import { createContext, useContext } from 'react'
import { rasterizeWithCanvas, untilCancelled, type SnapshotImageEnvironment } from '../snapshotImage'
import type { SavePlatform } from './postcardExport'

/**
 * The browser services the studio uses. Production uses the defaults below;
 * tests provide doubles through PostcardEnvironmentContext (jsdom has no
 * layout, canvas, image decoding or system menu). Nothing here stores or sends
 * anything.
 */
export type PostcardEnvironment = {
  /** Passed to the E0 capture unchanged (undefined in production: E0's own defaults). */
  captureImage?: Partial<SnapshotImageEnvironment>
  /** Reads the captured PNG as a data: URL so the composed SVG is self-contained. */
  readAsDataUrl: (blob: Blob, signal: AbortSignal | undefined) => Promise<string>
  /** E0's single canvas rasterization. */
  rasterize: SnapshotImageEnvironment['rasterize']
  /** MT-E1.2: the browser facts for saving the finished card (browserSavePlatform() when absent). */
  savePlatform?: () => SavePlatform
}

export function readBlobAsDataUrl(blob: Blob, signal: AbortSignal | undefined): Promise<string> {
  const reader = new FileReader()
  const read = new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('The captured image could not be read.'))
  })
  reader.readAsDataURL(blob)
  signal?.addEventListener('abort', () => { if (reader.readyState === FileReader.LOADING) reader.abort() }, { once: true })
  return untilCancelled(read, signal)
}

export const DEFAULT_POSTCARD_ENVIRONMENT: PostcardEnvironment = Object.freeze({ readAsDataUrl: readBlobAsDataUrl, rasterize: rasterizeWithCanvas })

export const PostcardEnvironmentContext = createContext<PostcardEnvironment>(DEFAULT_POSTCARD_ENVIRONMENT)
export const usePostcardEnvironment = () => useContext(PostcardEnvironmentContext)
