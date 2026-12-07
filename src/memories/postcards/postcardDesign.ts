// MT-E1.1 Postcard Studio: the temporary card design (plain data, memory only).
//
// The design never contains tree data. The captured tree stays a separate,
// frozen picture; this module only describes the scene behind it and what is
// drawn over it, and is shared by the live card and the exported image.

/** One portrait card layout, in card units (the composed PNG is 1 px per unit). */
export const CARD_WIDTH = 1000
export const CARD_HEIGHT = 1400
/** Where the captured tree (transparent, 1000 × 1150) stands; its ground line meets the painted ground. */
export const SUBJECT = { x: 25, y: 30, width: 950, height: 1092.5 } as const
/** The optional message's place: the open paper between the ground and the signature. */
export const MESSAGE_AREA = { x: 110, y: 1100, width: 780, height: 126 } as const

export const MAX_DECORATIONS = 8
/** In code points, so an emoji or CJK character is never split. */
export const MESSAGE_MAX_LENGTH = 80
export const DECORATION_SIZE = 62
const EDGE_MARGIN = 8
/** Keyboard steps in card units (Shift: large). */
export const MOVE_STEP = 20
export const MOVE_STEP_LARGE = 60

/** The Scene tab's two collections, in display order: natural first. */
export const SCENE_COLLECTIONS = {
  natural: ['spring', 'summer', 'autumn', 'winter'],
  magical: ['night', 'christmas', 'ice', 'garden', 'lavender', 'enchanted', 'sunset', 'celestial'],
} as const
export type SceneCollectionId = keyof typeof SCENE_COLLECTIONS
export type SceneId = typeof SCENE_COLLECTIONS[SceneCollectionId][number]
export const SCENES: readonly SceneId[] = [...SCENE_COLLECTIONS.natural, ...SCENE_COLLECTIONS.magical]
/** The season of the tree's own artwork. */
export const DEFAULT_SCENE: SceneId = 'winter'
/** Snowy scenes, in which the tree's snowman belongs; the child character is always there. */
export const isSnowy = (scene: SceneId) => !SNOWLESS.includes(scene)
const SNOWLESS: readonly SceneId[] = ['spring', 'summer', 'autumn', 'garden']

export const FRAMES = ['leaves', 'line', 'blossoms', 'none'] as const
export type FrameId = typeof FRAMES[number]
export const DEFAULT_FRAME: FrameId = 'leaves'

export const DECORATION_KINDS = ['star', 'note', 'notes', 'ribbon', 'snowflake', 'heart', 'smiley', 'diamond', 'flower'] as const
export type DecorationKind = typeof DECORATION_KINDS[number]

// ---------------------------------------------------------------------------
// Paint (shared by the card and its tests)
// ---------------------------------------------------------------------------

type ScenePaint = {
  /** The painted background's colour under the message and signature. */
  paper: string
  text: string
  /** The small Music Tree signature: soft, at least 3:1 on the paper. */
  signature: string
  frame: string
}

export const SCENE_PAINT: Record<SceneId, ScenePaint> = {
  spring: { paper: '#fcf7ea', text: '#4a5540', signature: '#78866b', frame: '#a3b092' },
  summer: { paper: '#fbf7ea', text: '#45553f', signature: '#718468', frame: '#9db08c' },
  autumn: { paper: '#fcf5e7', text: '#5c4735', signature: '#92775b', frame: '#bda682' },
  winter: { paper: '#f8f9fa', text: '#44566b', signature: '#70839a', frame: '#a5b5c6' },
  night: { paper: '#f7f4f0', text: '#4a4966', signature: '#7b7996', frame: '#b3afc6' },
  christmas: { paper: '#f9f6ef', text: '#3f5547', signature: '#6f8577', frame: '#b5a884' },
  ice: { paper: '#f6f8fb', text: '#42527a', signature: '#7183a6', frame: '#a3b3d2' },
  garden: { paper: '#fbf8ee', text: '#5b4a5c', signature: '#8d7a90', frame: '#c4a9ba' },
  lavender: { paper: '#f8f5fc', text: '#57476f', signature: '#85789f', frame: '#9c8ac6' },
  enchanted: { paper: '#f5f7fd', text: '#3f517d', signature: '#6f82ab', frame: '#a5b7e0' },
  sunset: { paper: '#faf6fb', text: '#5e4a6b', signature: '#8d7a9b', frame: '#a78dc0' },
  celestial: { paper: '#f5f5fd', text: '#3f4678', signature: '#7379a8', frame: '#b0b6e4' },
}

/** Soft watercolour tones, quieter than the tree's leaves and fruits. */
export const DECORATION_COLORS: Record<DecorationKind, string> = {
  star: '#e2bb66', note: '#9a89c2', notes: '#7f9dc6', ribbon: '#d28b96',
  snowflake: '#97bad9', heart: '#dc8e9e', smiley: '#ecce7e', diamond: '#88c0c5', flower: '#e2a3bc',
}

export type Decoration = { readonly id: string; readonly kind: DecorationKind; readonly x: number; readonly y: number }
export type Point = { readonly x: number; readonly y: number }
export type PostcardDesign = {
  readonly scene: SceneId
  readonly frame: FrameId
  readonly decorations: readonly Decoration[]
  readonly message: string
  /**
   * Centre of the wrapped message block in card units. Always a valid,
   * clamped position for the current text (see messageLayout).
   */
  readonly messagePosition: Point
  /** Whether the small Music Tree signature is wanted (see signatureVisible). */
  readonly signature: boolean
  /** Next decoration serial; IDs are never reused within one design. */
  readonly serial: number
}

