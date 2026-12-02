// Guest save state from actual scoped write outcomes (createScopedStorage's
// onWrite), tracked per logical key. Each Music Tree key is written whole (the
// snapshot holds the complete tree, the positions key holds every position),
// so only a later successful write of the SAME key proves that key's data is
// saved. A success on another key proves nothing about it.
// - 'pending': no successful write yet, so nothing is claimed.
// - 'failed': at least one key's latest write failed. It stays failed until
//   that key is written successfully or the user discards the unsaved copy
//   with a confirmed, successful reload (discardBefore).
// - 'saved': no outstanding failure and a successful write since the last discard.
export type SaveState = 'pending' | 'saved' | 'failed'

export function createSaveTracker() {
  let sequence = 0
  // Logical key -> sequence number of its outstanding failed write.
  const failed = new Map<string, number>()
  let lastSuccess = 0
  let discardedThrough = 0
  let state: SaveState = 'pending'
  const listeners = new Set<() => void>()
  const publish = () => {
    const next: SaveState = failed.size > 0 ? 'failed' : lastSuccess > discardedThrough ? 'saved' : 'pending'
    if (next === state) return
    state = next
    for (const listener of listeners) listener()
  }
  return {
    get: (): SaveState => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    record: (ok: boolean, key: string) => {
      sequence += 1
      if (ok) {
        failed.delete(key)
        lastSuccess = sequence
      } else {
        failed.set(key, sequence)
      }
      publish()
    },
    /** Marks the current point; pass it to discardBefore after a reload succeeds. */
    mark: () => sequence,
    /**
     * The user confirmed a reload and it succeeded: the in-memory copy was
     * replaced by stored data, so failures recorded up to `mark` no longer
     * describe unsaved data. Failures recorded during the reload itself stay.
     */
    discardBefore: (mark: number) => {
      for (const [key, at] of failed) if (at <= mark) failed.delete(key)
      discardedThrough = Math.max(discardedThrough, mark)
      publish()
    },
  }
}
export type SaveTracker = ReturnType<typeof createSaveTracker>
