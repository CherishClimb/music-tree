// Paints the Postcard Studio's twelve backgrounds (scenery only, no tree,
// characters, frame or text) on a canvas: four natural and eight magical ones.
// Three of those also use art.js; the last four are the PO's own pictures from
// artwork/, fitted to the card (see artwork/README.md). Deterministic: same code,
// same picture. Run by render.mjs, which loads art.js and the pictures first; the
// results are kept in src/memories/postcards/scenes.
const W = 1000, H = 1400
let seed = 1
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const range = (a, b) => a + rnd() * (b - a)
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c }

/** Smooth fractal value noise, 0..1, as a Float32Array. */
function fbm(cell, octaves) {
  const out = new Float32Array(W * H); let amp = 1, total = 0
  for (let o = 0; o < octaves; o++, cell /= 2, amp *= 0.5) {
    const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2
    const grid = Float32Array.from({ length: gw * gh }, rnd)
    for (let y = 0; y < H; y++) {
      const gy = Math.floor(y / cell), fy = y / cell - gy, sy = fy * fy * (3 - 2 * fy)
      for (let x = 0; x < W; x++) {
        const gx = Math.floor(x / cell), fx = x / cell - gx, sx = fx * fx * (3 - 2 * fx), i = gy * gw + gx
        out[y * W + x] += amp * ((grid[i] * (1 - sx) + grid[i + 1] * sx) * (1 - sy) + (grid[i + gw] * (1 - sx) + grid[i + gw + 1] * sx) * sy)
      }
    }
    total += amp
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
const deform = (points, rounds, variance) => {
  for (let r = 0; r < rounds; r++) {
    const next = []
    points.forEach(([x, y], i) => {
      const [x2, y2] = points[(i + 1) % points.length], d = Math.hypot(x2 - x, y2 - y) * variance
      next.push([x, y], [(x + x2) / 2 + gauss() * d, (y + y2) / 2 + gauss() * d])
    })
    points = next
  }
  return points
}
const trace = (ctx, points) => { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath() }
const blob = (cx, cy, rx, ry, n = 9) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [cx + Math.cos(a) * rx * range(0.8, 1.15), cy + Math.sin(a) * ry * range(0.8, 1.15)] })

