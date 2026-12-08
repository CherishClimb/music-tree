import { SEASONAL_LEAF_PALETTE, type Season } from '../../domain/season'
import type { LeafColor } from '../../domain/treeStageBlueprints'

// The year-round leaf colours before seasonal leaves. The markup digests captured back
// then stay valid: with these colours put back, a seasonal tree must match them exactly.
const ORIGINAL: Record<LeafColor, { deep: string; mid: string; light: string }> = {
  blue: { deep: '#4d8fd0', mid: '#8ed4f4', light: '#e8fbff' },
  turquoise: { deep: '#278f9f', mid: '#69d5d5', light: '#e1fffb' },
  lavender: { deep: '#8068b8', mid: '#b9a5e7', light: '#f3ebff' },
  pink: { deep: '#b96e9f', mid: '#e5a7cc', light: '#fff0f8' },
}

export const withOriginalLeafColors = (markup: string, season: Season) => {
  const original = new Map<string, string>()
  for (const variant of Object.keys(ORIGINAL) as LeafColor[]) for (const step of ['deep', 'mid', 'light'] as const) {
    original.set(SEASONAL_LEAF_PALETTE[season][variant][step], ORIGINAL[variant][step])
  }
  return markup.replace(/stop-color="([^"]+)"/g, (stop, color: string) => original.has(color) ? `stop-color="${original.get(color)}"` : stop)
}
