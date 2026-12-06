// MT-E1.1 Postcard Studio: the temporary card design (plain data, memory only).
//
// The design never contains tree data. The captured E0 snapshot and PNG stay
// a separate, frozen source; this module only describes what is drawn around
// and over that photo, and is shared by the editor and the composed image.

/** One portrait card layout, in card units (the composed PNG is 1 px per unit). */
export const CARD_WIDTH = 1000
export const CARD_HEIGHT = 1400
/** Where the opaque E0 PNG (800 × 920) is placed, unscaled. */
export const PHOTO = { x: 100, y: 120, width: 800, height: 920, radius: 22 } as const
/** The optional message's box below the photo. */
export const MESSAGE_AREA = { x: 90, y: 1076, width: 820, height: 234 } as const
/** Baseline of the small footer, clear of every treatment's frame lines. */
export const FOOTER_Y = 1338

export const MAX_DECORATIONS = 8
/** In code points, so an emoji or CJK character is never split. */
export const MESSAGE_MAX_LENGTH = 80
export const DECORATION_SIZE = 84
const EDGE_MARGIN = 8
/** Keyboard steps in card units (Shift: large). */
export const MOVE_STEP = 20
export const MOVE_STEP_LARGE = 60

export const TREATMENTS = ['frost', 'night', 'cabin', 'christmas', 'ice', 'garden'] as const
export type TreatmentId = typeof TREATMENTS[number]
export const DEFAULT_TREATMENT: TreatmentId = 'frost'

export const DECORATION_KINDS = ['star', 'note', 'notes', 'ribbon', 'snowflake', 'heart', 'smiley', 'diamond', 'flower'] as const
export type DecorationKind = typeof DECORATION_KINDS[number]

// ---------------------------------------------------------------------------
// Paint (shared by the card and its tests)
// ---------------------------------------------------------------------------

type TreatmentPaint = {
  background: readonly [string, string]
  /** Snow dots: colour and opacity range. */
  dots: { color: string; opacity: number }
  glow?: string
  mat: string
  matLine: string
  photoLine: string
  frame?: readonly { inset: number; color: string; width: number; dash?: string }[]
  text: string
  /** A soft outline behind the message, so it stays readable wherever it is moved. */
  textHalo: string
  footer: string
}

export const TREATMENT_PAINT: Record<TreatmentId, TreatmentPaint> = {
  frost: {
    background: ['#f5f9ff', '#d9e7f7'], dots: { color: '#ffffff', opacity: 0.95 },
    mat: '#ffffff', matLine: '#c3d6ee', photoLine: '#ffffff', text: '#27426b', textHalo: '#f5f9ff', footer: '#6f8bb3',
  },
  night: {
    background: ['#1c2752', '#34497f'], dots: { color: '#eef3ff', opacity: 0.55 }, glow: '#7f9be0',
    mat: '#f4ebcf', matLine: '#d9c48c', photoLine: '#fff8e4', text: '#f6efda', textHalo: '#1c2752', footer: '#c9d3f2',
  },
  cabin: {
    background: ['#fcf6ea', '#f1e2c4'], dots: { color: '#ffffff', opacity: 0.8 },
    mat: '#fffaf0', matLine: '#d8c39b', photoLine: '#fffaf0', text: '#4b3524', textHalo: '#fcf6ea', footer: '#7b6146',
    frame: [{ inset: 24, color: '#4f7a5a', width: 10 }, { inset: 44, color: '#b5484f', width: 3, dash: '2 12' }],
  },
  // The three illustrated scenes (PostcardCard's Scene) paint over this base.
  christmas: {
    background: ['#1d4a37', '#0f2c22'], dots: { color: '#ffffff', opacity: 0.7 }, glow: '#ffcf6e',
    mat: '#fff6e3', matLine: '#d9b25c', photoLine: '#fff6e3', text: '#fff1cf', textHalo: '#123526', footer: '#f3d48c',
  },
  ice: {
    background: ['#0e2346', '#2f5f93'], dots: { color: '#e9fbff', opacity: 0.6 }, glow: '#7fe8d8',
    mat: '#eef9ff', matLine: '#9fd3ea', photoLine: '#ffffff', text: '#effbff', textHalo: '#15325c', footer: '#bfe6f5',
  },
  garden: {
    background: ['#fff2f7', '#e6f4dc'], dots: { color: '#fff3b0', opacity: 0.85 }, glow: '#ffd6ea',
    mat: '#fffdf8', matLine: '#e3b9cf', photoLine: '#fffdf8', text: '#5b2b57', textHalo: '#fff6f1', footer: '#8c5a86',
  },
}

