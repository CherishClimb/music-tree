import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_COLORS, DECORATION_SIZE, FOOTER_Y, MESSAGE_AREA, MESSAGE_FONT_FAMILY, MESSAGE_LINE_HEIGHT, PHOTO, TREATMENT_PAINT, wrapMessage,
  type Decoration, type DecorationKind, type PostcardDesign, type TreatmentId,
} from './postcardDesign'

// One SVG card, used by the editor (with interaction props) and by the
// composed image (without). Only the card around the photo and the stickers
// on top are drawn here: the captured E0 PNG is placed unaltered. The message
// is rendered as SVG text nodes, so it is always plain text.

const starPath = (() => {
  const points: string[] = []
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? 47 : 21
    const angle = -Math.PI / 2 + index * Math.PI / 5
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)} ${(52 + radius * Math.sin(angle)).toFixed(2)}`)
  }
  return `M${points.join(' L')} Z`
})()

/** Glyphs in a 100 × 100 box. */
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
const DOTS: Record<TreatmentId, ReturnType<typeof snowDots>> = { frost: snowDots(7, 70), night: snowDots(11, 60), cabin: snowDots(5, 34) }

export type PostcardCardEditor = {
  svgRef: Ref<SVGSVGElement>
  selectedId: string | null
  labelFor: (decoration: Decoration, index: number) => string
  onCardPointerDown: (event: PointerEvent<SVGSVGElement>) => void
  onCardPointerMove: (event: PointerEvent<SVGSVGElement>) => void
  onCardPointerEnd: (event: PointerEvent<SVGSVGElement>) => void
  onDecorationPointerDown: (id: string, event: PointerEvent<SVGGElement>) => void
  onDecorationKeyDown: (id: string, event: KeyboardEvent<SVGGElement>) => void
  onDecorationFocus: (id: string) => void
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

export function PostcardCard({ design, imageHref, idPrefix, label, editor }: PostcardCardProps) {
  const paint = TREATMENT_PAINT[design.treatment]
  const id = (name: string) => `${idPrefix}${name}`
  const message = wrapMessage(design.message)
  const lineHeight = message.fontSize * MESSAGE_LINE_HEIGHT
  const firstBaseline = MESSAGE_AREA.y + (MESSAGE_AREA.height - message.lines.length * lineHeight) / 2 + message.fontSize * 0.95
  const half = DECORATION_SIZE / 2
  const scale = DECORATION_SIZE / 100

  return (
    <svg ref={editor?.svgRef} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}
      width={editor ? undefined : CARD_WIDTH} height={editor ? undefined : CARD_HEIGHT}
      className={editor ? 'postcard-card-svg' : undefined} data-treatment={design.treatment} data-postcard-card=""
      data-has-decorations={editor && design.decorations.length > 0 ? 'true' : undefined}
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
      </defs>

      <g data-postcard-layer="scenery" aria-hidden={editor ? 'true' : undefined}>
        <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="36" fill={`url(#${id('background')})`} />
        {paint.glow && <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="36" fill={`url(#${id('glow')})`} />}
        {DOTS[design.treatment].map((dot, index) =>
          <circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={paint.dots.color} opacity={+(dot.o * paint.dots.opacity).toFixed(2)} />)}
        {paint.frame?.map((line) =>
          <rect key={line.inset} x={line.inset} y={line.inset} width={CARD_WIDTH - 2 * line.inset} height={CARD_HEIGHT - 2 * line.inset} rx={Math.max(8, 36 - line.inset / 2)}
            fill="none" stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dash} strokeLinecap="round" />)}
      </g>

      <g data-postcard-layer="photo" aria-hidden={editor ? 'true' : undefined}>
        <rect x={PHOTO.x - 16} y={PHOTO.y - 16} width={PHOTO.width + 32} height={PHOTO.height + 32} rx={PHOTO.radius + 12}
          fill={paint.mat} stroke={paint.matLine} strokeWidth="2" filter={`url(#${id('soft-shadow')})`} />
        <image href={imageHref} x={PHOTO.x} y={PHOTO.y} width={PHOTO.width} height={PHOTO.height} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id('photo-clip')})`} />
        <rect x={PHOTO.x} y={PHOTO.y} width={PHOTO.width} height={PHOTO.height} rx={PHOTO.radius} fill="none" stroke={paint.photoLine} strokeOpacity="0.7" strokeWidth="3" />
      </g>

      <g data-postcard-layer="message" fill={paint.text} fontFamily={MESSAGE_FONT_FAMILY} fontStyle="italic" fontSize={message.fontSize} textAnchor="middle">
        {message.lines.map((line, index) =>
          <text key={index} x={CARD_WIDTH / 2} y={+(firstBaseline + index * lineHeight).toFixed(1)}>{line}</text>)}
      </g>
      <text data-postcard-layer="footer" x={CARD_WIDTH / 2} y={FOOTER_Y} fill={paint.footer} fontFamily='system-ui, -apple-system, "Segoe UI", sans-serif'
        fontSize="22" letterSpacing="6" textAnchor="middle" aria-hidden={editor ? 'true' : undefined}>MUSIC TREE</text>

      <g data-postcard-layer="decorations">
        {design.decorations.map((decoration, index) => {
          const selected = editor?.selectedId === decoration.id
          const glyph = <g transform={`translate(${decoration.x - half} ${decoration.y - half}) scale(${scale})`}>
            {editor && <circle cx="50" cy="50" r="52" fill="transparent" />}
            <g fill={DECORATION_COLORS[decoration.kind]} stroke="#ffffff" strokeWidth="7" paintOrder="stroke" filter={`url(#${id('sticker-shadow')})`}>
              <Glyph kind={decoration.kind} />
            </g>
          </g>
          if (!editor) return <g key={decoration.id} data-decoration-kind={decoration.kind}>{glyph}</g>
          return <g key={decoration.id} role="button" tabIndex={0} aria-label={editor.labelFor(decoration, index)} aria-pressed={selected}
            className="postcard-decoration" data-decoration-id={decoration.id} data-decoration-kind={decoration.kind} data-selected={selected ? 'true' : undefined}
            onPointerDown={(event) => editor.onDecorationPointerDown(decoration.id, event)}
            onKeyDown={(event) => editor.onDecorationKeyDown(decoration.id, event)}
            onFocus={() => editor.onDecorationFocus(decoration.id)}>
            {selected && <circle cx={decoration.x} cy={decoration.y} r={half + 12} fill="none" stroke="#ffffff" strokeWidth="8" />}
            {selected && <circle cx={decoration.x} cy={decoration.y} r={half + 12} fill="none" stroke="#2563eb" strokeWidth="4" strokeDasharray="10 8" />}
            {glyph}
          </g>
        })}
      </g>
    </svg>
  )
}
