/**
 * Initial leaves of a genuinely new tree (and of a newly generated developer demo).
 * Read only by the factories: never by a load, import or hydration path. Existing
 * saved trees keep their own stored baseline (12, 16, 29 or any other value).
 */
export const INITIAL_EARNED_LEAF_COUNT = 2
/** Provenance marker written by the factories. Stored values: 1 = earlier 12-leaf fresh tree, 2 = 16-leaf fresh tree, 3 = 2-leaf fresh tree. */
export const INITIAL_LEAF_BASELINE_VERSION = 3 as const
export type InitialLeafBaselineVersion = 1 | 2 | 3
