import bird from '../../artifacts/creatures/current/bellwing-bird.svg?raw'
import moth from '../../artifacts/creatures/current/melody-moth.svg?raw'

let serial = 0
/** Reactions are confined to already-visible, non-arriving visitors. No repository calls. */
export function reactToGrowth(world: Element, x: number, y: number, animate: (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => void): () => void {
  const cleanup: (() => void)[] = []
  const box = world.getBoundingClientRect()
  if (!box.width || !box.height) return () => {}
  const visitors = Array.from(world.querySelectorAll<HTMLElement>('.creature-visitor:not(.creature-arrival)'))
    .map(element => { const r = element.getBoundingClientRect(); return { element, distance: Math.hypot((r.left + r.width / 2 - box.left) / box.width - x / 400, (r.top + r.height / 2 - box.top) / box.height - y / 460) } })
    .sort((a, b) => a.distance - b.distance)
  visitors.forEach(({ element, distance }, index) => {
    if (distance > .62 || (index > 0 && Math.random() > .65)) return
    const image = element.querySelector<HTMLElement>('.creature-illustration')
    if (!image) return
    const id = element.dataset.creatureId
    const delay = 100 + distance * 700 + index * 130 + Math.random() * 180
    const flying = id === 'bellwing-bird' || id === 'melody-moth'
    const count = flying ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 3)
    if (flying) {
      // These are bundled, trusted assets. Inline only for the brief reaction so
      // actual wing paths can beat; normal art and snapshot capture stay unchanged.
      const source = id === 'bellwing-bird' ? bird : moth
      const namespace = `growth-friend-${++serial}-`
      const markup = source.replace(/id="([^"]+)"/g, (_, value: string) => `id="${namespace}${value}"`).replace(/url\(#([^)]+)\)/g, (_, value: string) => `url(#${namespace}${value})`)
      const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
      if (svg.localName !== 'svg') return
      svg.setAttribute('aria-hidden', 'true')
      svg.setAttribute('class', 'growth-friend-wings')
      element.append(svg)
      const visibility = image.style.visibility
      image.style.visibility = 'hidden'
      cleanup.push(() => { image.style.visibility = visibility; svg.remove() })
      const wings = svg.querySelector('g[stroke]')?.querySelectorAll(':scope > path')
      Array.from(wings ?? []).slice(0, 4).forEach((wing, i) => animate(wing, [
        { transform: 'scaleX(1) rotate(0deg)' }, { transform: `scaleX(.72) rotate(${i < 2 ? -7 : 7}deg)` }, { transform: 'scaleX(1) rotate(0deg)' },
      ], { duration: 230 + index * 45, iterations: count, delay, easing: 'ease-in-out' }))
      animate(svg, [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(0)' }], { duration: 800, delay })
    } else {
      const height = id === 'humming-bunny' ? 5 : id === 'tempo-squirrel' ? 4 : 2
      animate(image, [{ transform: 'translateY(0) rotate(0)' }, { transform: `translateY(-${height}px) rotate(${index % 2 ? -2 : 2}deg)` }, { transform: 'translateY(0) rotate(0)' }], { duration: 330 + index * 70, iterations: count, delay, easing: 'ease-out' })
    }
  })
  return () => cleanup.forEach(fn => fn())
}
