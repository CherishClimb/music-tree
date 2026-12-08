import type { LeafColor } from './treeStageBlueprints'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type LeafShades = { deep: string; mid: string; light: string }

/** January to December. */
const SEASON_BY_MONTH: readonly Season[] = [
  'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
  'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
]

/**
 * The one place for leaf colours. A leaf keeps its own variant (its place in the
 * tree) all year; the season only decides which shades that variant is drawn in.
 * All seasons share the same lightness and saturation steps, so only hues differ.
 */
export const SEASONAL_LEAF_PALETTE: Record<Season, Record<LeafColor, LeafShades>> = {
  spring: {
    blue: { deep: '#549559', mid: '#98ce9b', light: '#ebf9eb' }, // fresh green
    turquoise: { deep: '#779445', mid: '#b4ce8d', light: '#f2fae8' }, // light spring green
    lavender: { deep: '#9272ba', mid: '#cbb0ee', light: '#f7f2fe' }, // lavender
    pink: { deep: '#b76688', mid: '#eda6c2', light: '#fff0f5' }, // blossom pink
  },
  summer: {
    blue: { deep: '#00969a', mid: '#70d0d3', light: '#e2fafb' }, // turquoise
    turquoise: { deep: '#2c9974', mid: '#83d1b1', light: '#e6faf1' }, // jade
    lavender: { deep: '#be8727', mid: '#e8cc7e', light: '#fffaed' }, // soft golden yellow
    pink: { deep: '#50965c', mid: '#96cf9d', light: '#eafaeb' }, // leaf green
  },
  autumn: {
    blue: { deep: '#c5772e', mid: '#f2bd79', light: '#fef7ee' }, // amber
    turquoise: { deep: '#c78034', mid: '#f0c87f', light: '#fff9f0' }, // golden amber
    lavender: { deep: '#bc6574', mid: '#f2a6b1', light: '#fef1f2' }, // warm rose
    pink: { deep: '#c1734d', mid: '#f7b292', light: '#fff4f0' }, // peach
  },
  winter: {
    blue: { deep: '#358cbf', mid: '#85c7f2', light: '#ebf7ff' }, // ice blue
    turquoise: { deep: '#3d97ac', mid: '#8dd1e3', light: '#eafaff' }, // pale ice blue
    lavender: { deep: '#8977b9', mid: '#c2b4ee', light: '#f5f3ff' }, // frosted lavender
    pink: { deep: '#b57192', mid: '#ecb0cc', light: '#fef3f8' }, // pearl pink
  },
}

/** The season of a local calendar date (YYYY-MM-DD, see localCalendarDate). */
export const seasonOf = (calendarDate: string): Season => {
  const season = SEASON_BY_MONTH[Number(calendarDate.slice(5, 7)) - 1]
  if (!season) throw new Error('A valid calendar date is required.')
  return season
}
