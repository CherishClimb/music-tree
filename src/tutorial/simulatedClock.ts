import type { RepositoryClock } from '../data/localRepository'

const DAY_MS = 86_400_000

export type SimulatedClock = RepositoryClock & {
  /** Moves this clock forward by whole days. Global Date and timers are untouched. */
  advanceDays(days: number): void
}

/**
 * A private pretend clock for one tutorial session. It only constructs Date
 * values from its own counter; it never patches, replaces or reads a global
 * clock override, so the rest of the page keeps the real time.
 */
export function createSimulatedClock(start: string): SimulatedClock {
  let current = Date.parse(start)
  if (!Number.isFinite(current)) throw new Error('The tutorial clock needs a valid start time.')
  return {
    now: () => new Date(current),
    advanceDays: (days) => {
      if (!Number.isSafeInteger(days) || days < 0) throw new Error('The tutorial clock moves forward by whole days only.')
      current += days * DAY_MS
    },
  }
}
