// MT-E1.2: saving the finished postcard as a local picture.
//
// Exports exactly the PNG Blob that composePostcardPng produced for the
// preview: nothing is recomposed, recaptured or changed. A website cannot
// write into the photo library itself, so the routes are: a plain download
// (desktop, Android) and, on iPhone/iPad only, the system menu whose
// "Save Image" entry puts the picture into Photos. Nothing here stores
// anything, makes a network request or reports a save it cannot observe.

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

export type SaveRoutes = {
  /** Offer "Save to Photos" through the system menu (iPhone/iPad with file sharing only). */
  photosMenu: boolean
  /** A phone or tablet: show the press-and-hold hint and phone wording after a download. */
  touch: boolean
}

export function isAppleTouchDevice(platform: SavePlatform): boolean {
  return /\b(iPad|iPhone|iPod)\b/.test(platform.userAgent) || (platform.platform === 'MacIntel' && platform.maxTouchPoints > 1)
}

/** Decides the offered routes for this file. Every capability check fails closed. */
export function detectSaveRoutes(file: File, platform: SavePlatform): SaveRoutes {
  const apple = isAppleTouchDevice(platform)
  let photosMenu = false
  if (apple && typeof platform.share === 'function' && typeof platform.canShare === 'function') {
    try { photosMenu = platform.canShare({ files: [file] }) === true } catch { photosMenu = false }
  }
  return { photosMenu, touch: apple || platform.coarsePointer }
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
 * user chose "Save Image". Rejects with PostcardSaveError on any other failure.
 */
export async function openSystemSaveMenu(file: File, platform: SavePlatform): Promise<SystemMenuResult> {
  if (typeof platform.share !== 'function') throw new PostcardSaveError('The system menu is not available.')
  try {
    await platform.share({ files: [file] })
    return 'closed'
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') return 'cancelled'
    throw new PostcardSaveError('The system menu could not save the postcard.', { cause: error })
  }
}
