// Postcard polish: three illustrated sceneries (Christmas Glow, Ice Palace,
// Enchanted Flower Garden), drawn as original code-native SVG in the card's
// scenery layer. They sit under the photo mat, so they only ever show around
// the frozen captured tree; nothing here reads or redraws the tree, its
// avatar, leaves, fruits or friends. Every shape is deterministic, so the
// editor, the preview and the downloaded PNG are identical. Paint references
// are local (url(#…)) and there are no images or fonts.
import type { ReactNode } from 'react'
import { CARD_HEIGHT, CARD_WIDTH, type TreatmentId } from './postcardDesign'

type SceneProps = { treatment: TreatmentId; id: (name: string) => string }
type Pt = readonly [number, number]

// ---------------------------------------------------------------------------
// Small geometry helpers
// ---------------------------------------------------------------------------

function seeded(seed: number) {
  let state = seed
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648 }
}
const f = (value: number) => +value.toFixed(1)
const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t ** 2 * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t ** 2 * b[1],
]
const cubic = (a: Pt, c1: Pt, c2: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t
  return [
    u ** 3 * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * b[0],
    u ** 3 * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * b[1],
  ]
}
const cubicAngle = (a: Pt, c1: Pt, c2: Pt, b: Pt, t: number) => {
  const [x0, y0] = cubic(a, c1, c2, b, Math.max(0, t - 0.01))
  const [x1, y1] = cubic(a, c1, c2, b, Math.min(1, t + 0.01))
  return Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI
}
const range = (count: number) => Array.from({ length: count }, (_, index) => index)
/** A four-pointed sparkle centred at (x, y). */
const sparklePath = (x: number, y: number, r: number) => {
  const w = r * 0.28
  return `M${f(x)} ${f(y - r)} Q${f(x + w)} ${f(y - w)} ${f(x + r)} ${f(y)} Q${f(x + w)} ${f(y + w)} ${f(x)} ${f(y + r)} Q${f(x - w)} ${f(y + w)} ${f(x - r)} ${f(y)} Q${f(x - w)} ${f(y - w)} ${f(x)} ${f(y - r)} Z`
}
const Mirror = ({ children }: { children: ReactNode }) => <>{children}<g transform={`translate(${CARD_WIDTH} 0) scale(-1 1)`}>{children}</g></>

/** Points of the card's margins (outside the photo mat), for scattering sparkles and glows. */
function marginPoints(seed: number, count: number) {
  const next = seeded(seed)
  const points: { x: number; y: number; s: number }[] = []
  while (points.length < count) {
    const x = 16 + next() * (CARD_WIDTH - 32)
    const y = 16 + next() * (CARD_HEIGHT - 32)
    const inMat = x > 70 && x < 930 && y > 90 && y < 1070
    if (!inMat) points.push({ x: f(x), y: f(y), s: next() })
  }
  return points
}

// ---------------------------------------------------------------------------
// Christmas Glow: strings of warm lights, holly, bows, presents in the snow
// ---------------------------------------------------------------------------

const LIGHT_COLORS = ['#ff5a5f', '#ffd23f', '#5fd36d', '#55b6ff', '#ff9ad2'] as const
type Bulb = { x: number; y: number; angle: number; color: string }

function bulbsOnQuad(a: Pt, c: Pt, b: Pt, count: number, offset: number): Bulb[] {
  return range(count).map((index) => {
    const t = (index + 0.5) / count
    const [x, y] = quad(a, c, b, t)
    const [x0, y0] = quad(a, c, b, Math.max(0, t - 0.01))
    const [x1, y1] = quad(a, c, b, Math.min(1, t + 0.01))
    const tangent = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI
    // Bulbs hang below the wire, tilted a little with it.
    return { x: f(x), y: f(y), angle: f(tangent * 0.5), color: LIGHT_COLORS[(index + offset) % LIGHT_COLORS.length] }
  })
}

const CHRISTMAS_TOP: readonly (readonly [Pt, Pt, Pt])[] = [
  [[-20, 18], [250, 150], [500, 26]],
  [[500, 26], [750, 150], [1020, 18]],
]
const CHRISTMAS_SIDE: readonly (readonly [Pt, Pt, Pt])[] = [
  [[30, 40], [86, 300], [34, 560]],
  [[34, 560], [86, 820], [36, 1080]],
]