/** One pigment wash: many thin, differently deformed layers, then granulated and lifted by noise. */
function wash(target, shape, color, { strength = 0.5, layers = 26, variance = 0.22, lift = 0.75, cell = 190, fadeBottom } = {}) {
  const c = layer(), ctx = c.getContext('2d')
  const base = deform(shape, 2, variance)
  // Only coverage is accumulated; the exact pigment is applied below (thin layers would round its hue).
  ctx.fillStyle = '#000'
  for (let i = 0; i < layers; i++) { ctx.globalAlpha = 1 - (1 - strength) ** (1.6 / layers); trace(ctx, deform(base, 3, variance * 0.8)); ctx.fill() }
  const image = ctx.getImageData(0, 0, W, H), big = fbm(cell, 4), fine = fbm(7, 2), pigment = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  for (let i = 0; i < W * H; i++) {
    const n = Math.min(1, Math.max(0, (big[i] - 0.28) * 2.1))
    let a = image.data[i * 4 + 3] * (1 - lift + lift * n) * (0.9 + 0.2 * fine[i])
    if (fadeBottom) { const y = Math.floor(i / W); a *= Math.min(1, Math.max(0, (fadeBottom[1] - y + (big[i] - 0.5) * 170) / (fadeBottom[1] - fadeBottom[0]))) }
    image.data[i * 4 + 3] = a
  }
  const under = target.getImageData(0, 0, W, H)
  for (let i = 0; i < W * H; i++) {
    const a = image.data[i * 4 + 3] / 255
    // Multiply, as transparent pigment does, with a half-step dither against banding.
    if (a > 0) for (let k = 0; k < 3; k++) { const d = under.data[i * 4 + k]; under.data[i * 4 + k] = Math.round(d * (1 - a + a * pigment[k] / 255) + rnd() - 0.5) }
  }
  target.putImageData(under, 0, 0)
}
/** Small painted shape: a few translucent layers with a slightly darker rim. */
function dab(ctx, points, color, alpha = 0.6, variance = 0.07) {
  ctx.save(); ctx.fillStyle = color
  for (let i = 0; i < 4; i++) { ctx.globalAlpha = alpha / 2.6; trace(ctx, deform(points, 2, variance)); ctx.fill() }
  ctx.globalAlpha = alpha * 0.35; ctx.strokeStyle = color; ctx.lineWidth = 1.3; trace(ctx, deform(points, 2, variance)); ctx.stroke(); ctx.restore()
}
const place = (points, x, y, angle, s = 1) => points.map(([px, py]) => [x + (px * Math.cos(angle) - py * Math.sin(angle)) * s, y + (px * Math.sin(angle) + py * Math.cos(angle)) * s])
const PETAL = [[0, 0], [-7, -8], [-8, -18], [-3, -25], [0, -22], [3, -25], [8, -18], [7, -8]]
const LONG_PETAL = [[0, 0], [-3.4, -9], [-3.6, -20], [0, -25], [3.6, -20], [3.4, -9]]
const LEAF = [[0, 0], [-8, -12], [-9, -26], [0, -46], [9, -26], [8, -12]]
function stroke(ctx, pts, color, width, alpha = 0.7) {
  ctx.save(); ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.quadraticCurveTo(...pts[1], ...pts[2]); ctx.stroke(); ctx.restore()
}
function flower(ctx, x, y, s, petals, shape, color, heart, alpha = 0.6) {
  const turn = range(0, 6)
  for (let i = 0; i < petals; i++) dab(ctx, place(shape, x, y, turn + i / petals * 2 * Math.PI, s * range(0.92, 1.06)), color, alpha)
  dab(ctx, blob(x, y, 4.6 * s, 4.2 * s), heart, 0.85)
}
/** Daisies need white petals: lift the paper first, then tint softly. */
function daisy(ctx, x, y, s) {
  const turn = range(0, 6)
  for (let i = 0; i < 11; i++) {
    const p = place(LONG_PETAL, x, y, turn + i / 11 * 2 * Math.PI, s)
    ctx.save(); ctx.globalAlpha = 0.92; ctx.fillStyle = '#fffdf6'; trace(ctx, p); ctx.fill(); ctx.globalAlpha = 0.4; ctx.strokeStyle = '#a9ad92'; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore()
  }
  dab(ctx, blob(x, y, 6 * s, 5.4 * s), '#e3b64f', 0.95)
}
function tuft(ctx, x, y, n, height, color, spread = 46) {
  for (let i = 0; i < n; i++) { const lean = gauss() * spread * 0.6, h = height * range(0.5, 1.1), sx = x + gauss() * spread * 0.45; stroke(ctx, [[sx, y + range(-4, 4)], [sx + lean * 0.2, y - h * 0.6], [sx + lean, y - h]], color, range(1.2, 3), range(0.3, 0.65)) }
}
function fallenLeaf(ctx, x, y, angle, s, color) {
  dab(ctx, place(LEAF, x, y, angle, s), color, 0.62, 0.05)
  const [a, m, b] = place([[0, 9], [1.5, -18], [0, -42]], x, y, angle, s); stroke(ctx, [a, m, b], '#8a6148', 1.3, 0.55)
}
function snowflake(ctx, x, y, r, color, alpha) {
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.1, at = (d, t = a) => [x + Math.cos(t) * d, y + Math.sin(t) * d]
    stroke(ctx, [[x, y], at(r / 2), at(r)], color, r / 13, alpha)
    for (const side of [-1, 1]) for (const d of [0.45, 0.7]) { const p = at(r * d); stroke(ctx, [p, p, [p[0] + Math.cos(a + side * 0.9) * r * 0.24, p[1] + Math.sin(a + side * 0.9) * r * 0.24]], color, r / 16, alpha) }
  }
}
function cottonTwig(ctx, x, y, s, flip = 1) {
  const tips = [[-26, -70], [-8, -100], [16, -84], [34, -56], [-34, -40]]
  for (const [tx, ty] of tips) stroke(ctx, [[x, y], [x + tx * 0.1 * flip * s, y + ty * 0.6 * s], [x + tx * flip * s, y + ty * s]], '#9a8f86', 1.8, 0.55)
  for (const [tx, ty] of tips) { ctx.save(); ctx.globalAlpha = 0.95; ctx.fillStyle = '#fffefb'; ctx.beginPath(); ctx.arc(x + tx * flip * s, y + ty * s, 7.5 * s, 0, 7); ctx.fill(); ctx.globalAlpha = 0.4; ctx.strokeStyle = '#a7a6ad'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore() }
}
const hill = (left, mid, right, bottom) => [[-60, left], [170, (left + mid) / 2 - 12], [400, mid - 14], [640, mid], [830, (mid + right) / 2 + 4], [W + 60, right], [W + 60, bottom], [500, bottom + 20], [-60, bottom]]
function paper(ctx, color, bottom = color) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, color); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
}
/** Cold-pressed paper tooth over everything. */
function grain(ctx, amount = 7) {
  const image = ctx.getImageData(0, 0, W, H), tooth = fbm(5, 2), soft = fbm(60, 2)
  for (let i = 0; i < W * H; i++) { const d = (tooth[i] - 0.5) * amount * 2 + (soft[i] - 0.5) * 5; for (let k = 0; k < 3; k++) image.data[i * 4 + k] += d }
  ctx.putImageData(image, 0, 0)
}
/** Draws the (already decoded) artwork with the paper showing through, as paint would. */
function illustrate(ctx, name, alpha, lift = 0.25) {
  const c = layer(), art = c.getContext('2d', { willReadFrequently: true }); art.drawImage(pictures[name], 0, 0)
  const image = art.getImageData(0, 0, W, H), big = fbm(70, 3), fine = fbm(6, 2)
  for (let i = 0; i < W * H; i++) image.data[i * 4 + 3] *= Math.min(1, 1 - lift * 1.6 * big[i] + lift * 0.5 * fine[i])
  art.putImageData(image, 0, 0)
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(c, 0, 0); ctx.restore()
}
const sky = (ctx, stops) => { const g = ctx.createLinearGradient(0, 0, 0, H); for (const [o, c] of stops) g.addColorStop(o, c); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H) }
/** Snow from the tree's ground line to the open paper under the text. */
function snow(ctx, color, shadow) {
  ctx.save(); ctx.globalAlpha = 0.95; ctx.filter = 'blur(5px)'; ctx.fillStyle = color; trace(ctx, deform(hill(985, 962, 978, H + 60), 2, 0.03)); ctx.fill(); ctx.restore()
  wash(ctx, [[-40, 1010], [220, 985], [470, 1018], [300, 1050], [-40, 1060]], shadow, { strength: 0.42, cell: 90, variance: 0.12 })
  wash(ctx, [[520, 1060], [760, 1010], [1040, 1030], [1040, 1085], [760, 1085]], shadow, { strength: 0.42, cell: 90, variance: 0.12 })
}
/** A pale glow behind the crown, so its leaves stay the brightest colours. */
function halo(ctx, color) {
  ctx.save(); ctx.translate(500, 560); ctx.scale(1, 1.1)
  const g = ctx.createRadialGradient(0, 0, 60, 0, 0, 460); g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g; ctx.fillRect(-500, -520, 1000, 1000); ctx.restore()
}
/**
 * A finished picture (artwork/<name>), fitted to the card at any resolution. The
 * picture keeps its proportions, with one exception: the calm middle of its sky
 * (calm: share of the picture's height) is shortened, so that its snow (horizon)
 * meets the tree's ground line. Under the tree the snow runs out into paper.
 */
