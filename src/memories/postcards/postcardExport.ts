// Saving and sharing the finished postcard.
//
// Exports exactly the PNG Blob that composePostcardPng produced: nothing is
// recaptured or changed. Phones and tablets that can share this file get the
// system menu, which both saves to Photos and shares through the family's own
// apps; everything else gets a plain download. Only the picture is handed
// over, never text, a link or a recipient. Nothing here stores anything, makes
// a network request or reports a save or delivery it cannot observe.

export const POSTCARD_MIME_TYPE = 'image/png'

/** The browser facts the save routes depend on (tests inject doubles). */
export type SavePlatform = {
  userAgent: string
  platform: string
  maxTouchPoints: number
  /** Primary pointer is coarse (finger): phones and tablets. */
  coarsePointer: boolean
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
}

export function browserSavePlatform(): SavePlatform {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  const coarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return {
    userAgent: nav?.userAgent ?? '',
    platform: nav?.platform ?? '',
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    coarsePointer,
    // Bound, because share/canShare throw "Illegal invocation" when detached.
    share: typeof nav?.share === 'function' ? (data) => nav.share(data) : undefined,
    canShare: typeof nav?.canShare === 'function' ? (data) => nav.canShare(data) : undefined,
  }
}

export class PostcardSaveError extends Error {
  constructor(message: string, options?: { cause?: unknown }) { super(message, options); this.name = 'PostcardSaveError' }
}

const pad = (value: number) => String(value).padStart(2, '0')

/** A neutral name: never a child's name, account or other identifier. */
export function postcardFileName(date: Date = new Date()): string {
  return `music-tree-postcard-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.png`
}

/** The composed PNG as a named file; the bytes are not copied or changed. */
export function postcardFile(png: Blob, fileName: string): File {
  if (!(png instanceof Blob) || png.type !== POSTCARD_MIME_TYPE || png.size === 0) throw new PostcardSaveError('The postcard image is missing.')
  return new File([png], fileName, { type: POSTCARD_MIME_TYPE })
}

export function isAppleTouchDevice(platform: SavePlatform): boolean {
  return /\b(iPad|iPhone|iPod)\b/.test(platform.userAgent) || (platform.platform === 'MacIntel' && platform.maxTouchPoints > 1)
}

/** 'share' only on a phone or tablet whose browser can share a PNG file; every check fails closed to the download. */
export type SaveRoute = 'share' | 'download'
export function detectSaveRoute(platform: SavePlatform): SaveRoute {
  if (!(isAppleTouchDevice(platform) || platform.coarsePointer)) return 'download'
  if (typeof platform.share !== 'function' || typeof platform.canShare !== 'function') return 'download'
  // Browsers decide by type and name, so a stand-in answers before the card is composed.
  const probe = new File([new Uint8Array([137, 80, 78, 71])], postcardFileName(), { type: POSTCARD_MIME_TYPE })
  try { return platform.canShare({ files: [probe] }) === true ? 'share' : 'download' } catch { return 'download' }
}

/**
 * Hands the file to the browser as a download through a temporary link inside
 * `container` (the open studio, so the modal does not make it inert). The link
 * is removed again even if the click throws. Synchronous: nothing is pending
 * afterwards. Whether the browser keeps the file is not observable.
 */
export function downloadPostcard(url: string, fileName: string, container: HTMLElement): void {
  const link = container.ownerDocument.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.hidden = true
  container.append(link)
  try {
    link.click()
  } finally {
    link.remove()
  }
}

export type SystemMenuResult = 'closed' | 'cancelled'

/**
 * Opens the system menu with the postcard file. Must be called directly in the
 * click handler: the menu is requested synchronously (before the first await).
 * 'closed' only means the menu closed normally; it does not prove that the
 * user chose "Save Image" or that an app sent the picture. Rejects with PostcardSaveError on any other failure.
 */
export async function openSystemMenu(file: File, platform: SavePlatform): Promise<SystemMenuResult> {
  if (typeof platform.share !== 'function') throw new PostcardSaveError('The system menu is not available.')
  try {
    await platform.share({ files: [file] })
    return 'closed'
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') return 'cancelled'
    throw new PostcardSaveError('The system menu could not take the postcard.', { cause: error })
  }
}