/** Sticker colours: flat and outlined, unlike the tree's translucent leaves and fruits. */
export const DECORATION_COLORS: Record<DecorationKind, string> = {
  star: '#f0b93a', note: '#7a5cc9', notes: '#3d7ad6', ribbon: '#d24b63',
  snowflake: '#5aa9e6', heart: '#e2557a', smiley: '#f4c430', diamond: '#3fb6c6', flower: '#e77fb3',
}

export type Decoration = { readonly id: string; readonly kind: DecorationKind; readonly x: number; readonly y: number }
export type Point = { readonly x: number; readonly y: number }
export type PostcardDesign = {
  readonly treatment: TreatmentId
  readonly decorations: readonly Decoration[]
  readonly message: string
  /**
   * Centre of the wrapped message block in card units. Always a valid,
   * clamped position for the current text (see messageLayout).
   */
  readonly messagePosition: Point
  /** Next decoration serial; IDs are never reused within one design. */
  readonly serial: number
}

/** Where a message starts: the centre of the existing message area below the photo. */
export const DEFAULT_MESSAGE_POSITION: Point = Object.freeze({ x: MESSAGE_AREA.x + MESSAGE_AREA.width / 2, y: MESSAGE_AREA.y + MESSAGE_AREA.height / 2 })

export const INITIAL_DESIGN: PostcardDesign = Object.freeze({
  treatment: DEFAULT_TREATMENT, decorations: Object.freeze([]) as readonly Decoration[], message: '', messagePosition: DEFAULT_MESSAGE_POSITION, serial: 0,
})

/**
 * Default spots: the photo's corners and the card margins, so new stickers
 * frame the tree instead of covering it or its visiting friends.
 */
export const DEFAULT_SLOTS: readonly { x: number; y: number }[] = [
  { x: PHOTO.x, y: PHOTO.y }, { x: PHOTO.x + PHOTO.width, y: PHOTO.y },
  { x: PHOTO.x, y: PHOTO.y + PHOTO.height }, { x: PHOTO.x + PHOTO.width, y: PHOTO.y + PHOTO.height },
  { x: 50, y: 580 }, { x: 950, y: 580 }, { x: 330, y: 60 }, { x: 670, y: 60 },
]

const MIN_CENTRE = DECORATION_SIZE / 2 + EDGE_MARGIN
const clampTo = (value: number, max: number) => Math.round(Math.min(max - MIN_CENTRE, Math.max(MIN_CENTRE, Number.isFinite(value) ? value : max / 2)))
/** Keeps a decoration's centre so the whole sticker stays on the card. */
export const clampPosition = (x: number, y: number) => ({ x: clampTo(x, CARD_WIDTH), y: clampTo(y, CARD_HEIGHT) })

export type DesignAction =
  | { type: 'treatment'; treatment: TreatmentId }
  | { type: 'add'; kind: DecorationKind }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'nudge'; id: string; dx: number; dy: number }
  | { type: 'remove'; id: string }
  | { type: 'message'; message: string }
  | { type: 'messageMove'; x: number; y: number }
  | { type: 'messageNudge'; dx: number; dy: number }
  | { type: 'reset' }