const GROUND = 978
function fit(ctx, name, { horizon, calm: [from, to], paper: ground }) {
  const picture = pictures[name], scale = W / picture.naturalWidth, tall = Math.round(picture.naturalHeight * scale)
  const c = document.createElement('canvas'); c.width = W; c.height = tall
  const art = c.getContext('2d', { willReadFrequently: true }); art.imageSmoothingQuality = 'high'; art.drawImage(picture, 0, 0, W, tall)
  const source = art.getImageData(0, 0, W, tall).data
  // Small pictures are enlarged: give their edges a little back. Not needed from 1000 px width on.
  if (scale > 1.05) {
    const soft = document.createElement('canvas'); soft.width = W; soft.height = tall
    const s = soft.getContext('2d', { willReadFrequently: true }); s.filter = 'blur(1.8px)'; s.drawImage(c, 0, 0)
    const blurred = s.getImageData(0, 0, W, tall).data
    for (let i = 0; i < source.length; i++) if (i % 4 < 3) source[i] += (source[i] - blurred[i]) * 0.55
  }
  const squeeze = horizon * tall - GROUND, ease = (u) => u * u * (3 - 2 * u)
  const onCard = (y) => y - squeeze * ease(Math.min(1, Math.max(0, (y / tall - from) / (to - from))))
  const image = ctx.createImageData(W, H), out = image.data, tint = [1, 3, 5].map((at) => parseInt(ground.slice(at, at + 2), 16))
  let row = 0
  for (let y = 0; y < H; y++) {
    // The picture's rows that fall on this card row (several in the shortened sky), averaged.
    const first = Math.min(row, tall - 1); while (row < tall && onCard(row + 1) <= y + 1) row++
    const last = Math.min(tall - 1, Math.max(first, row - 1)), count = last - first + 1
    const open = ease(Math.min(1, Math.max(0, (y - 1062) / 108)))
    for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) {
      let sum = 0; for (let r = first; r <= last; r++) sum += source[(r * W + x) * 4 + k]
      out[(y * W + x) * 4 + k] = Math.round(sum / count * (1 - open) + tint[k] * open + rnd() - 0.5)
    }
    for (let x = 0; x < W; x++) out[(y * W + x) * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
}

const SCENES = {
  spring(ctx) {
    paper(ctx, '#fdf6ec', '#fcf7ea')
    wash(ctx, blob(870, 130, 330, 210), '#f2b3b8', { strength: 0.5, cell: 130 })
    wash(ctx, blob(930, 60, 220, 130), '#eda0aa', { strength: 0.42, cell: 80 })
    wash(ctx, blob(110, 560, 300, 260), '#f8d3cf', { strength: 0.3, variance: 0.34, lift: 1 })
    wash(ctx, blob(900, 780, 280, 200), '#f9dccf', { strength: 0.32, variance: 0.34, lift: 1 })
    wash(ctx, hill(985, 968, 990, 1130), '#b9c79a', { strength: 0.6, fadeBottom: [1050, 1170] })
    wash(ctx, hill(1040, 1020, 1030, 1110), '#9fb682', { strength: 0.36, cell: 110, fadeBottom: [1040, 1150] })
    for (let i = 0; i < 15; i++) flower(ctx, range(690, 985), 30 + rnd() * rnd() * 260, range(0.55, 1), 5, PETAL, '#f0aab4', '#d98a97', 0.26)
    for (const [x, y] of [[90, 1080], [205, 1112], [905, 1085], [800, 1120]]) tuft(ctx, x, y, 11, 62, '#8ea873')
    for (const [x, y, s] of [[70, 1030, 0.8], [118, 1062, 1.05], [196, 1092, 1.3], [262, 1122, 0.75], [790, 1112, 0.8], [872, 1076, 1.3], [934, 1042, 0.8], [706, 1136, 0.6]]) flower(ctx, x, y, s, 5, PETAL, '#f1b3bb', '#e2a55a', 0.62)
    for (const [x, y, a] of [[905, 640, 0.9], [835, 735, 2.2], [80, 690, 1.4]]) dab(ctx, place(PETAL, x, y, a, 1.15), '#f0a6af', 0.5)
  },
  summer(ctx) {
    paper(ctx, '#fbf8ef', '#fbf7ea')
    wash(ctx, blob(230, 110, 330, 150), '#a9c9e6', { strength: 0.55, cell: 150 })
    wash(ctx, blob(800, 190, 330, 190), '#b4d1ea', { strength: 0.5, cell: 150 })
    wash(ctx, blob(100, 440, 260, 190), '#c9dfee', { strength: 0.32, variance: 0.34, lift: 1 })
    wash(ctx, [[-50, 930], [140, 900], [330, 925], [560, 880], [760, 850], [1050, 890], [1050, 1010], [-50, 1010]], '#b9cfc6', { strength: 0.45, cell: 120, fadeBottom: [960, 1030] })
    wash(ctx, hill(985, 966, 985, 1140), '#bccb92', { strength: 0.66, fadeBottom: [1060, 1180] })
    wash(ctx, hill(1045, 1025, 1035, 1120), '#9bb374', { strength: 0.4, cell: 100, fadeBottom: [1040, 1150] })
    for (const [x, y, h] of [[70, 1050, 100], [150, 1110, 80], [235, 1135, 52], [930, 1050, 100], [860, 1110, 82], [765, 1135, 50]]) tuft(ctx, x, y, 17, h, '#86a163')
    for (const [x, y, s] of [[62, 962, 0.75], [112, 990, 0.95], [168, 1046, 1.05], [228, 1090, 0.7], [936, 968, 0.8], [888, 1012, 1.1], [826, 1066, 0.85], [962, 1060, 0.7]]) { stroke(ctx, [[x, y], [x + 5, y + 34], [x + range(-8, 8), y + 72]], '#86a163', 1.9, 0.65); daisy(ctx, x, y, s) }
    for (const [x, y] of [[130, 1078], [905, 1088], [796, 1106], [198, 1124]]) flower(ctx, x, y, 0.5, 5, PETAL, '#c3b3dc', '#d8b45a', 0.6)
  },
  autumn(ctx) {
    paper(ctx, '#fdf5e8', '#fcf5e7')
    wash(ctx, blob(250, 90, 330, 130), '#efcb95', { strength: 0.55, cell: 140 })
    wash(ctx, blob(850, 170, 290, 200), '#e8b79c', { strength: 0.52, cell: 120 })
    wash(ctx, blob(920, 80, 170, 110), '#dba08e', { strength: 0.38, cell: 80 })
    wash(ctx, blob(110, 580, 280, 240), '#f8e0bc', { strength: 0.36, variance: 0.34, lift: 1 })
    wash(ctx, [[-50, 945], [200, 920], [480, 945], [760, 905], [1050, 930], [1050, 1010], [-50, 1010]], '#ecd0b4', { strength: 0.42, fadeBottom: [970, 1030] })
    wash(ctx, hill(990, 970, 990, 1140), '#dfba8c', { strength: 0.62, fadeBottom: [1050, 1180] })
    wash(ctx, hill(1040, 1030, 1040, 1120), '#c9a08c', { strength: 0.38, cell: 100, fadeBottom: [1040, 1150] })
    for (const [x, y] of [[70, 1050], [935, 1048]]) tuft(ctx, x, y, 12, 74, '#bd9a68')
    for (const [x, y, a, s, c] of [[120, 1075, 1.25, 1.05, '#c98572'], [215, 1118, 1.75, 1.15, '#dca349'], [300, 1092, 2.3, 0.7, '#cf9560'], [905, 1082, -1.1, 1, '#d9a04d'], [812, 1126, -2, 1.05, '#b97b70'], [720, 1096, 1.1, 0.65, '#d3a767'], [900, 640, 0.75, 1.05, '#dba554'], [84, 730, -0.6, 0.85, '#cf8f70'], [820, 800, 2.4, 0.7, '#c98572']]) fallenLeaf(ctx, x, y, a, s, c)
  },
  winter(ctx) {
    paper(ctx, '#eff3f8', '#f8f9fa')
    wash(ctx, blob(300, 160, 480, 260), '#b5c8e2', { strength: 0.5, cell: 180 })
    wash(ctx, blob(820, 330, 340, 320), '#bccde4', { strength: 0.46, cell: 180 })
    wash(ctx, blob(180, 660, 360, 280), '#cfdbec', { strength: 0.4, variance: 0.34, lift: 1 })
    ctx.save(); ctx.globalAlpha = 0.9; ctx.filter = 'blur(5px)'; ctx.fillStyle = '#fbfcfd'; trace(ctx, deform(hill(985, 962, 978, H + 60), 2, 0.03)); ctx.fill(); ctx.restore()
    wash(ctx, [[-40, 1010], [220, 985], [470, 1018], [300, 1050], [-40, 1060]], '#c6d5e8', { strength: 0.42, cell: 90 })
    wash(ctx, [[520, 1060], [760, 1010], [1040, 1030], [1040, 1085], [760, 1085]], '#c3d3e8', { strength: 0.42, cell: 90 })
    wash(ctx, [[60, 1110], [380, 1085], [600, 1120], [340, 1140]], '#d3dfed', { strength: 0.36, cell: 90 })
    for (let i = 0; i < 64; i++) { ctx.save(); ctx.globalAlpha = range(0.5, 0.95); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(range(30, 970), range(40, 900), range(1.6, 5), 0, 7); ctx.fill(); ctx.restore() }
    snowflake(ctx, 872, 140, 44, '#ffffff', 0.95); snowflake(ctx, 120, 250, 22, '#ffffff', 0.85); snowflake(ctx, 915, 560, 18, '#ffffff', 0.8)
    cottonTwig(ctx, 92, 1045, 1); cottonTwig(ctx, 918, 1100, 1.05, -1)
  },
  night(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    for (const [o, c] of [[0, '#8089b3'], [0.22, '#a0a5c8'], [0.45, '#c9c4da'], [0.63, '#eadbdc'], [0.74, '#f3ebe6'], [1, '#f7f4f0']]) g.addColorStop(o, c)
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    wash(ctx, blob(240, 120, 430, 230), '#c2c8e2', { strength: 0.46, cell: 170 })
    wash(ctx, blob(820, 260, 360, 230), '#cbc9e3', { strength: 0.42, cell: 170 })
    wash(ctx, blob(160, 640, 360, 190), '#dccbdd', { strength: 0.36, variance: 0.34, lift: 1 })
    wash(ctx, blob(850, 820, 360, 110), '#f6e2da', { strength: 0.34, variance: 0.34, lift: 1 })
    const glow = ctx.createRadialGradient(850, 150, 20, 850, 150, 120); glow.addColorStop(0, 'rgba(255,248,225,0.42)'); glow.addColorStop(1, 'rgba(255,248,225,0)'); ctx.fillStyle = glow; ctx.fillRect(700, 0, 300, 300)
    ctx.save(); ctx.globalAlpha = 0.92; ctx.fillStyle = '#fdf4da'; ctx.beginPath(); ctx.arc(850, 150, 36, 0.5 * Math.PI - 0.55, 1.5 * Math.PI - 0.55); ctx.quadraticCurveTo(812, 148, 850 + 36 * Math.cos(0.5 * Math.PI - 0.55), 150 + 36 * Math.sin(0.5 * Math.PI - 0.55)); ctx.fill(); ctx.restore()
    for (let i = 0; i < 46; i++) { ctx.save(); ctx.globalAlpha = range(0.45, 0.95); ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(range(30, 970), 30 + rnd() ** 1.4 * 640, range(1.2, 3), 0, 7); ctx.fill(); ctx.restore() }
    for (const [x, y, r] of [[140, 130, 13], [420, 70, 9], [640, 110, 10], [930, 400, 10], [70, 420, 9]]) for (const a of [0, Math.PI / 2]) { const d = [Math.cos(a) * r, Math.sin(a) * r]; stroke(ctx, [[x - d[0], y - d[1]], [x, y], [x + d[0], y + d[1]]], '#fffaf0', 1.8, 0.9) }
    ctx.save(); ctx.globalAlpha = 0.88; ctx.filter = 'blur(6px)'; ctx.fillStyle = '#f7f5f5'; trace(ctx, deform(hill(985, 964, 980, H + 60), 2, 0.03)); ctx.fill(); ctx.restore()
    wash(ctx, [[-40, 1010], [230, 985], [480, 1018], [300, 1052], [-40, 1062]], '#c5c5de', { strength: 0.42, cell: 90 })
    wash(ctx, [[520, 1060], [760, 1010], [1040, 1030], [1040, 1088], [760, 1088]], '#c8c4dc', { strength: 0.42, cell: 90 })
    cottonTwig(ctx, 96, 1050, 0.9)
  },
  // The magical scenes: new ones go last, so the painted ones above keep their seeds.
  christmas(ctx) {
    sky(ctx, [[0, '#6f9785'], [0.25, '#8fb09c'], [0.5, '#bccdb8'], [0.68, '#e6e4d0'], [0.8, '#f6f2e8'], [1, '#f9f6ef']])
    wash(ctx, blob(230, 170, 420, 260), '#c9dccb', { strength: 0.5, cell: 170 })
    wash(ctx, blob(830, 330, 360, 320), '#cbdccd', { strength: 0.46, cell: 170 })
    halo(ctx, '#fdf3d4b0')
    for (let i = 0; i < 20; i++) { const x = i % 2 ? range(20, 240) : range(760, 980), y = range(120, 940), r = range(16, 40), g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r); g.addColorStop(0, ['#ffd98a66', '#f6a59366', '#fff0c466'][i % 3]); g.addColorStop(1, '#ffe9b400'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2) }
    snow(ctx, '#f9f6ef', '#cddad2')
    illustrate(ctx, 'christmas', 0.86)
  },
  ice(ctx) {
    sky(ctx, [[0, '#7c9bcb'], [0.25, '#9db8dc'], [0.5, '#c3d5ea'], [0.7, '#e2eaf4'], [0.8, '#f3f6fa'], [1, '#f6f8fb']])
    wash(ctx, blob(230, 260, 420, 260), '#ccd9ee', { strength: 0.46, cell: 170 })
    wash(ctx, blob(830, 420, 360, 300), '#d3d6f0', { strength: 0.42, cell: 170 })
    illustrate(ctx, 'aurora', 0.8, 0.4)
    halo(ctx, '#f4f8fda0')
    illustrate(ctx, 'palace', 0.84)
    snow(ctx, '#f6f8fb', '#c4d4ea')
    illustrate(ctx, 'ice', 0.88)
  },
  garden(ctx) {
    paper(ctx, '#fdf1f2', '#fbf8ee')
    wash(ctx, blob(230, 130, 400, 210), '#f3c3d2', { strength: 0.48, cell: 150 })
    wash(ctx, blob(830, 200, 360, 240), '#d9c9ec', { strength: 0.5, cell: 150 })
    wash(ctx, blob(130, 660, 300, 260), '#f9dccb', { strength: 0.36, variance: 0.34, lift: 1 })
    wash(ctx, blob(890, 760, 290, 220), '#dfe9cf', { strength: 0.4, variance: 0.34, lift: 1 })
    wash(ctx, hill(985, 966, 988, 1140), '#b6cd9c', { strength: 0.62, fadeBottom: [1055, 1175] })
    wash(ctx, hill(1042, 1022, 1034, 1118), '#97b983', { strength: 0.4, cell: 100, fadeBottom: [1040, 1150] })
    for (const [x, y, h] of [[70, 1104, 66], [165, 1122, 54], [265, 1132, 34], [930, 1104, 66], [838, 1122, 54], [735, 1132, 34]]) tuft(ctx, x, y, 15, h, '#8db078')
    illustrate(ctx, 'garden', 0.84)
  },
  // The PO's pictures. A new file with the same composition needs no change here.
  lavender(ctx) { fit(ctx, 'lavender', { horizon: 0.851, calm: [0.26, 0.6], paper: '#f8f5fc' }) },
  enchanted(ctx) { fit(ctx, 'enchanted', { horizon: 0.851, calm: [0.29, 0.645], paper: '#f5f7fd' }) },
  sunset(ctx) { fit(ctx, 'sunset', { horizon: 0.845, calm: [0.22, 0.61], paper: '#faf6fb' }) },
  celestial(ctx) { fit(ctx, 'celestial', { horizon: 0.845, calm: [0.31, 0.66], paper: '#f5f5fd' }) },
}

