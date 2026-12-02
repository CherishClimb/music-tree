// The only module in src/ that may reference the browser's global storage.
// Every Music Tree context reads and writes through a scoped adapter, so a
// context can only produce physical keys under its own prefix. Legacy
// (unprefixed) keys and other contexts cannot be addressed by construction.

export type StorageContext =
  | { kind: 'account'; userId: string }
  | { kind: 'guest' }
  | { kind: 'tutorial' }
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type ScopedStorage = StorageLike & {
  ownsPhysicalKey(key: string | null): boolean
  /** The logical key for one of this scope's physical keys, else null. */
  logicalKey(key: string | null): string | null
}

export const SCOPE_ROOT = 'music-tree:v2:'
// Legacy logical keys; also used unchanged as logical keys inside every scope.
export const LEGACY_SNAPSHOT_KEY = 'music-tree:mvp:v1'
export const OWNER_MARKER_KEY = 'music-tree:cloud-owner:v1'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function scopePrefix(context: Exclude<StorageContext, { kind: 'tutorial' }>): string {
  if (context.kind === 'guest') return `${SCOPE_ROOT}guest/`
  if (typeof context.userId !== 'string' || !UUID_PATTERN.test(context.userId)) {
    throw new Error('Music Tree account storage requires a valid account ID.')
  }
  return `${SCOPE_ROOT}account:${context.userId}/`
}

export function getBrowserStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    // Some browsers throw on access when site storage is blocked.
    return null
  }
}

export function createScopedStorage(
  base: StorageLike,
  context: Exclude<StorageContext, { kind: 'tutorial' }>,
  // Outcome of each write or removal, with the logical key it addressed.
  onWrite?: (ok: boolean, key: string) => void,
): ScopedStorage {
  const prefix = scopePrefix(context)
  const write = (key: string, action: () => void) => {
    try {
      action()
    } catch (error) {
      onWrite?.(false, key)
      throw error
    }
    onWrite?.(true, key)
  }
  return {
    getItem: (key) => base.getItem(prefix + key),
    setItem: (key, value) => write(key, () => base.setItem(prefix + key, value)),
    removeItem: (key) => write(key, () => base.removeItem(prefix + key)),
    ownsPhysicalKey: (key) => typeof key === 'string' && key.startsWith(prefix),
    logicalKey: (key) => typeof key === 'string' && key.startsWith(prefix) ? key.slice(prefix.length) : null,
  }
}

export function createMemoryStorage(): StorageLike {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)) },
    removeItem: (key) => { values.delete(key) },
  }
}

/** Read-only presence check of the legacy snapshot. No parse, no content. */
export function hasLegacyData(base: Pick<Storage, 'getItem'>): boolean {
  try {
    return base.getItem(LEGACY_SNAPSHOT_KEY) !== null
  } catch {
    return false
  }
}

/**
 * Read-only presence check of the one guest tree on this browser (M1.2).
 * Reads only the guest scope's snapshot key. No parse, no content.
 */
export function hasGuestData(base: Pick<Storage, 'getItem'>): boolean {
  try {
    return base.getItem(scopePrefix({ kind: 'guest' }) + LEGACY_SNAPSHOT_KEY) !== null
  } catch {
    return false
  }
}

// Disposable key for the M1.2 entry probe. Outside every context prefix, so
// no account or guest scope treats it as its own data.
export const PROBE_KEY = `${SCOPE_ROOT}probe`

/**
 * One bounded check that this browser lets Music Tree keep data: a set, get
 * and remove of PROBE_KEY only. A throw or mismatch is 'unavailable'. The
 * probe never touches another key and never leaves its key behind on success.
 */
export function probeStorage(base: StorageLike | null): 'available' | 'unavailable' {
  if (!base) return 'unavailable'
  const value = 'probe'
  try {
    base.setItem(PROBE_KEY, value)
    const ok = base.getItem(PROBE_KEY) === value
    base.removeItem(PROBE_KEY)
    return ok ? 'available' : 'unavailable'
  } catch {
    try { base.removeItem(PROBE_KEY) } catch { /* storage is blocked; nothing was kept */ }
    return 'unavailable'
  }
}

/**
 * Reads only the scoped owner marker. True when it exists and names another
 * account. A missing marker (first use) or the same account is not a
 * contradiction. Nothing is written. An unreadable marker fails closed.
 */
export function hasOwnerContradiction(scope: Pick<Storage, 'getItem'>, userId: string): boolean {
  try {
    const marker = scope.getItem(OWNER_MARKER_KEY)
    return marker !== null && marker !== userId
  } catch {
    return true
  }
}
