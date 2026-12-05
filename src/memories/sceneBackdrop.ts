// The snapshot's backdrop, as SVG paint, so the composed PNG is self-contained.
// It reproduces the live child scene's layered CSS backgrounds (index.css:
// body, .child-page and .child-tree-glow) over the snapshot frame; the winter
// scenery itself is part of the unchanged MusicTree artwork. A drift test
// compares these values with index.css.

export const BACKDROP_WIDTH = 800
export const BACKDROP_HEIGHT = 920

export type GradientStop = { offset: number; color: string; opacity: number }

/** body: linear-gradient(180deg, #dfeeff 0%, #b8d4ff 30%, #f5f0ff 100%). */
export const PAGE_GRADIENT: readonly GradientStop[] = [
  { offset: 0, color: '#dfeeff', opacity: 1 },
  { offset: 0.3, color: '#b8d4ff', opacity: 1 },
  { offset: 1, color: '#f5f0ff', opacity: 1 },
]

/** .child-page: linear-gradient(155deg, rgba(200, 228, 251, 0.7), rgba(222, 211, 250, 0.56)). */
export const CHILD_PAGE_ANGLE = 155
export const CHILD_PAGE_GRADIENT: readonly GradientStop[] = [
  { offset: 0, color: 'rgb(200, 228, 251)', opacity: 0.7 },
  { offset: 1, color: 'rgb(222, 211, 250)', opacity: 0.56 },
]

/** .child-page: radial-gradient(circle at 68% 34%, rgba(231, 249, 255, 0.86), transparent 34%). */
export const CHILD_PAGE_LIGHT = { x: 0.68, y: 0.34 } as const
export const CHILD_PAGE_LIGHT_GRADIENT: readonly GradientStop[] = [
  { offset: 0, color: 'rgb(231, 249, 255)', opacity: 0.86 },
  // CSS interpolates premultiplied; the same colour at zero opacity matches that.
  { offset: 0.34, color: 'rgb(231, 249, 255)', opacity: 0 },
]

/** .child-tree-glow: inset: 11% 8% 16%; radial-gradient(circle, rgba(255, 255, 255, 0.62), rgba(149, 210, 244, 0.12) 65%, transparent 73%). */
export const TREE_GLOW_INSET = { top: 0.11, right: 0.08, bottom: 0.16, left: 0.08 } as const
export const TREE_GLOW_GRADIENT: readonly GradientStop[] = [
  { offset: 0, color: 'rgb(255, 255, 255)', opacity: 0.62 },
  { offset: 0.65, color: 'rgb(149, 210, 244)', opacity: 0.12 },
  { offset: 0.73, color: 'rgb(149, 210, 244)', opacity: 0 },
]

/** The CSS gradient line of an angle over a w x h box, in user space. */
export function cssLinearGradientLine(angleDegrees: number, width: number, height: number) {
  const radians = angleDegrees * Math.PI / 180
  const dx = Math.sin(radians)
  const dy = -Math.cos(radians)
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2
  const round = (value: number) => +value.toFixed(3)
  return { x1: round(width / 2 - dx * half), y1: round(height / 2 - dy * half), x2: round(width / 2 + dx * half), y2: round(height / 2 + dy * half) }
}

/** CSS circle gradients default to farthest-corner. */
export const farthestCorner = (x: number, y: number, width: number, height: number) =>
  +Math.max(Math.hypot(x, y), Math.hypot(width - x, y), Math.hypot(x, height - y), Math.hypot(width - x, height - y)).toFixed(3)
