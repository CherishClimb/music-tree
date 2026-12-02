// M1.2-R1 guest-local repository opening (addendum A.2/A.3). Guest code only:
// localRepository, scopedStorage and every account path are unchanged.
import { createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import type { ScopedStorage } from '../storage/scopedStorage'

/** D2: the neutral name of a genuinely new guest tree. Stored English data, like other App strings until M6. */
export const NEUTRAL_GUEST_NAME = 'Little Musician'
// The factory profile of createFreshState (unchanged): only this exact value is ever initialized.
const FACTORY_CHILD_ID = 'child_001'
const FACTORY_CHILD_NAME = 'Lucy'

export type Presence = 'present' | 'absent' | 'unknown'
const LOADED_KEYS: readonly string[] = [STORAGE_KEY, CREATURE_POSITIONS_STORAGE_KEY]

/**
 * A pass-through view of the guest scope that only observes read outcomes.
 * Every call is delegated unchanged, so the tracker still records each write.
 * - snapshot(): the classification of the repository's own FIRST read of the
 *   snapshot key (the read load() uses to choose defaults or the stored tree).
 *   A throw leaves 'unknown'; later reads are never classified.
 * - positionsReadFailed(): the first read of the positions key threw.
 * - failures(): every thrown read of either loaded key, so a fallback inside
 *   a later reload() is detectable.
 * - firstSnapshotValue(): the exact value that first snapshot read returned.
 * - lastSnapshotWrite(): the last snapshot value this view wrote successfully.
 */
export function observeReads(scope: ScopedStorage) {
  let snapshot: Presence = 'unknown'
  let positionsReadFailed = false
  let failures = 0
  let firstSnapshotValue: string | null = null
  let lastSnapshotWrite: string | null = null
  const seen = new Set<string>()
  const storage: ScopedStorage = {
    getItem: (key) => {
      if (!LOADED_KEYS.includes(key)) return scope.getItem(key)
      const first = !seen.has(key)
      seen.add(key)
      try {
        const value = scope.getItem(key)
        if (first && key === STORAGE_KEY) {
          snapshot = value === null ? 'absent' : 'present'
          firstSnapshotValue = value
        }
        return value
      } catch (error) {
        failures += 1
        if (first && key === CREATURE_POSITIONS_STORAGE_KEY) positionsReadFailed = true
        // Propagates unchanged into the repository's existing catch.
        throw error
      }
    },
    setItem: (key, value) => {
      scope.setItem(key, value)
      // Recorded only after the write returned, so it is what the scope now holds.
      if (key === STORAGE_KEY) lastSnapshotWrite = value
    },
    removeItem: (key) => scope.removeItem(key),
    ownsPhysicalKey: (key) => scope.ownsPhysicalKey(key),
    logicalKey: (key) => scope.logicalKey(key),
  }
  return {
    storage,
    snapshot: () => snapshot,
    positionsReadFailed: () => positionsReadFailed,
    failures: () => failures,
    firstSnapshotValue: () => firstSnapshotValue,
    lastSnapshotWrite: () => lastSnapshotWrite,
  }
}
export type ReadObserver = ReturnType<typeof observeReads>

export type OpenedGuestRepository =
  | { kind: 'ready'; id: number; repository: LocalRepository; reads: ReadObserver }
  | { kind: 'blocked'; id: number }

/**
 * One load attempt. An unreadable snapshot or positions read, or a throwing
 * construction, gives 'blocked': the fallback instance is dropped (it holds
 * only in-memory defaults, registered no timer or listener and wrote nothing
 * beyond its own load) and is never provided to App, exported or written
 * through. Only a known-new tree with the untouched factory profile is renamed
 * to the neutral guest name. Known-new means the snapshot read was positively
 * absent, or it returned exactly the bytes `pendingNew` that an earlier
 * blocked attempt of the same opener created in a scope it confirmed absent.
 *
 * `next` is that pending value for the following attempt: the snapshot a
 * blocked known-new attempt left behind, otherwise null. It is never derived
 * from a profile name, so an existing tree named Lucy is never renamed.
 */
function attempt(scope: ScopedStorage, id: number, pendingNew: string | null): { opened: OpenedGuestRepository; next: string | null } {
  const reads = observeReads(scope)
  const knownNew = () => reads.snapshot() === 'absent'
    || (reads.snapshot() === 'present' && pendingNew !== null && reads.firstSnapshotValue() === pendingNew)
  /** For a blocked attempt: what the scope now holds if this chain created it. */
  const pendingAfterBlocked = (): string | null => {
    const written = reads.lastSnapshotWrite()
    if (written !== null) return knownNew() ? written : null
    // Nothing written: the stored bytes are unchanged, and the next read is compared exactly.
    return reads.snapshot() === 'absent' ? null : pendingNew
  }
  let created: LocalRepository
  try {
    created = createLocalRepository(reads.storage)
  } catch {
    return { opened: { kind: 'blocked', id }, next: pendingAfterBlocked() }
  }
  if (reads.snapshot() === 'unknown' || reads.positionsReadFailed()) {
    return { opened: { kind: 'blocked', id }, next: pendingAfterBlocked() }
  }
  const profile = created.getChildProfile()
  if (knownNew() && profile.id === FACTORY_CHILD_ID && profile.displayName === FACTORY_CHILD_NAME) {
    try {
      created.updateChildProfile({ displayName: NEUTRAL_GUEST_NAME, avatarId: profile.avatarId })
    } catch {
      // The write failed: the name is neutral in memory and the tracker shows Not saved.
    }
  }
  return { opened: { kind: 'ready', id, repository: created, reads }, next: null }
}

/** One independent load attempt (no earlier attempt of the same tree is known). */
export function openGuestRepository(scope: ScopedStorage, id: number): OpenedGuestRepository {
  return attempt(scope, id, null).opened
}

/**
 * The load attempts of one GuestApp instance, numbered so every mount uses its
 * own repository. The first attempt is opened once: a repeated call (React
 * StrictMode invokes state initializers twice in development) reuses it
 * instead of constructing a second repository that would repeat the load's
 * writes. Only an explicit Try again opens a new attempt. A new tree whose
 * first attempt was blocked after its load had already stored the factory
 * snapshot is carried to the next attempt, so its recovery is still neutral.
 */
export function createGuestRepositoryOpener(scope: ScopedStorage) {
  let attempts = 0
  let pendingNew: string | null = null
  let first: OpenedGuestRepository | null = null
  const open = (): OpenedGuestRepository => {
    const result = attempt(scope, ++attempts, pendingNew)
    pendingNew = result.next
    return result.opened
  }
  return {
    initial: (): OpenedGuestRepository => {
      first ??= open()
      return first
    },
    retry: open,
  }
}