/** Each thumbnail shows its scene's most telling square: left, top, size. */
const THUMBS = { spring: [0, 690, 480], summer: [0, 700, 470], autumn: [0, 700, 480], winter: [560, 0, 440], night: [560, 0, 440], christmas: [0, 660, 480], ice: [0, 580, 540], garden: [0, 690, 470], lavender: [0, 560, 500], enchanted: [0, 560, 500], sunset: [0, 560, 500], celestial: [0, 0, 520] }
/** Returns data URLs: the 1000 x 1400 background and a small square thumbnail. */
const pictures = {}
window.paintScene = async (name) => {
  const drawn = Object.entries(ART).map(([key, svg]) => [key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`])
  for (const [key, url] of [...drawn, ...Object.entries(window.artwork)]) if (!pictures[key]) { const picture = new Image(); picture.src = url; await picture.decode(); pictures[key] = picture }
  seed = 20261207 + Object.keys(SCENES).indexOf(name) * 977
  const c = layer(), ctx = c.getContext('2d', { willReadFrequently: true })
  SCENES[name](ctx); grain(ctx, name in window.artwork ? 3 : 7)
  const small = document.createElement('canvas'); small.width = small.height = 168
  const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; const [x, y, size] = THUMBS[name]; s.drawImage(c, x, y, size, size, 0, 0, 168, 168)
  return { full: c.toDataURL('image/webp', 0.82), thumb: small.toDataURL('image/webp', 0.8) }
}
window.sceneNames = Object.keys(SCENES)