function hollyLeaf(length: number, width: number) {
  const points: string[] = []
  const steps = 6
  for (let i = 0; i <= steps; i += 1) {
    const x = -length / 2 + length * i / steps
    const y = i === 0 || i === steps ? 0 : (i % 2 === 1 ? -width / 2 : -width * 0.28)
    points.push(`${f(x)} ${f(y)}`)
  }
  for (let i = steps - 1; i > 0; i -= 1) {
    const x = -length / 2 + length * i / steps
    const y = i % 2 === 1 ? width / 2 : width * 0.28
    points.push(`${f(x)} ${f(y)}`)
  }
  return `M${points.join(' L')} Z`
}
const HOLLY_LEAF = hollyLeaf(62, 30)

function Holly({ x, y, rotate }: { x: number; y: number; rotate: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
    <path d={HOLLY_LEAF} transform="translate(-26 0) rotate(-18)" fill="#2f8a4c" stroke="#1d5c32" strokeWidth="2" strokeLinejoin="round" />
    <path d={HOLLY_LEAF} transform="translate(26 0) rotate(18)" fill="#3a9c58" stroke="#1d5c32" strokeWidth="2" strokeLinejoin="round" />
    <path d="M-50 0 H50" stroke="#1d5c32" strokeWidth="2" opacity="0.6" />
    {([[-8, -6], [8, -6], [0, 8]] as const).map(([bx, by], index) => <g key={index}>
      <circle cx={bx} cy={by} r="10" fill="#d7263d" stroke="#8f1426" strokeWidth="1.5" />
      <circle cx={bx - 3} cy={by - 3} r="3" fill="#ffffff" opacity="0.7" />
    </g>)}
  </g>
}

function Bow({ x, y, scale, color, knot }: { x: number; y: number; scale: number; color: string; knot: string }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} strokeLinejoin="round">
    <path d="M-4 6 L-20 42 L-10 38 L-4 48 L4 10 Z" fill={color} stroke={knot} strokeWidth="2" />
    <path d="M4 6 L20 42 L10 38 L4 48 L-4 10 Z" fill={color} stroke={knot} strokeWidth="2" />
    <path d="M0 0 C-14 -26 -40 -20 -36 0 C-40 20 -14 26 0 0 Z" fill={color} stroke={knot} strokeWidth="2" />
    <path d="M0 0 C14 -26 40 -20 36 0 C40 20 14 26 0 0 Z" fill={color} stroke={knot} strokeWidth="2" />
    <circle r="8" fill={knot} />
  </g>
}

function Present({ x, y, width, height, box, ribbon, knot }: { x: number; y: number; width: number; height: number; box: string; ribbon: string; knot: string }) {
  return <g>
    <rect x={x} y={y} width={width} height={height} rx="6" fill={box} stroke="#000000" strokeOpacity="0.14" strokeWidth="2" />
    <rect x={x} y={y} width={width} height={height * 0.22} rx="6" fill="#ffffff" opacity="0.18" />
    <rect x={x + width / 2 - 7} y={y} width="14" height={height} fill={ribbon} />
    <rect x={x} y={y + height * 0.38} width={width} height="12" fill={ribbon} />
    <Bow x={x + width / 2} y={y - 2} scale={0.62} color={ribbon} knot={knot} />
  </g>
}