/** Where a message starts: the centre of the message area. */
export const DEFAULT_MESSAGE_POSITION: Point = Object.freeze({ x: MESSAGE_AREA.x + MESSAGE_AREA.width / 2, y: MESSAGE_AREA.y + MESSAGE_AREA.height / 2 })

export const INITIAL_DESIGN: PostcardDesign = Object.freeze({
  scene: DEFAULT_SCENE, frame: DEFAULT_FRAME, decorations: Object.freeze([]) as readonly Decoration[], message: '', messagePosition: DEFAULT_MESSAGE_POSITION, signature: true, serial: 0,
})

/** Default spots around the tree: the sky's corners and the ground beside the trunk. */
export const DEFAULT_SLOTS: readonly { x: number; y: number }[] = [
  { x: 130, y: 130 }, { x: 870, y: 130 }, { x: 115, y: 985 }, { x: 885, y: 985 },
  { x: 330, y: 100 }, { x: 670, y: 100 }, { x: 225, y: 1055 }, { x: 775, y: 1055 },
]

const MIN_CENTRE = DECORATION_SIZE / 2 + EDGE_MARGIN
const clampTo = (value: number, max: number) => Math.round(Math.min(max - MIN_CENTRE, Math.max(MIN_CENTRE, Number.isFinite(value) ? value : max / 2)))
/** Keeps a decoration's centre so the whole sticker stays on the card. */
export const clampPosition = (x: number, y: number) => ({ x: clampTo(x, CARD_WIDTH), y: clampTo(y, CARD_HEIGHT) })

export type DesignAction =
  | { type: 'scene'; scene: SceneId }
  | { type: 'frame'; frame: FrameId }
  | { type: 'add'; kind: DecorationKind }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'nudge'; id: string; dx: number; dy: number }
  | { type: 'remove'; id: string }
  | { type: 'message'; message: string }
  | { type: 'messageMove'; x: number; y: number }
  | { type: 'messageNudge'; dx: number; dy: number }
  | { type: 'signature'; show: boolean }
  | { type: 'reset' }

/** Pure; returns the same object when an action changes nothing (for example a ninth decoration). */
export function designReducer(design: PostcardDesign, action: DesignAction): PostcardDesign {
  switch (action.type) {
    case 'scene':
      return SCENES.includes(action.scene) && action.scene !== design.scene ? { ...design, scene: action.scene } : design
    case 'frame':
      return FRAMES.includes(action.frame) && action.frame !== design.frame ? { ...design, frame: action.frame } : design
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
    case 'signature':
      return action.show === design.signature ? design : { ...design, signature: action.show }
    case 'reset':
      return INITIAL_DESIGN
  }
}

/** True once the child has changed anything, so closing or starting over needs a confirmation. */
export const isDesignChanged = (design: PostcardDesign) =>
  design.scene !== DEFAULT_SCENE || design.frame !== DEFAULT_FRAME || design.decorations.length > 0 || design.message.length > 0 || !design.signature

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
export const MESSAGE_FONT_SIZES = [44, 40, 36, 32, 28, 25, 22] as const
export const MESSAGE_MAX_LINES = 3
export const MESSAGE_LINE_HEIGHT = 1.28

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
    if (lines.length <= MESSAGE_MAX_LINES && lines.length * fontSize * MESSAGE_LINE_HEIGHT <= MESSAGE_AREA.height) return { lines, fontSize }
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

// ---------------------------------------------------------------------------
// The Music Tree signature (the card's only branding)
// ---------------------------------------------------------------------------

/** The exact approved wording; the first line is italic. Never translated. */
export const SIGNATURE_LINES = ['Grown with love and music', 'music.curigrove.com'] as const
export const SIGNATURE_FONT_SIZES = [27, 20] as const
/** Baselines of the two centred lines, below the lowest line an unmoved message can have. */
export const SIGNATURE_BASELINES = [1270, 1304] as const
export const SIGNATURE_SPACING = 1

type Box = { x: number; y: number; width: number; height: number }
/** The signature's bounds, from the same never-underestimating widths as the message. */
export const SIGNATURE_BOX: Box = (() => {
  const width = Math.max(...SIGNATURE_LINES.map((line, index) => textWidth(line, SIGNATURE_FONT_SIZES[index]) + line.length * SIGNATURE_SPACING))
  const top = SIGNATURE_BASELINES[0] - SIGNATURE_FONT_SIZES[0] * 0.8
  return { x: (CARD_WIDTH - width) / 2, y: top, width, height: SIGNATURE_BASELINES[1] + SIGNATURE_FONT_SIZES[1] * 0.3 - top }
})()

/** Shown unless switched off or the child put a sticker or the message on its spot: the child's work always wins. */
export function signatureVisible(design: PostcardDesign): boolean {
  if (!design.signature) return false
  const mark = SIGNATURE_BOX
  const clearOf = (box: Box) =>
    box.x >= mark.x + mark.width || box.x + box.width <= mark.x || box.y >= mark.y + mark.height || box.y + box.height <= mark.y
  const message = messageLayout(design)
  return (message.lines.length === 0 || clearOf(message.box))
    && design.decorations.every((item) => clearOf({ x: item.x - DECORATION_SIZE / 2, y: item.y - DECORATION_SIZE / 2, width: DECORATION_SIZE, height: DECORATION_SIZE }))
}
