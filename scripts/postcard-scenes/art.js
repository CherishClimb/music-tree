// The magical scenes' artwork (light strings, presents, ice towers, flower
// vines): the original shapes of the first Postcard Studio sceneries, as SVG.
// paint.js places them over painted sky and ground. Original artwork.
const ART = (() => {
  const CW = 1000
  const seeded = (state) => () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648 }
  const f = (value) => +value.toFixed(1)
  const times = (count, draw) => Array.from({ length: count }, (_, index) => draw(index)).join('')
  const mirror = (art) => `<g transform="translate(${CW} 0) scale(-1 1)">${art}</g>`
  const at = (dx, dy, art, scale = 1) => `<g transform="translate(${dx} ${dy}) scale(${scale})">${art}</g>`
  const sparkle = (x, y, r, fill = '#fff', opacity = 0.9) => { const w = r * 0.28; return `<path d="M${x} ${f(y - r)} Q${f(x + w)} ${f(y - w)} ${f(x + r)} ${y} Q${f(x + w)} ${f(y + w)} ${x} ${f(y + r)} Q${f(x - w)} ${f(y + w)} ${f(x - r)} ${y} Q${f(x - w)} ${f(y - w)} ${x} ${f(y - r)} Z" fill="${fill}" opacity="${opacity}"/>` }
  const DEFS = `<defs>
    <filter id="b5" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="b7" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="aurora-blur" filterUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1600"><feGaussianBlur stdDeviation="20"/></filter>
    <filter id="hand" filterUnits="userSpaceOnUse" x="-20" y="-20" width="1040" height="1440"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter>
    <linearGradient id="aurora" x1="0" y1="0" x2="1000" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fe8c6"/><stop offset=".45" stop-color="#86dcee"/><stop offset=".75" stop-color="#ab9df0"/><stop offset="1" stop-color="#efa9de"/></linearGradient>
    <linearGradient id="aurora-side" x1="0" y1="0" x2="0" y2="1000" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fe8c6"/><stop offset=".5" stop-color="#86dcee"/><stop offset="1" stop-color="#ab9df0" stop-opacity="0"/></linearGradient>
    <linearGradient id="ice-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6e9f7"/><stop offset="1" stop-color="#8db6dc"/></linearGradient>
    <linearGradient id="ice-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdc6f2"/><stop offset="1" stop-color="#8f85d0"/></linearGradient>
    <linearGradient id="icicle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#bfe3f2" stop-opacity=".75"/></linearGradient>
    <linearGradient id="crystal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9fbff"/><stop offset="1" stop-color="#86bfe0"/></linearGradient>
  </defs>`
  const svg = (art) => `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1400" viewBox="0 0 1000 1400">${DEFS}<g filter="url(#hand)">${art}</g></svg>`

  // Christmas Glow ---------------------------------------------------------
  const LIGHTS = ['#e8676a', '#f2c84e', '#74c383', '#6fb3e2', '#eda0c8']
  const quad = (a, c, b, t) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * c[k] + t ** 2 * b[k])
  function lights([a, c, b], count, offset) {
    return `<path d="M${a} Q${c} ${b}" fill="none" stroke="#3c5a48" stroke-width="3" stroke-linecap="round"/>` + times(count, (index) => {
      const t = (index + 0.5) / count, [x, y] = quad(a, c, b, t), [x0, y0] = quad(a, c, b, t - 0.01), [x1, y1] = quad(a, c, b, t + 0.01), color = LIGHTS[(index + offset) % 5]
      return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(Math.atan2(y1 - y0, x1 - x0) * 90 / Math.PI)})"><circle cy="15" r="21" fill="${color}" opacity=".5" filter="url(#b7)"/><rect x="-5" y="-2" width="10" height="9" rx="2" fill="#45584a"/><ellipse cy="17" rx="8.5" ry="12.5" fill="${color}"/><ellipse cx="-3" cy="13" rx="2.5" ry="4.5" fill="#fff" opacity=".7"/></g>`
    })
  }
  const flip = (wire) => wire.map(([x, y]) => [CW - x, y])
  const bow = (x, y, scale, color, knot) => at(x, y, `<g fill="${color}" stroke="${knot}" stroke-width="2" stroke-linejoin="round"><path d="M-4 6 L-20 42 L-10 38 L-4 48 L4 10 Z"/><path d="M4 6 L20 42 L10 38 L4 48 L-4 10 Z"/><path d="M0 0 C-14 -26 -40 -20 -36 0 C-40 20 -14 26 0 0 Z"/><path d="M0 0 C14 -26 40 -20 36 0 C40 20 14 26 0 0 Z"/></g><circle r="8" fill="${knot}"/>`, scale)
  const HOLLY = 'M-31 0 L-20.7 -15 L-10.3 -8.4 L0 -15 L10.3 -8.4 L20.7 -15 L31 0 L20.7 15 L10.3 8.4 L0 15 L-10.3 8.4 L-20.7 15 Z'
  const holly = (x, y, rotate) => `<g transform="translate(${x} ${y}) rotate(${rotate})" stroke-linejoin="round"><path d="${HOLLY}" transform="translate(-26 0) rotate(-18)" fill="#4b8a60" stroke="#34684a" stroke-width="2"/><path d="${HOLLY}" transform="translate(26 0) rotate(18)" fill="#5c9c70" stroke="#34684a" stroke-width="2"/>${[[-8, -6], [8, -6], [0, 8]].map(([bx, by]) => `<circle cx="${bx}" cy="${by}" r="10" fill="#cf4a56" stroke="#9c3442" stroke-width="1.5"/><circle cx="${bx - 3}" cy="${by - 3}" r="3" fill="#fff" opacity=".7"/>`).join('')}</g>`
  const present = (x, y, w, h, box, ribbon, knot) => `<ellipse cx="${x + w / 2}" cy="${y + h}" rx="${w * 0.62}" ry="9" fill="#8fa69c" opacity=".4" filter="url(#b5)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${box}"/><rect x="${x}" y="${y}" width="${w}" height="${f(h * 0.22)}" rx="6" fill="#fff" opacity=".2"/><rect x="${x + w / 2 - 7}" y="${y}" width="14" height="${h}" fill="${ribbon}"/><rect x="${x}" y="${f(y + h * 0.38)}" width="${w}" height="12" fill="${ribbon}"/>${bow(x + w / 2, y - 2, 0.62, ribbon, knot)}`
  const SIDE = [[[30, 40], [86, 300], [34, 560]], [[34, 560], [86, 780], [40, 960]]]
  const christmas = [
    ...[[[-20, 18], [250, 150], [500, 26]], [[500, 26], [750, 150], [1020, 18]]].map((wire, index) => lights(wire, 8, index * 3)),
    ...SIDE.map((wire, index) => lights(wire, 7 - index, index * 2 + 1)), ...SIDE.map((wire, index) => lights(flip(wire), 7 - index, index * 2 + 3)),
    holly(70, 44, -12), holly(CW - 70, 44, 12), bow(500, 30, 1, '#cf4a56', '#9c3442'),
    present(40, 1006, 100, 92, '#cb5660', '#f0cc6a', '#c39a44'), present(126, 1048, 68, 60, '#ecc262', '#5c9c70', '#34684a'),
    present(200, 1070, 60, 52, '#5f95c8', '#fbfaf5', '#c4d3e0'),
    // Lower on the right: a friend may stand above it.
    present(CW - 112, 1094, 62, 56, '#66a57a', '#cf4a56', '#9c3442'),
  ].join('')

  // Ice Palace -------------------------------------------------------------
  const aurora = `<g filter="url(#aurora-blur)" fill="none" stroke-linecap="round"><path d="M-60 80 C160 0 330 160 540 70 S860 -10 1060 90" stroke="url(#aurora)" stroke-width="84" opacity=".75"/><path d="M-60 150 C200 70 360 220 560 140 S880 70 1060 170" stroke="url(#aurora)" stroke-width="40" opacity=".45"/>${['M36 60 C70 330 0 620 44 900'].map((d) => `<path d="${d}" stroke="url(#aurora-side)" stroke-width="64" opacity=".6"/>${mirror(`<path d="${d}" stroke="url(#aurora-side)" stroke-width="64" opacity=".6"/>`)}`).join('')}</g>`
  const tower = (x, top, width, roof, lit = true) => {
    const left = x - width / 2
    return `<rect x="${left}" y="${top}" width="${width}" height="${1080 - top}" fill="url(#ice-wall)" stroke="#fff" stroke-opacity=".85" stroke-width="2"/><rect x="${left}" y="${top}" width="${f(width * 0.42)}" height="${1080 - top}" fill="#fff" opacity=".3"/><path d="M${left - 8} ${top} L${x} ${top - roof} L${left + width + 8} ${top} Z" fill="url(#ice-roof)" stroke="#fff" stroke-opacity=".85" stroke-width="2" stroke-linejoin="round"/><path d="M${x} ${top - roof} L${left + width + 8} ${top} L${x} ${top} Z" fill="#6c5fc4" opacity=".2"/>${sparkle(x, top - roof - 10, 12)}${lit ? `<path d="M${x - 13} ${top + 70} V${top + 44} A13 13 0 0 1 ${x + 13} ${top + 44} V${top + 70} Z" fill="#ffe3a0" filter="url(#b5)"/><path d="M${x - 10} ${top + 68} V${top + 45} A10 10 0 0 1 ${x + 10} ${top + 45} V${top + 68} Z" fill="#fff2cc"/>` : ''}`
  }
  const palace = tower(62, 742, 66, 124) + tower(146, 862, 84, 100) + tower(216, 930, 40, 66, false)
  const icicles = (() => {
    const next = seeded(31); let out = `<path d="M0 0 H1000 V10 Q750 22 500 12 Q250 2 0 14 Z" fill="#fff" opacity=".9"/>`
    for (let x = 60; x < CW - 60;) { const w = 16 + next() * 18, length = 18 + next() * 48; out += `<path d="M${f(x)} 0 L${f(x + w)} 0 L${f(x + w * 0.55)} ${f(length)} Z" fill="url(#icicle)" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-linejoin="round"/>`; x += w + 4 + next() * 10 }
    return out
  })()
  const crystal = (x, base, h, w, tilt) => { const shoulder = f(base - h + w * 0.7); return `<g transform="rotate(${tilt} ${x} ${base})"><path d="M${x - w / 2} ${base} V${shoulder} L${x} ${base - h} L${x + w / 2} ${shoulder} V${base} Z" fill="url(#crystal)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M${x} ${base} V${base - h} L${x + w / 2} ${shoulder} V${base} Z" fill="#5d7fd6" opacity=".22"/></g>` }
  const crystals = crystal(62, 1096, 62, 25, -18) + crystal(94, 1100, 92, 32, -4) + crystal(130, 1098, 54, 23, 16) + crystal(904, 1146, 34, 17, -14) + crystal(926, 1148, 52, 21, 4) + crystal(948, 1146, 34, 17, 20)

  // Enchanted Flower Garden ------------------------------------------------
  const BLOSSOMS = ['#ee9fbf', '#f7b795', '#b8a2e6', '#f6dc86', '#f095a6']
  const blossom = (x, y, r, color, rotate = 0) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rotate)})">${times(5, (index) => `<ellipse cy="${f(-r * 0.62)}" rx="${f(r * 0.46)}" ry="${f(r * 0.62)}" fill="${color}" stroke="#fff" stroke-width="1.5" stroke-opacity=".8" transform="rotate(${index * 72})"/>`)}<circle r="${f(r * 0.32)}" fill="#f7cd5c" stroke="#e0a748" stroke-width="1.5"/></g>`
  const leaf = (x, y, angle, size) => `<path d="M0 0 Q${f(size * 0.5)} ${f(-size * 0.42)} ${f(size)} 0 Q${f(size * 0.5)} ${f(size * 0.42)} 0 0 Z" transform="translate(${f(x)} ${f(y)}) rotate(${f(angle)})" fill="#93bf80" stroke="#6b9a5f" stroke-width="1.5"/>`
  const cubic = ([a, c1, c2, b], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t * t * c2[k] + t ** 3 * b[k])
  function vine(curve, seed) {
    const next = seeded(seed)
    return `<path d="M${curve[0]} C${curve.slice(1).join(' ')}" fill="none" stroke="#7aa66b" stroke-width="5" stroke-linecap="round"/>` + times(9, (index) => {
      const t = (index + 0.5) / 9, [x, y] = cubic(curve, t), [x0, y0] = cubic(curve, t - 0.01), [x1, y1] = cubic(curve, t + 0.01)
      return leaf(x, y, Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI + (index % 2 ? 50 : -50) + (next() - 0.5) * 20, 26 + next() * 10)
    }) + times(4, (index) => { const [x, y] = cubic(curve, (index + 0.3 + next() * 0.4) / 4); return blossom(x, y, 18 + next() * 8, BLOSSOMS[(seed + index) % 5], next() * 72) })
  }
  const VINES = [[[-20, 58], [180, -10], [320, 120], [500, 52]], [[500, 52], [680, -16], [820, 120], [1020, 58]], [[38, 980], [0, 780], [84, 600], [40, 420]], [[40, 420], [0, 260], [70, 150], [54, 60]]]
  const stem = (x, top, foot, bend, width) => `<path d="M${x} ${foot} Q${x + bend} ${(foot + top) / 2} ${x} ${top}" fill="none" stroke="#7aa66b" stroke-width="${width}" stroke-linecap="round"/>`
  const tulip = (x, top, foot, color) => `${stem(x, top, foot, -6, 5)}${leaf(x, foot - 24, -120, 44)}<path d="M${x - 18} ${top - 26} L${x - 9} ${top - 10} L${x} ${top - 30} L${x + 9} ${top - 10} L${x + 18} ${top - 26} Q${x + 20} ${top + 6} ${x} ${top + 8} Q${x - 20} ${top + 6} ${x - 18} ${top - 26} Z" fill="${color}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`
  const daisyFlower = (x, top, foot) => `${stem(x, top, foot, 8, 4)}${leaf(x, foot - 22, -50, 36)}<g transform="translate(${x} ${top})">${times(12, (index) => `<ellipse cy="-15" rx="5.5" ry="14" fill="#fff" stroke="#d9cfe0" stroke-width="1" transform="rotate(${index * 30})"/>`)}<circle r="9" fill="#f7c95a" stroke="#e0a748" stroke-width="1.5"/></g>`
  const bells = (x, top, foot, color) => `<path d="M${x} ${foot} C${x - 4} ${top + 70} ${x + 4} ${top + 20} ${x + 26} ${top}" fill="none" stroke="#7aa66b" stroke-width="4" stroke-linecap="round"/>${[[x + 2, top + 54], [x + 10, top + 24], [x + 26, top + 4]].map(([bx, by]) => `<path d="M${bx - 10} ${by + 18} Q${bx - 11} ${by} ${bx} ${by} Q${bx + 11} ${by} ${bx + 10} ${by + 18} L${bx + 13} ${by + 22} L${bx - 13} ${by + 22} Z" fill="${color}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>`).join('')}`
  const butterfly = (x, y, rotate, upper, lower) => `<g transform="translate(${x} ${y}) rotate(${rotate})"><g stroke="#fff" stroke-width="2"><ellipse cx="-14" cy="-10" rx="16" ry="20" transform="rotate(-25 -14 -10)" fill="${upper}"/><ellipse cx="14" cy="-10" rx="16" ry="20" transform="rotate(25 14 -10)" fill="${upper}"/><ellipse cx="-10" cy="13" rx="10" ry="13" transform="rotate(20 -10 13)" fill="${lower}"/><ellipse cx="10" cy="13" rx="10" ry="13" transform="rotate(-20 10 13)" fill="${lower}"/></g><rect x="-3" y="-20" width="6" height="40" rx="3" fill="#7d5f7c"/><path d="M-2 -20 Q-8 -32 -12 -34 M2 -20 Q8 -32 12 -34" stroke="#7d5f7c" stroke-width="2" fill="none" stroke-linecap="round"/></g>`
  const fireflies = [[130, 190], [880, 210], [105, 560], [905, 610], [150, 930], [860, 940], [330, 130], [690, 140], [270, 1040], [735, 1050], [915, 820], [90, 830]].map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="${13 + index % 3 * 4}" fill="#ffe27a" opacity=".75" filter="url(#b5)"/><circle cx="${x}" cy="${y}" r="${3 + index % 2}" fill="#fffbe0"/>`).join('')
  const garden = fireflies + VINES.map((curve, index) => vine(curve, index + 1)).join('') + mirror(vine(VINES[2], 5) + vine(VINES[3], 6))
    + tulip(52, 1000, 1112, '#f095a6') + daisyFlower(98, 1022, 1118) + bells(134, 1030, 1122, '#b8a2e6') + tulip(194, 1056, 1124, '#f7b795')
    + tulip(CW - 50, 998, 1112, '#b8a2e6') + daisyFlower(CW - 102, 1020, 1118) + bells(CW - 166, 1036, 1122, '#ee9fbf') + tulip(CW - 200, 1060, 1124, '#f6dc86')
    + blossom(500, 46, 30, '#ee9fbf') + butterfly(120, 330, -14, '#b8a2e6', '#ee9fbf') + butterfly(CW - 110, 268, 18, '#f7b795', '#f6dc86')

  const stars = (points, fill) => points.map(([x, y, r]) => sparkle(x, y, r, fill)).join('')
  return {
    christmas: svg(christmas + stars([[140, 220, 12], [860, 250, 13], [300, 150, 9], [720, 140, 10], [905, 640, 9], [98, 700, 10]], '#fff3cf')),
    aurora: svg(aurora),
    palace: svg(palace + mirror(palace)),
    ice: svg(icicles + crystals + stars([[140, 240, 13], [870, 220, 12], [330, 130, 9], [680, 170, 11], [110, 560, 10], [900, 520, 12], [250, 1060, 9], [760, 1070, 9]], '#ffffff')),
    garden: svg(garden),
  }
})()