function ChristmasDefs({ id }: { id: SceneProps['id'] }) {
  return <>
    <filter id={id('xmas-glow')} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7" /></filter>
    <filter id={id('xmas-bokeh')} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="14" /></filter>
    <linearGradient id={id('xmas-snow')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="1" stopColor="#d9ebe4" />
    </linearGradient>
  </>
}

function ChristmasArt({ id }: { id: SceneProps['id'] }) {
  const bokeh = marginPoints(23, 22)
  const bulbs = [
    ...CHRISTMAS_TOP.flatMap(([a, c, b], index) => bulbsOnQuad(a, c, b, 8, index * 3)),
    ...CHRISTMAS_SIDE.flatMap(([a, c, b], index) => bulbsOnQuad(a, c, b, 7, index * 2 + 1)),
    ...CHRISTMAS_SIDE.flatMap(([a, c, b], index) => bulbsOnQuad([CARD_WIDTH - a[0], a[1]], [CARD_WIDTH - c[0], c[1]], [CARD_WIDTH - b[0], b[1]], 7, index * 2 + 3)),
  ]
  const wires = [...CHRISTMAS_TOP, ...CHRISTMAS_SIDE, ...CHRISTMAS_SIDE.map(([a, c, b]) => [[CARD_WIDTH - a[0], a[1]], [CARD_WIDTH - c[0], c[1]], [CARD_WIDTH - b[0], b[1]]] as const)]
  const sparkles = marginPoints(29, 16)
  return <g data-scene="christmas">
    {bokeh.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={f(18 + point.s * 26)} fill={['#ffcf6e', '#ff7b6b', '#ffe6a8'][index % 3]}
      opacity={f(0.16 + point.s * 0.18)} filter={`url(#${id('xmas-bokeh')})`} />)}
    <path d={`M0 1362 Q180 1330 380 1356 Q560 1380 720 1352 Q880 1326 ${CARD_WIDTH} 1350 L${CARD_WIDTH} ${CARD_HEIGHT} L0 ${CARD_HEIGHT} Z`} fill={`url(#${id('xmas-snow')})`} opacity="0.95" />
    <Present x={20} y={1252} width={112} height={104} box="#c8323f" ribbon="#f4c84a" knot="#b8862a" />
    <Present x={120} y={1296} width={74} height={66} box="#f0b73d" ribbon="#2f8a4c" knot="#1d5c32" />
    <Present x={CARD_WIDTH - 132} y={1252} width={112} height={104} box="#2f7fc8" ribbon="#ffffff" knot="#c9d8e6" />
    <Present x={CARD_WIDTH - 194} y={1296} width={74} height={66} box="#3a9c58" ribbon="#d7263d" knot="#8f1426" />
    {wires.map(([a, c, b], index) => <path key={index} d={`M${a[0]} ${a[1]} Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`} fill="none" stroke="#14331f" strokeWidth="3" strokeLinecap="round" opacity="0.9" />)}
    {bulbs.map((bulb, index) => <g key={index} transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.angle})`}>
      <circle cy="15" r="20" fill={bulb.color} opacity="0.55" filter={`url(#${id('xmas-glow')})`} />
      <rect x="-5" y="-2" width="10" height="9" rx="2" fill="#2b3a2c" />
      <ellipse cy="17" rx="8" ry="12" fill={bulb.color} />
      <ellipse cx="-3" cy="13" rx="2.5" ry="4.5" fill="#ffffff" opacity="0.65" />
    </g>)}
    <Holly x={70} y={44} rotate={-12} />
    <Holly x={CARD_WIDTH - 70} y={44} rotate={12} />
    <Bow x={500} y={30} scale={1} color="#d7263d" knot="#8f1426" />
    {sparkles.map((point, index) => <path key={index} d={sparklePath(point.x, point.y, 6 + point.s * 9)} fill="#fff1c4" opacity={f(0.55 + point.s * 0.4)} />)}
  </g>
}

// ---------------------------------------------------------------------------
// Ice Palace: auroras, icicles, crystal towers with glowing windows
// ---------------------------------------------------------------------------

function crystal(x: number, base: number, height: number, width: number, tilt: number) {
  const shoulder = base - height + width * 0.7
  return {
    outline: `M${f(x - width / 2)} ${base} L${f(x - width / 2)} ${f(shoulder)} L${f(x)} ${f(base - height)} L${f(x + width / 2)} ${f(shoulder)} L${f(x + width / 2)} ${base} Z`,
    facet: `M${f(x)} ${base} L${f(x)} ${f(base - height)} L${f(x + width / 2)} ${f(shoulder)} L${f(x + width / 2)} ${base} Z`,
    transform: `rotate(${tilt} ${f(x)} ${base})`,
  }
}
const CRYSTALS = [
  crystal(250, 1404, 70, 26, -18), crystal(282, 1404, 104, 34, -4), crystal(318, 1404, 60, 24, 16),
  crystal(682, 1404, 64, 24, -14), crystal(716, 1404, 98, 32, 4), crystal(750, 1404, 66, 26, 20),
  crystal(36, 1104, 54, 22, -10), crystal(964, 1104, 50, 22, 10),
]

