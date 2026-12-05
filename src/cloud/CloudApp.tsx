import { useMemo, useState } from 'react'
import App from '../App'
import { CloudGate } from './CloudGate'
import { BlockedScreen } from './BlockedScreen'
import { FEATURES } from '../featureFlags'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createScopedStorage, getBrowserStorage, hasLegacyData, hasOwnerContradiction, type ScopedStorage } from '../storage/scopedStorage'
import type { BlockedReason } from './BlockedScreen'
import type { Locale } from '../i18n/messages'
import type { PostcardAccess } from '../memories/postcards/PostcardStudio'

type Resolution = { blocked: BlockedReason } | { scope: ScopedStorage; legacyPresent: boolean }

// Strict order; each step stops before any repository, sync controller or
// cloud adapter exists. Runs once per mount (the parent keys this by user ID).
function resolveAccountScope(userId: string): Resolution {
  if (FEATURES.safeHold) return { blocked: 'hold' }
  const base = getBrowserStorage()
  if (!base) return { blocked: 'storage' }
  let scope: ScopedStorage
  try { scope = createScopedStorage(base, { kind: 'account', userId }) }
  catch { return { blocked: 'ownership' } }
  if (hasOwnerContradiction(scope, userId)) return { blocked: 'ownership' }
  return { scope, legacyPresent: hasLegacyData(base) }
}

// locale (M1.3-R1): only forwarded to App for the growth story entry, which
// follows the tutorial flag (not guestMode). Resolution, CloudGate and sync
// are unchanged; omitted, App renders exactly as before.
export default function CloudApp({ userId, locale }: { userId: string; locale?: Locale }) {
  const [resolution] = useState(() => resolveAccountScope(userId))
  // Cleared only by a remount (sign-out/sign-in or page reload).
  const [contradicted, setContradicted] = useState(false)
  // MT-E1.1: CloudGate mounts App only in its ready phase, inside this user's
  // keyed provider, so the postcard context is this signed-in account, ready.
  const postcards = useMemo<PostcardAccess>(() => ({ context: { kind: 'account', userId, status: 'ready' }, locale: locale ?? 'en' }), [userId, locale])

  if ('blocked' in resolution) return <BlockedScreen reason={resolution.blocked} />
  // Replacing the subtree unmounts the provider and the sync controller.
  if (contradicted) return <BlockedScreen reason="ownership" />
  return <RepositoryProvider storage={resolution.scope}>
    <CloudGate userId={userId} scope={resolution.scope} legacyPresent={resolution.legacyPresent}
      onOwnershipContradiction={() => setContradicted(true)}>
      <App growthStoryLocale={locale && FEATURES.tutorial && !FEATURES.safeHold ? locale : undefined} postcards={postcards} />
    </CloudGate>
  </RepositoryProvider>
}