/** Pure; returns the same object when an action changes nothing (for example a ninth decoration). */
export function designReducer(design: PostcardDesign, action: DesignAction): PostcardDesign {
  switch (action.type) {
    case 'treatment':
      return TREATMENTS.includes(action.treatment) && action.treatment !== design.treatment ? { ...design, treatment: action.treatment } : design
    case 'add': {
      if (!DECORATION_KINDS.includes(action.kind) || design.decorations.length >= MAX_DECORATIONS) return design
      const slot = DEFAULT_SLOTS.find((spot) => !design.decorations.some((item) => item.x === clampPosition(spot.x, spot.y).x && item.y === clampPosition(spot.x, spot.y).y))
        ?? DEFAULT_SLOTS[design.decorations.length % DEFAULT_SLOTS.length]
      const serial = design.serial + 1
      return { ...design, serial, decorations: [...design.decorations, { id: `decoration-${serial}`, kind: action.kind, ...clampPosition(slot.x, slot.y) }] }
    }
    case 'move':
    case 'nudge': {
      const index = design.decorations.findIndex((item) => item.id === action.id)
      if (index < 0) return design
      const item = design.decorations[index]
      const next = action.type === 'move' ? clampPosition(action.x, action.y) : clampPosition(item.x + action.dx, item.y + action.dy)
      if (next.x === item.x && next.y === item.y) return design
      const decorations = [...design.decorations]
      decorations[index] = { ...item, ...next }
      return { ...design, decorations }
    }
    case 'remove': {
      const decorations = design.decorations.filter((item) => item.id !== action.id)
      return decorations.length === design.decorations.length ? design : { ...design, decorations }
    }
    case 'message': {
      const message = limitMessage(action.message)
      if (message === design.message) return design
      // An emptied message forgets its place: the next one starts in the message area again.
      const wanted = displayMessage(message) ? design.messagePosition : DEFAULT_MESSAGE_POSITION
      return { ...design, message, messagePosition: samePoint(clampMessagePosition(message, wanted), design.messagePosition) }
    }
    case 'messageMove':
    case 'messageNudge': {
      if (!displayMessage(design.message)) return design
      const wanted = action.type === 'messageMove' ? action : { x: design.messagePosition.x + action.dx, y: design.messagePosition.y + action.dy }
      const messagePosition = samePoint(clampMessagePosition(design.message, wanted), design.messagePosition)
      return messagePosition === design.messagePosition ? design : { ...design, messagePosition }
    }
    case 'reset':
      return INITIAL_DESIGN
  }
}

/** True once the child has changed anything, so closing or starting over needs a confirmation. */
export const isDesignChanged = (design: PostcardDesign) =>
  design.treatment !== DEFAULT_TREATMENT || design.decorations.length > 0 || design.message.length > 0

// ---------------------------------------------------------------------------
// Message: plain text only
// ---------------------------------------------------------------------------

// C0/C1 controls (newlines and tabs included) and bidirectional overrides.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g

/** What the input keeps: unsafe characters become spaces, at most MESSAGE_MAX_LENGTH code points. */
export function limitMessage(raw: string): string {
  return Array.from(String(raw).replace(UNSAFE_CHARACTERS, ' ')).slice(0, MESSAGE_MAX_LENGTH).join('')
}

/** What the card shows: the limited message with whitespace collapsed and trimmed. */
export function displayMessage(raw: string): string {
  return limitMessage(raw).replace(/\s+/g, ' ').trim()
}

// ---------------------------------------------------------------------------
// Deterministic wrapping
// ---------------------------------------------------------------------------

export const MESSAGE_FONT_FAMILY = 'Georgia, "Times New Roman", serif'
export const MESSAGE_FONT_SIZES = [46, 42, 38, 34, 30, 26, 22] as const
export const MESSAGE_MAX_LINES = 3
export const MESSAGE_LINE_HEIGHT = 1.3

/**
 * A conservative width estimate in em per character (italic serif). It never
 * measures fonts, so the editor, the tests and the composed image wrap the
 * same way; real glyphs are at most this wide in common system fonts.
 */