function Tower({ x, top, width, roof, id, window: hasWindow = true }: { x: number; top: number; width: number; roof: number; id: SceneProps['id']; window?: boolean }) {
  const left = x - width / 2
  return <g>
    <rect x={left} y={top} width={width} height={CARD_HEIGHT - top} fill={`url(#${id('ice-wall')})`} stroke="#ffffff" strokeOpacity="0.8" strokeWidth="2" />
    <rect x={left} y={top} width={width * 0.42} height={CARD_HEIGHT - top} fill="#ffffff" opacity="0.28" />
    <path d={`M${left - 8} ${top} L${x} ${top - roof} L${left + width + 8} ${top} Z`} fill={`url(#${id('ice-roof')})`} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2" strokeLinejoin="round" />
    <path d={`M${x} ${top - roof} L${left + width + 8} ${top} L${x} ${top} Z`} fill="#6c5fc4" opacity="0.22" />
    <path d={sparklePath(x, top - roof - 10, 12)} fill="#ffffff" />
    {hasWindow && <>
      <path d={`M${x - 13} ${top + 70} V${top + 44} A13 13 0 0 1 ${x + 13} ${top + 44} V${top + 70} Z`} fill="#ffe9a8" opacity="0.9" filter={`url(#${id('ice-window-glow')})`} />
      <path d={`M${x - 10} ${top + 68} V${top + 45} A10 10 0 0 1 ${x + 10} ${top + 45} V${top + 68} Z`} fill="#fff6d6" />
    </>}
  </g>
}

