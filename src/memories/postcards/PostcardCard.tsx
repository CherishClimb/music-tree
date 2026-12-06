import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_COLORS, DECORATION_SIZE, FOOTER_Y, MESSAGE_FONT_FAMILY, messageLayout, PHOTO, TREATMENT_PAINT,
  type Decoration, type DecorationKind, type PostcardDesign, type TreatmentId,
} from './postcardDesign'
import { SceneArt, SceneDefs } from './postcardScenes'

// One SVG card, used by the editor (with interaction props) and by the
// composed image (without). Only the card around the photo and the stickers
// on top are drawn here: the captured E0 PNG is placed unaltered. The message
// is rendered as SVG text nodes, so it is always plain text. Selection glows,
// focus rings and hit areas exist only in the editor markup, so the preview
// and the downloaded PNG never contain them.

/** Selection value for the message (decoration IDs are `decoration-N`). */
export const MESSAGE_SELECTION = 'message'

const starPath = (() => {
  const points: string[] = []
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? 47 : 21
    const angle = -Math.PI / 2 + index * Math.PI / 5
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)} ${(52 + radius * Math.sin(angle)).toFixed(2)}`)
  }
  return `M${points.join(' L')} Z`
})()

/**
 * Rectangles rotated about the centre, all with the same winding, combined in
 * one path: the sticker outline is drawn once around the whole snowflake.
 */
const snowflakePath = (() => {
  /** A rectangle (x0..x1, 0..length) in a frame at `origin`, turned by `angle`. */
  const bar = (origin: readonly [number, number], angle: number, x0: number, x1: number, length: number) => {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const corner = (x: number, y: number) => `${(50 + origin[0] + x * cos - y * sin).toFixed(2)} ${(52 + origin[1] + x * sin + y * cos).toFixed(2)}`
    return `M${corner(x0, 0)} L${corner(x1, 0)} L${corner(x1, length)} L${corner(x0, length)} Z`
  }
  const parts: string[] = []
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = arm * Math.PI / 3
    parts.push(bar([0, 0], angle, -5, 5, 45))
    // Two pairs of branches along each arm.
    for (const [along, length] of [[20, 15], [32, 11]] as const) {
      const origin = [-along * Math.sin(angle), along * Math.cos(angle)] as const
      for (const side of [1, -1]) parts.push(bar(origin, angle + side * Math.PI / 4, -4, 4, length))
    }
  }
  const hexagon = Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3 + Math.PI / 6
    return `${(50 + 13 * Math.cos(angle)).toFixed(2)} ${(52 + 13 * Math.sin(angle)).toFixed(2)}`
  })
  parts.push(`M${hexagon.join(' L')} Z`)
  return parts.join(' ')
})()

const circleSubpath = (cx: number, cy: number, r: number) => `M${(cx - r).toFixed(2)} ${cy.toFixed(2)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`
const flowerPetals = Array.from({ length: 5 }, (_, index) => {
  const angle = -Math.PI / 2 + index * 2 * Math.PI / 5
  return circleSubpath(50 + 24 * Math.cos(angle), 52 + 24 * Math.sin(angle), 20)
}).join(' ')

const DETAIL = '#6b4310'

/** Glyphs in a 100 × 100 box, flat and outlined like stickers. */
function Glyph({ kind }: { kind: DecorationKind }) {
  switch (kind) {
    case 'star':
      return <path d={starPath} strokeLinejoin="round" />
    case 'note':
      return <>
        <ellipse cx="38" cy="74" rx="18" ry="13" transform="rotate(-22 38 74)" />
        <rect x="50" y="12" width="8" height="62" rx="4" />
        <path d="M54 12 C60 30 82 32 80 56 C75 44 66 40 56 40 Z" strokeLinejoin="round" />
      </>
    case 'notes':
      return <>
        <ellipse cx="26" cy="78" rx="15" ry="11" transform="rotate(-22 26 78)" />
        <ellipse cx="70" cy="70" rx="15" ry="11" transform="rotate(-22 70 70)" />
        <rect x="35" y="24" width="7" height="54" rx="3" />
        <rect x="79" y="14" width="7" height="56" rx="3" />
        <path d="M35 22 L86 10 L86 24 L35 36 Z" strokeLinejoin="round" />
      </>
    case 'ribbon':
      return <>
        <path d="M46 56 L28 92 L39 87 L46 96 L54 60 Z" strokeLinejoin="round" />
        <path d="M54 56 L72 92 L61 87 L54 96 L46 60 Z" strokeLinejoin="round" />
        <path d="M50 50 C32 20 6 28 10 50 C6 72 32 80 50 50 Z" strokeLinejoin="round" />
        <path d="M50 50 C68 20 94 28 90 50 C94 72 68 80 50 50 Z" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="10" />
      </>
    case 'snowflake':
      return <path d={snowflakePath} strokeLinejoin="round" />
    case 'heart':
      return <>
        <path d="M50 90 C20 70 6 52 7 34 C8 18 21 9 34 10 C42 11 48 16 50 24 C52 16 58 11 66 10 C79 9 92 18 93 34 C94 52 80 70 50 90 Z" strokeLinejoin="round" />
        <path d="M24 30 C26 23 31 20 37 20" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="5" strokeLinecap="round" />
      </>
    case 'smiley':
      return <>
        <circle cx="50" cy="52" r="43" />
        <g stroke="none">
          <circle cx="29" cy="62" r="7" fill="#f28c8c" opacity="0.55" />
          <circle cx="71" cy="62" r="7" fill="#f28c8c" opacity="0.55" />
          <ellipse cx="37" cy="42" rx="5" ry="7.5" fill={DETAIL} />
          <ellipse cx="63" cy="42" rx="5" ry="7.5" fill={DETAIL} />
        </g>
        <path d="M31 60 Q50 80 69 60" fill="none" stroke={DETAIL} strokeWidth="6" strokeLinecap="round" />
      </>
    case 'diamond':
      return <>
        <path d="M8 38 L28 15 L72 15 L92 38 L50 92 Z" strokeLinejoin="round" />
        <path d="M28 15 L38 38 L50 15 Z M72 15 L62 38 L50 15 Z" fill="#ffffff" fillOpacity="0.35" stroke="none" />
        <path d="M8 38 H92 M28 15 L38 38 L50 15 L62 38 L72 15 M38 38 L50 92 L62 38" fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="3" strokeLinejoin="round" />
      </>
    case 'flower':
      return <>
        <path d={flowerPetals} />
        <circle cx="50" cy="52" r="14" fill="#ffd25a" stroke="#f0a830" strokeWidth="3" />
      </>
  }
}

/** A decoration's glyph on its own, for the studio's Add buttons. */
export function DecorationIcon({ kind }: { kind: DecorationKind }) {
  return <svg className="postcard-decoration-icon" viewBox="-6 -6 112 112" aria-hidden="true" focusable="false">
    <g fill={DECORATION_COLORS[kind]} stroke="#ffffff" strokeWidth="7" paintOrder="stroke"><Glyph kind={kind} /></g>
  </svg>
}

/** Deterministic snow dots per treatment (no randomness between renders). */
function snowDots(seed: number, count: number) {
  let state = seed
  const next = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648 }
  return Array.from({ length: count }, () => ({ x: Math.round(next() * CARD_WIDTH), y: Math.round(next() * CARD_HEIGHT), r: +(2 + next() * 5).toFixed(1), o: +(0.45 + next() * 0.55).toFixed(2) }))
}
const DOTS: Record<TreatmentId, ReturnType<typeof snowDots>> = {
  frost: snowDots(7, 70), night: snowDots(11, 60), cabin: snowDots(5, 34), christmas: snowDots(13, 46), ice: snowDots(17, 64), garden: snowDots(19, 30),
}

export type PostcardCardEditor = {
  svgRef: Ref<SVGSVGElement>
  /** A decoration ID, MESSAGE_SELECTION or null. */
  selectedId: string | null
  labelFor: (decoration: Decoration, index: number) => string
  messageLabel: string
  onCardPointerDown: (event: PointerEvent<SVGSVGElement>) => void
  onCardPointerMove: (event: PointerEvent<SVGSVGElement>) => void
  onCardPointerEnd: (event: PointerEvent<SVGSVGElement>) => void
  onDecorationPointerDown: (id: string, event: PointerEvent<SVGGElement>) => void
  onDecorationKeyDown: (id: string, event: KeyboardEvent<SVGGElement>) => void
  onDecorationFocus: (id: string) => void
  onMessagePointerDown: (event: PointerEvent<SVGGElement>) => void
  onMessageKeyDown: (event: KeyboardEvent<SVGGElement>) => void
  onMessageFocus: () => void
}

type PostcardCardProps = {
  design: PostcardDesign
  /** The captured photo: a blob: URL in the editor, a data: URL when composing. */
  imageHref: string
  /** Per-instance namespace for paint IDs. */
  idPrefix: string
  label?: string
  editor?: PostcardCardEditor
}

/** Editor-only: a solid two-tone ring shown by CSS on keyboard focus (never dotted). */
function FocusRing({ children }: { children: ReactNode }) {
  return <g className="postcard-focus-ring" data-editor-only="">{children}</g>
}

export function PostcardCard({ design, imageHref, idPrefix, label, editor }: PostcardCardProps) {
  const paint = TREATMENT_PAINT[design.treatment]
  const id = (name: string) => `${idPrefix}${name}`
  const message = messageLayout(design)
  const half = DECORATION_SIZE / 2
  const scale = DECORATION_SIZE / 100
  const hasMessage = message.lines.length > 0
  const messageSelected = editor?.selectedId === MESSAGE_SELECTION && hasMessage
  const pad = 18
  const messageHit = { x: message.box.x - pad, y: message.box.y - pad, width: message.box.width + 2 * pad, height: message.box.height + 2 * pad }

  const messageText = <g fill={paint.text} fontFamily={MESSAGE_FONT_FAMILY} fontStyle="italic" fontSize={message.fontSize} textAnchor="middle"
    stroke={paint.textHalo} strokeWidth={+(message.fontSize * 0.16).toFixed(1)} strokeLinejoin="round" paintOrder="stroke">
    {message.lines.map((line, index) =>
      <text key={index} x={message.x} y={+(message.firstBaseline + index * message.lineHeight).toFixed(1)}>{line}</text>)}
  </g>

  return (
    <svg ref={editor?.svgRef} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}
      width={editor ? undefined : CARD_WIDTH} height={editor ? undefined : CARD_HEIGHT}
      className={editor ? 'postcard-card-svg' : undefined} data-treatment={design.treatment} data-postcard-card=""
      data-movable={editor && (design.decorations.length > 0 || hasMessage) ? 'true' : undefined}
      role={editor ? 'group' : undefined} aria-label={editor ? label : undefined}
      onPointerDown={editor?.onCardPointerDown} onPointerMove={editor?.onCardPointerMove}
      onPointerUp={editor?.onCardPointerEnd} onPointerCancel={editor?.onCardPointerEnd}>
      <defs>
        <linearGradient id={id('background')} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={paint.background[0]} />
          <stop offset="1" stopColor={paint.background[1]} />
        </linearGradient>
        {paint.glow && <radialGradient id={id('glow')} cx="0.5" cy="0.12" r="0.7">
          <stop offset="0" stopColor={paint.glow} stopOpacity="0.45" />
          <stop offset="1" stopColor={paint.glow} stopOpacity="0" />
        </radialGradient>}
        <clipPath id={id('photo-clip')}>
          <rect x={PHOTO.x} y={PHOTO.y} width={PHOTO.width} height={PHOTO.height} rx={PHOTO.radius} />
        </clipPath>
        <filter id={id('soft-shadow')} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="9" floodColor="#1d2c4f" floodOpacity="0.22" />
        </filter>
        <filter id={id('sticker-shadow')} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#1d2c4f" floodOpacity="0.3" />
        </filter>
        <SceneDefs treatment={design.treatment} id={id} />
        {editor && <radialGradient id={id('selection-glow')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#cfe3ff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#9cc4ff" stopOpacity="0" />
        </radialGradient>}
      </defs>

      <g data-postcard-layer="scenery" aria-hidden={editor ? 'true' : undefined}>
        <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="36" fill={`url(#${id('background')})`} />
        {paint.glow && <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="36" fill={`url(#${id('glow')})`} />}
        {DOTS[design.treatment].map((dot, index) =>
          <circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={paint.dots.color} opacity={+(dot.o * paint.dots.opacity).toFixed(2)} />)}
        {paint.frame?.map((line) =>
          <rect key={line.inset} x={line.inset} y={line.inset} width={CARD_WIDTH - 2 * line.inset} height={CARD_HEIGHT - 2 * line.inset} rx={Math.max(8, 36 - line.inset / 2)}
            fill="none" stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dash} strokeLinecap="round" />)}
        <SceneArt treatment={design.treatment} id={id} />
      </g>

      <g data-postcard-layer="photo" aria-hidden={editor ? 'true' : undefined}>
        <rect x={PHOTO.x - 16} y={PHOTO.y - 16} width={PHOTO.width + 32} height={PHOTO.height + 32} rx={PHOTO.radius + 12}
          fill={paint.mat} stroke={paint.matLine} strokeWidth="2" filter={`url(#${id('soft-shadow')})`} />
        <image href={imageHref} x={PHOTO.x} y={PHOTO.y} width={PHOTO.width} height={PHOTO.height} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id('photo-clip')})`} />
        <rect x={PHOTO.x} y={PHOTO.y} width={PHOTO.width} height={PHOTO.height} rx={PHOTO.radius} fill="none" stroke={paint.photoLine} strokeOpacity="0.7" strokeWidth="3" />
      </g>

      {editor && hasMessage
        ? <g data-postcard-layer="message" role="button" tabIndex={0} aria-label={editor.messageLabel} aria-pressed={messageSelected}
          className="postcard-movable postcard-message-on-card" data-selected={messageSelected ? 'true' : undefined}
          data-message-x={message.x} data-message-y={message.y}
          onPointerDown={editor.onMessagePointerDown} onKeyDown={editor.onMessageKeyDown} onFocus={editor.onMessageFocus}>
          {messageSelected && <rect data-editor-only="" className="postcard-selection-glow" x={messageHit.x - 10} y={messageHit.y - 10}
            width={messageHit.width + 20} height={messageHit.height + 20} rx="40" fill={`url(#${id('selection-glow')})`} />}
          <FocusRing>
            <rect {...messageHit} rx="22" fill="none" stroke="#ffffff" strokeWidth="10" />
            <rect {...messageHit} rx="22" fill="none" stroke="#2563eb" strokeWidth="5" />
          </FocusRing>
          <rect data-editor-only="" {...messageHit} rx="22" fill="transparent" />
          {messageText}
        </g>
        : <g data-postcard-layer="message" data-message-x={hasMessage ? message.x : undefined} data-message-y={hasMessage ? message.y : undefined}>{hasMessage && messageText}</g>}
      <text data-postcard-layer="footer" x={CARD_WIDTH / 2} y={FOOTER_Y} fill={paint.footer} fontFamily='system-ui, -apple-system, "Segoe UI", sans-serif'
        fontSize="22" letterSpacing="6" textAnchor="middle" aria-hidden={editor ? 'true' : undefined}>MUSIC TREE</text>

      <g data-postcard-layer="decorations">
        {design.decorations.map((decoration, index) => {
          const selected = editor?.selectedId === decoration.id
          const glyph = <g transform={`translate(${decoration.x - half} ${decoration.y - half}) scale(${scale})`}>
            {editor && <circle data-editor-only="" cx="50" cy="50" r="52" fill="transparent" />}
            <g fill={DECORATION_COLORS[decoration.kind]} stroke="#ffffff" strokeWidth="7" paintOrder="stroke" filter={`url(#${id('sticker-shadow')})`}>
              <Glyph kind={decoration.kind} />
            </g>
          </g>
          if (!editor) return <g key={decoration.id} data-decoration-kind={decoration.kind}>{glyph}</g>
          return <g key={decoration.id} role="button" tabIndex={0} aria-label={editor.labelFor(decoration, index)} aria-pressed={selected}
            className="postcard-movable postcard-decoration" data-decoration-id={decoration.id} data-decoration-kind={decoration.kind} data-selected={selected ? 'true' : undefined}
            onPointerDown={(event) => editor.onDecorationPointerDown(decoration.id, event)}
            onKeyDown={(event) => editor.onDecorationKeyDown(decoration.id, event)}
            onFocus={() => editor.onDecorationFocus(decoration.id)}>
            {selected && <circle data-editor-only="" className="postcard-selection-glow" cx={decoration.x} cy={decoration.y} r={half + 26} fill={`url(#${id('selection-glow')})`} />}
            <FocusRing>
              <circle cx={decoration.x} cy={decoration.y} r={half + 10} fill="none" stroke="#ffffff" strokeWidth="10" />
              <circle cx={decoration.x} cy={decoration.y} r={half + 10} fill="none" stroke="#2563eb" strokeWidth="5" />
            </FocusRing>
            {glyph}
          </g>
        })}
      </g>
    </svg>
  )
}
