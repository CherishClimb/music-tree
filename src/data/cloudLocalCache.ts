import { GROWTH_VIEW_PREFIX } from '../growth/growthMemory'
import { STORAGE_KEY } from './localRepository'
import { canonicalJson, isMeaningfulLocalState, validateCloudState } from './cloudState'
import { hasOwnerContradiction, type ScopedStorage } from '../storage/scopedStorage'

export type CacheStorage = Pick<Storage, 'getItem' | 'setItem'>
export const CLOUD_CACHE_OWNER_KEY = 'music-tree:cloud-owner:v1'
export const LAST_SAFETY_COPY_KEY = 'music-tree:cloud-safety-latest:v1'
export const SAFETY_COPY_PREFIX = 'music-tree:cloud-safety:v1:'

export function localCacheOwner(storage: CacheStorage): string | null {
  return storage.getItem(CLOUD_CACHE_OWNER_KEY)
}

// Never delete or reuse a safety-copy key. A quota error stops cloud hydration,
// leaving the current local state in place rather than losing the safety copy.
export function preserveLocalCopy(storage: CacheStorage, incomingJson?: string, localJson = storage.getItem(STORAGE_KEY)): string | null {
  if (!localJson) return null
  if (isProvablyFreshState(localJson)) return null
  if (incomingJson && canonicalJson(JSON.parse(localJson)) === canonicalJson(JSON.parse(incomingJson))) return null
  const key = SAFETY_COPY_PREFIX + crypto.randomUUID()
  storage.setItem(key, localJson)
  storage.setItem(LAST_SAFETY_COPY_KEY, key)
  return localJson
}

/**
 * After an explicit logout: removes the active copy, and only if it is still
 * exactly the one the cloud had confirmed. Any later change keeps it, and so
 * does an owner marker that names another account or cannot be read. Safety
 * copies, positions and the owner marker are never touched.
 */
export function removeConfirmedCopy(storage: Pick<Storage, 'getItem' | 'removeItem'>, userId: string, confirmedJson: string): void {
  if (hasOwnerContradiction(storage, userId)) return
  if (storage.getItem(STORAGE_KEY) === confirmedJson) storage.removeItem(STORAGE_KEY)
}

// Fresh State holds no user data, so archiving it would only add a pointless
// "previous local copy". Anything that cannot be proved fresh is preserved.
function isProvablyFreshState(json: string): boolean {
  try { return !isMeaningfulLocalState(validateCloudState(JSON.parse(json))) }
  catch { return false }
}

/**
 * Whether a storage event from another tab means this account's data changed.
 * A full clear (null key) counts. Safety copies and the latest pointer are
 * derived bookkeeping written while preserving a tab's copy; reacting to them
 * would make two same-account tabs archive each other indefinitely.
 */
export function isRelevantExternalChange(scope: Pick<ScopedStorage, 'logicalKey'>, physicalKey: string | null): boolean {
  if (physicalKey === null) return true
  const logical = scope.logicalKey(physicalKey)
  return logical !== null && logical !== LAST_SAFETY_COPY_KEY && !logical.startsWith(SAFETY_COPY_PREFIX) && !logical.startsWith(GROWTH_VIEW_PREFIX)
}

export function latestSafetyCopy(storage: CacheStorage): string | null {
  const key = storage.getItem(LAST_SAFETY_COPY_KEY)
  return key?.startsWith(SAFETY_COPY_PREFIX) ? storage.getItem(key) : null
}