export function estimateCharWidth(character: string): number {
  const code = character.codePointAt(0) ?? 0
  if (character === ' ') return 0.3
  if (code >= 0x1100 && (code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe4f) || (code >= 0xff00 && code <= 0xff60) || code >= 0x1f000)) return 1.05
  if (/[iljtfrI.,:;'!|()[\]`"]/.test(character)) return 0.38
  if (/[MWmw@%&]/.test(character)) return 1.0
  if (/[A-Z0-9]/.test(character)) return 0.74
  if (/[a-z]/.test(character)) return 0.56
  return 0.8
}
const textWidth = (text: string, fontSize: number) => Array.from(text).reduce((sum, character) => sum + estimateCharWidth(character), 0) * fontSize

function wrapAt(text: string, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  const fits = (text: string) => textWidth(text, fontSize) <= maxWidth
  const push = (word: string) => {
    const candidate = line ? `${line} ${word}` : word
    if (fits(candidate)) { line = candidate; return }
    if (fits(word)) { lines.push(line); line = word; return }
    // A word (or unspaced CJK text) longer than a whole line breaks between
    // characters, continuing the current line first.
    let part = line ? `${line} ` : ''
    for (const character of Array.from(word)) {
      if (part.trim() && !fits(part + character)) { lines.push(part.trimEnd()); part = '' }
      part += character
    }
    line = part
  }
  for (const word of text.split(' ')) if (word) push(word)
  if (line) lines.push(line)
  return lines
}

export type WrappedMessage = { lines: string[]; fontSize: number }

/** The display lines for a message, or no lines when it is empty. */
export function wrapMessage(raw: string, maxWidth: number = MESSAGE_AREA.width): WrappedMessage {
  const text = displayMessage(raw)
  if (!text) return { lines: [], fontSize: MESSAGE_FONT_SIZES[0] }
  for (const fontSize of MESSAGE_FONT_SIZES) {
    const lines = wrapAt(text, fontSize, maxWidth)
    if (lines.length <= MESSAGE_MAX_LINES) return { lines, fontSize }
  }
  // Unreachable with MESSAGE_MAX_LENGTH: 80 widest glyphs fit in 3 lines at the smallest size.
  const fontSize = MESSAGE_FONT_SIZES[MESSAGE_FONT_SIZES.length - 1]
  return { lines: wrapAt(text, fontSize, maxWidth), fontSize }
}

// ---------------------------------------------------------------------------
// Message placement
// ---------------------------------------------------------------------------

/** Clear space between the whole message and the card's edge, in card units. */
export const MESSAGE_EDGE_MARGIN = 28

export type MessageLayout = WrappedMessage & {
  /** The clamped centre of the block. */
  x: number
  y: number
  lineHeight: number
  /** The block's bounds: widest estimated line × all lines. */
  box: { x: number; y: number; width: number; height: number }
  /** Baseline of the first line. */
  firstBaseline: number
}

const samePoint = (next: Point, previous: Point) => next.x === previous.x && next.y === previous.y ? previous : next

function blockSize(raw: string) {
  const wrapped = wrapMessage(raw)
  const lineHeight = wrapped.fontSize * MESSAGE_LINE_HEIGHT
  const width = Math.max(0, ...wrapped.lines.map((line) => textWidth(line, wrapped.fontSize)))
  return { wrapped, lineHeight, width, height: wrapped.lines.length * lineHeight }
}

/**
 * The nearest centre at which the whole wrapped message (its estimated, never
 * underestimated width and every line) stays inside the card.
 */
export function clampMessagePosition(raw: string, wanted: Point): Point {
  const { width, height } = blockSize(raw)
  const clamp = (value: number, size: number, limit: number, fallback: number) => {
    const low = size / 2 + MESSAGE_EDGE_MARGIN
    const high = limit - size / 2 - MESSAGE_EDGE_MARGIN
    const target = Number.isFinite(value) ? value : fallback
    return Math.round(low > high ? limit / 2 : Math.min(high, Math.max(low, target)))
  }
  return { x: clamp(wanted.x, width, CARD_WIDTH, DEFAULT_MESSAGE_POSITION.x), y: clamp(wanted.y, height, CARD_HEIGHT, DEFAULT_MESSAGE_POSITION.y) }
}

/** Everything the card needs to draw the message at its place (shared by the editor and the composed image). */
export function messageLayout(design: Pick<PostcardDesign, 'message' | 'messagePosition'>): MessageLayout {
  const { wrapped, lineHeight, width, height } = blockSize(design.message)
  const { x, y } = clampMessagePosition(design.message, design.messagePosition)
  const top = y - height / 2
  return { ...wrapped, x, y, lineHeight, box: { x: x - width / 2, y: top, width, height }, firstBaseline: top + wrapped.fontSize * 0.95 }
}
