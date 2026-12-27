import type { RenderedLeafSlot } from '../domain/leafRendering'
import type { LeafShades } from '../domain/season'
import { GROWTH_TIMING } from './growthPresentation'

const artworkOpacity = (element: Element) => {
  const value = Number.parseFloat(getComputedStyle(element).opacity)
  return Number.isFinite(value) ? value : 1
}

export type GrowthAnimate = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => void

/** Animate the existing artwork's layers, retaining its path geometry and outer adaptive scale. */
export function unfurlLeaf(world: Element, slot: RenderedLeafSlot, colors: LeafShades, animate: GrowthAnimate) {
  const leaf = world.querySelector<SVGElement>(`.tree-leaves [data-slot="${slot.id}"]`)
  if (!leaf) return
  const twig = leaf.querySelector('.leaf-twig')
  const attachment = leaf.querySelector('.leaf-attachment')
  const length = Math.hypot(slot.x - slot.attachmentX, slot.y - slot.attachmentY)
  if (twig) animate(twig, [
    { strokeDasharray: `${length}`, strokeDashoffset: length, opacity: .25 },
    { strokeDasharray: `${length}`, strokeDashoffset: 0, opacity: artworkOpacity(twig) },
  ], { duration: 450, easing: 'ease-out' })
  if (attachment) animate(attachment, [{ opacity: .25 }, { opacity: artworkOpacity(attachment) }], { duration: 500 })
  const size = slot.size === 'large' ? 23.5 : 18.5
  // Each blade folds around its own base, inside the original translate/rotate
  // group. The stem stays anchored; the whole leaf is never scaled as one object.
  const base = size * .72
  const fold = (x: number, y: number, angle: number) => `translate(0px,${base}px) rotate(${angle}deg) scale(${x},${y}) translate(0px,${-base}px)`
  const silhouette = leaf.querySelector('.leaf-silhouette')
  if (silhouette) animate(silhouette, [
    { transform: fold(.04, .12, -9), opacity: .15, offset: 0 },
    { transform: fold(.18, .5, -6), opacity: .55, offset: .28 },
    { transform: fold(.62, .9, -2), opacity: .85, offset: .68 },
    { transform: 'none', opacity: artworkOpacity(silhouette), offset: 1 },
  ], { duration: GROWTH_TIMING.unfurl, easing: 'cubic-bezier(.22,.62,.22,1)' })
  const vein = leaf.querySelector('.leaf-vein')
  if (vein) animate(vein, [
    { transform: fold(.08, .15, -9), opacity: 0, stroke: colors.light },
    { transform: fold(.55, .8, -2), opacity: .8, stroke: colors.mid },
    { transform: 'none', opacity: artworkOpacity(vein) },
  ], { duration: GROWTH_TIMING.unfurl, easing: 'ease-out' })
  leaf.querySelectorAll('.leaf-facet, .leaf-note-engraving').forEach(part => animate(part, [
    { transform: fold(.04, .12, -9), opacity: 0, offset: 0 },
    { transform: fold(.6, .9, -2), opacity: 0, offset: .6 },
    { transform: 'none', opacity: artworkOpacity(part), offset: 1 },
  ], { duration: GROWTH_TIMING.unfurl, easing: 'ease-out' }))
}

export function glowLeaf(world: Element, id: string, colors: LeafShades, animate: GrowthAnimate) {
  const blade = world.querySelector(`.tree-leaves [data-slot="${id}"] .leaf-silhouette`)
  if (blade) animate(blade, [
    { filter: `drop-shadow(0 0 2px ${colors.light})`, offset: 0 },
    { filter: `drop-shadow(0 0 6px ${colors.mid})`, offset: .2 },
    { filter: `drop-shadow(0 0 3px ${colors.light})`, offset: .85 },
    { filter: 'none', offset: 1 },
  ], { duration: GROWTH_TIMING.glow, easing: 'ease-out' })
}