function IceDefs({ id }: { id: SceneProps['id'] }) {
  return <>
    <linearGradient id={id('aurora')} x1="0" y1="0" x2={CARD_WIDTH} y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#7dffc4" />
      <stop offset="0.45" stopColor="#5fe3ff" />
      <stop offset="0.75" stopColor="#9d8bff" />
      <stop offset="1" stopColor="#ff9be6" />
    </linearGradient>
    <linearGradient id={id('aurora-side')} x1="0" y1="0" x2="0" y2={CARD_HEIGHT} gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#7dffc4" />
      <stop offset="0.5" stopColor="#5fe3ff" />
      <stop offset="1" stopColor="#9d8bff" stopOpacity="0" />
    </linearGradient>
    <filter id={id('aurora-blur')} filterUnits="userSpaceOnUse" x="-100" y="-100" width={CARD_WIDTH + 200} height={CARD_HEIGHT + 200}><feGaussianBlur stdDeviation="16" /></filter>
    <filter id={id('ice-window-glow')} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="6" /></filter>
    <linearGradient id={id('ice-wall')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#f2fcff" />
      <stop offset="1" stopColor="#8fc9e8" />
    </linearGradient>
    <linearGradient id={id('ice-roof')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="1" stopColor="#b8b0f2" />
    </linearGradient>
    <linearGradient id={id('icicle')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
      <stop offset="1" stopColor="#a9e2f7" stopOpacity="0.75" />
    </linearGradient>
    <linearGradient id={id('crystal')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#e9fbff" />
      <stop offset="1" stopColor="#7cc6e6" />
    </linearGradient>
  </>
}

const ICICLES = (() => {
  const next = seeded(31)
  const items: { x: number; width: number; length: number }[] = []
  for (let x = 60; x < CARD_WIDTH - 60;) {
    const width = 16 + next() * 18
    items.push({ x: f(x), width: f(width), length: f(18 + next() * 48) })
    x += width + 4 + next() * 10
  }
  return items
})()

function IceArt({ id }: { id: SceneProps['id'] }) {
  const sparkles = marginPoints(37, 26)
  return <g data-scene="ice">
    <g filter={`url(#${id('aurora-blur')})`} fill="none" strokeLinecap="round">
      <path d="M-60 70 C160 -10 330 150 540 60 S860 -20 1060 80" stroke={`url(#${id('aurora')})`} strokeWidth="70" opacity="0.7" />
      <path d="M-60 120 C200 40 360 190 560 110 S880 40 1060 140" stroke={`url(#${id('aurora')})`} strokeWidth="36" opacity="0.45" />
      <path d="M36 60 C70 330 0 620 44 900 S30 1120 40 1200" stroke={`url(#${id('aurora-side')})`} strokeWidth="56" opacity="0.6" />
      <path d={`M${CARD_WIDTH - 36} 60 C${CARD_WIDTH - 70} 330 ${CARD_WIDTH} 620 ${CARD_WIDTH - 44} 900 S${CARD_WIDTH - 30} 1120 ${CARD_WIDTH - 40} 1200`} stroke={`url(#${id('aurora-side')})`} strokeWidth="56" opacity="0.6" />
    </g>
    {ICICLES.map((icicle, index) => <path key={index} d={`M${icicle.x} 0 L${f(icicle.x + icicle.width)} 0 L${f(icicle.x + icicle.width * 0.55)} ${icicle.length} Z`}
      fill={`url(#${id('icicle')})`} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" strokeLinejoin="round" />)}
    <path d={`M0 0 H${CARD_WIDTH} V10 Q750 22 500 12 Q250 2 0 14 Z`} fill="#ffffff" opacity="0.85" />
    <Mirror>
      <Tower x={58} top={1150} width={64} roof={118} id={id} />
      <Tower x={150} top={1236} width={88} roof={96} id={id} />
      <Tower x={222} top={1300} width={40} roof={64} id={id} window={false} />
    </Mirror>
    <path d={`M0 1372 Q250 1350 500 1366 Q750 1382 ${CARD_WIDTH} 1356 L${CARD_WIDTH} ${CARD_HEIGHT} L0 ${CARD_HEIGHT} Z`} fill="#e6f7ff" opacity="0.95" />
    {CRYSTALS.map((item, index) => <g key={index} transform={item.transform}>
      <path d={item.outline} fill={`url(#${id('crystal')})`} stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
      <path d={item.facet} fill="#5d7fd6" opacity="0.25" />
    </g>)}
    {sparkles.map((point, index) => <path key={index} d={sparklePath(point.x, point.y, 5 + point.s * 11)} fill="#ffffff" opacity={f(0.5 + point.s * 0.5)} />)}
  </g>
}

// ---------------------------------------------------------------------------
// Enchanted Flower Garden: blossoming vines, tall flowers, butterflies, fireflies
// ---------------------------------------------------------------------------

const BLOSSOM_COLORS = ['#f49ac1', '#ffb38a', '#b99cf0', '#ffe07a', '#ff8fa3'] as const

function Blossom({ x, y, r, color, rotate = 0 }: { x: number; y: number; r: number; color: string; rotate?: number }) {
  return <g transform={`translate(${f(x)} ${f(y)}) rotate(${f(rotate)})`}>
    {range(5).map((index) => <ellipse key={index} cx="0" cy={f(-r * 0.62)} rx={f(r * 0.46)} ry={f(r * 0.62)} fill={color} stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.8"
      transform={`rotate(${index * 72})`} />)}
    <circle r={f(r * 0.32)} fill="#ffd24d" stroke="#f0a830" strokeWidth="1.5" />
  </g>
}

function Leaf({ x, y, angle, size }: { x: number; y: number; angle: number; size: number }) {
  return <path d={`M0 0 Q${f(size * 0.5)} ${f(-size * 0.42)} ${size} 0 Q${f(size * 0.5)} ${f(size * 0.42)} 0 0 Z`} transform={`translate(${f(x)} ${f(y)}) rotate(${f(angle)})`}
    fill="#7cc06a" stroke="#4f8f45" strokeWidth="1.5" />
}

type Curve = readonly [Pt, Pt, Pt, Pt]
const GARDEN_VINES: readonly Curve[] = [
  [[-20, 58], [180, -10], [320, 120], [500, 52]],
  [[500, 52], [680, -16], [820, 120], [1020, 58]],
  [[38, 1120], [0, 860], [84, 640], [40, 420]],
  [[40, 420], [0, 260], [70, 150], [54, 60]],
]

function Vine({ curve, seed }: { curve: Curve; seed: number }) {
  const next = seeded(seed)
  const [a, c1, c2, b] = curve
  return <g>
    <path d={`M${a[0]} ${a[1]} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${b[0]} ${b[1]}`} fill="none" stroke="#5c9a4e" strokeWidth="6" strokeLinecap="round" />
    {range(9).map((index) => {
      const t = (index + 0.5) / 9
      const [x, y] = cubic(a, c1, c2, b, t)
      const angle = cubicAngle(a, c1, c2, b, t)
      return <Leaf key={index} x={x} y={y} angle={angle + (index % 2 === 0 ? -50 : 50) + (next() - 0.5) * 20} size={26 + next() * 10} />
    })}
    {range(4).map((index) => {
      const [x, y] = cubic(a, c1, c2, b, (index + 0.3 + next() * 0.4) / 4)
      return <Blossom key={index} x={x} y={y} r={18 + next() * 8} color={BLOSSOM_COLORS[(seed + index) % BLOSSOM_COLORS.length]} rotate={next() * 72} />
    })}
  </g>
}

function Tulip({ x, top, color }: { x: number; top: number; color: string }) {
  return <g>
    <path d={`M${x} ${CARD_HEIGHT} Q${x - 6} ${f((CARD_HEIGHT + top) / 2)} ${x} ${top}`} fill="none" stroke="#5c9a4e" strokeWidth="5" />
    <Leaf x={x} y={top + 90} angle={-120} size={46} />
    <path d={`M${x - 18} ${top - 26} L${x - 9} ${top - 10} L${x} ${top - 30} L${x + 9} ${top - 10} L${x + 18} ${top - 26} Q${x + 20} ${top + 6} ${x} ${top + 8} Q${x - 20} ${top + 6} ${x - 18} ${top - 26} Z`}
      fill={color} stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
  </g>
}

function Daisy({ x, top }: { x: number; top: number }) {
  return <g>
    <path d={`M${x} ${CARD_HEIGHT} Q${x + 8} ${f((CARD_HEIGHT + top) / 2)} ${x} ${top}`} fill="none" stroke="#5c9a4e" strokeWidth="4" />
    <Leaf x={x} y={top + 70} angle={-50} size={38} />
    <g transform={`translate(${x} ${top})`}>
      {range(12).map((index) => <ellipse key={index} cy="-15" rx="5.5" ry="14" fill="#ffffff" stroke="#e7d9ef" strokeWidth="1" transform={`rotate(${index * 30})`} />)}
      <circle r="9" fill="#ffc93c" stroke="#f0a830" strokeWidth="1.5" />
    </g>
  </g>
}

function Bells({ x, top, color }: { x: number; top: number; color: string }) {
  return <g>
    <path d={`M${x} ${CARD_HEIGHT} C${x - 4} ${top + 80} ${x + 4} ${top + 20} ${x + 26} ${top}`} fill="none" stroke="#5c9a4e" strokeWidth="4" />
    {([[x + 2, top + 54], [x + 10, top + 24], [x + 26, top + 4]] as const).map(([bx, by], index) =>
      <path key={index} d={`M${bx - 10} ${by + 18} Q${bx - 11} ${by} ${bx} ${by} Q${bx + 11} ${by} ${bx + 10} ${by + 18} L${bx + 13} ${by + 22} L${bx - 13} ${by + 22} Z`}
        fill={color} stroke="#ffffff" strokeWidth="1.5" strokeLinejoin="round" />)}
  </g>
}

function Butterfly({ x, y, rotate, wings }: { x: number; y: number; rotate: number; wings: readonly [string, string] }) {
  return <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
    <ellipse cx="-14" cy="-10" rx="16" ry="20" transform="rotate(-25 -14 -10)" fill={wings[0]} stroke="#ffffff" strokeWidth="2" />
    <ellipse cx="14" cy="-10" rx="16" ry="20" transform="rotate(25 14 -10)" fill={wings[0]} stroke="#ffffff" strokeWidth="2" />
    <ellipse cx="-10" cy="13" rx="10" ry="13" transform="rotate(20 -10 13)" fill={wings[1]} stroke="#ffffff" strokeWidth="2" />
    <ellipse cx="10" cy="13" rx="10" ry="13" transform="rotate(-20 10 13)" fill={wings[1]} stroke="#ffffff" strokeWidth="2" />
    <circle cx="-14" cy="-12" r="4" fill="#ffffff" opacity="0.8" />
    <circle cx="14" cy="-12" r="4" fill="#ffffff" opacity="0.8" />
    <rect x="-3" y="-20" width="6" height="40" rx="3" fill="#5b3a5a" />
    <path d="M-2 -20 Q-8 -32 -12 -34 M2 -20 Q8 -32 12 -34" stroke="#5b3a5a" strokeWidth="2" fill="none" strokeLinecap="round" />
  </g>
}

const GRASS = (() => {
  const next = seeded(41)
  return range(70).map((index) => {
    const x = f(index * (CARD_WIDTH / 69))
    // Tall at the corners, low under the footer.
    const edge = Math.abs(x - CARD_WIDTH / 2) / (CARD_WIDTH / 2)
    const height = f(18 + edge ** 2.2 * 80 + next() * 18)
    const lean = f((next() - 0.5) * 18)
    return { x, height, lean, color: ['#7fbf6a', '#62a85a', '#98d17e'][index % 3] }
  })
})()

function GardenDefs({ id }: { id: SceneProps['id'] }) {
  return <>
    <filter id={id('firefly')} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" /></filter>
    <linearGradient id={id('meadow')} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#c8e9b4" />
      <stop offset="1" stopColor="#9fd18a" />
    </linearGradient>
  </>
}

function GardenArt({ id }: { id: SceneProps['id'] }) {
  const fireflies = marginPoints(43, 18)
  return <g data-scene="garden">
    {fireflies.map((point, index) => <g key={index}>
      <circle cx={point.x} cy={point.y} r={f(9 + point.s * 8)} fill="#ffe680" opacity="0.6" filter={`url(#${id('firefly')})`} />
      <circle cx={point.x} cy={point.y} r={f(2.5 + point.s * 2)} fill="#fffbe0" />
    </g>)}
    <path d={`M0 1360 Q250 1376 500 1384 Q750 1376 ${CARD_WIDTH} 1360 L${CARD_WIDTH} ${CARD_HEIGHT} L0 ${CARD_HEIGHT} Z`} fill={`url(#${id('meadow')})`} />
    {GRASS.map((blade, index) => <path key={index} d={`M${f(blade.x - 5)} ${CARD_HEIGHT} Q${f(blade.x + blade.lean / 2)} ${f(CARD_HEIGHT - blade.height / 2)} ${f(blade.x + blade.lean)} ${f(CARD_HEIGHT - blade.height)} Q${f(blade.x + blade.lean / 3)} ${f(CARD_HEIGHT - blade.height / 2)} ${f(blade.x + 5)} ${CARD_HEIGHT} Z`}
      fill={blade.color} />)}
    <Vine curve={GARDEN_VINES[0]} seed={1} />
    <Vine curve={GARDEN_VINES[1]} seed={2} />
    <Vine curve={GARDEN_VINES[2]} seed={3} />
    <Vine curve={GARDEN_VINES[3]} seed={4} />
    <g transform={`translate(${CARD_WIDTH} 0) scale(-1 1)`}>
      <Vine curve={GARDEN_VINES[2]} seed={5} />
      <Vine curve={GARDEN_VINES[3]} seed={6} />
    </g>
    <Tulip x={40} top={1200} color="#ff8fa3" />
    <Daisy x={92} top={1240} />
    <Bells x={130} top={1262} color="#b99cf0" />
    <Tulip x={186} top={1296} color="#ffb38a" />
    <Tulip x={CARD_WIDTH - 40} top={1196} color="#b99cf0" />
    <Daisy x={CARD_WIDTH - 98} top={1236} />
    <Bells x={CARD_WIDTH - 160} top={1270} color="#f49ac1" />
    <Tulip x={CARD_WIDTH - 190} top={1300} color="#ffe07a" />
    <Blossom x={500} y={46} r={30} color="#f49ac1" />
    <Butterfly x={44} y={760} rotate={-14} wings={['#b99cf0', '#f49ac1']} />
    <Butterfly x={CARD_WIDTH - 44} y={300} rotate={18} wings={['#ffb38a', '#ffe07a']} />
  </g>
}

// ---------------------------------------------------------------------------

/** Paint definitions for the illustrated scene, if the treatment has one. */
export function SceneDefs({ treatment, id }: SceneProps) {
  switch (treatment) {
    case 'christmas': return <ChristmasDefs id={id} />
    case 'ice': return <IceDefs id={id} />
    case 'garden': return <GardenDefs id={id} />
    default: return null
  }
}

/** The illustrated scene, clipped to the card; nothing for the three original treatments. */
export function SceneArt({ treatment, id }: SceneProps) {
  let art: ReactNode
  switch (treatment) {
    case 'christmas': art = <ChristmasArt id={id} />; break
    case 'ice': art = <IceArt id={id} />; break
    case 'garden': art = <GardenArt id={id} />; break
    default: return null
  }
  return <>
    <clipPath id={id('scene-clip')}><rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="36" /></clipPath>
    <g clipPath={`url(#${id('scene-clip')})`}>{art}</g>
  </>
}
