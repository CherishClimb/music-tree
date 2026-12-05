import { useEffect, useMemo, useRef, useState } from 'react'
import App from '../App'
import { RepositoryProvider, useRepository } from '../data/RepositoryProvider'
import { CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY } from '../data/localRepository'
import { FEATURES } from '../featureFlags'
import { LANG_ATTRIBUTE, MESSAGES, type Locale } from '../i18n/messages'
import { createScopedStorage, type ScopedStorage, type StorageLike } from '../storage/scopedStorage'
import type { PostcardAccess } from '../memories/postcards/PostcardStudio'
import { GuestPanel } from './GuestStatus'
import { createGuestRepositoryOpener, type ReadObserver } from './guestRepository'
import type { SaveTracker } from './saveTracker'
import './guest.css'

const GUEST = { kind: 'guest' } as const

function downloadBackup(json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `music-tree-guest-backup-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

type GuestAppProps = {
  base: StorageLike
  // Owned by GuestEntry (M1.2-R1), so Welcome can show Not saved and guard sign-in.
  tracker: SaveTracker
  locale: Locale
  onUseAccount: () => void
  onHome: () => void
  // MT-E1.1: false while Home hides the retained session; the postcard entry
  // (and an open studio) exists only while the session is visible.
  visible?: boolean
}

/**
 * S04: the existing App and engines in the one guest scope of this browser.
 * No CloudGate, no cloud repository, no Supabase call and no backend identity.
 * Every read and write goes through the guest-scoped adapter, so account
 * scopes and legacy keys cannot be addressed. An unreadable load never
 * reaches App (M1.2-R1 failed-load barrier).
 */
export default function GuestApp({ base, tracker, locale, onUseAccount, onHome, visible = true }: GuestAppProps) {
  const [scope] = useState(() => createScopedStorage(base, GUEST, tracker.record))
  const [opener] = useState(() => createGuestRepositoryOpener(scope))
  const [opened, setOpened] = useState(opener.initial)
  // Explicit user action only: never automatic, no timer and no listener.
  const retry = () => setOpened(opener.retry())
  if (opened.kind === 'blocked') return <GuestLoadBlocked locale={locale} onRetry={retry} onHome={onHome} />
  return <RepositoryProvider key={opened.id} repository={opened.repository}>
    <GuestSession scope={scope} reads={opened.reads} tracker={tracker} locale={locale} onUseAccount={onUseAccount}
      onHome={onHome} visible={visible} onLoadBlocked={() => setOpened({ kind: 'blocked', id: opened.id })} />
  </RepositoryProvider>
}

/** Static, cause-neutral screen: nothing loaded, so nothing to edit or export. */
function GuestLoadBlocked({ locale, onRetry, onHome }: { locale: Locale; onRetry: () => void; onHome: () => void }) {
  const t = MESSAGES[locale]
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Focus moves here when the screen first appears; a failed Try again keeps
  // focus on Try again because this component stays mounted.
  useEffect(() => { headingRef.current?.focus() }, [])
  return <main className="guest-screen" lang={LANG_ATTRIBUTE[locale]}>
    <section className="guest-card" aria-labelledby="guest-load-blocked-title">
      <h1 id="guest-load-blocked-title" ref={headingRef} tabIndex={-1} data-guest-screen-heading="">{t.loadBlockedTitle}</h1>
      <p role="alert">{t.loadBlockedBody}</p>
      <div className="guest-actions">
        <button type="button" className="guest-primary" onClick={onRetry}>{t.retryLoad}</button>
        <button type="button" onClick={onHome}>{t.backToHome}</button>
      </div>
    </section>
  </main>
}

type GuestSessionProps = {
  scope: ScopedStorage
  reads: ReadObserver
  tracker: SaveTracker
  locale: Locale
  onUseAccount: () => void
  onHome: () => void
  onLoadBlocked: () => void
  visible: boolean
}

function GuestSession({ scope, reads, tracker, locale, onUseAccount, onHome, onLoadBlocked, visible }: GuestSessionProps) {
  const repository = useRepository()
  const t = MESSAGES[locale]
  const [paused, setPaused] = useState(false)
  // Remounts App after a reload so it re-reads the repository.
  const [generation, setGeneration] = useState(0)
  const [reloadError, setReloadError] = useState('')
  // MT-E1.1: App is rendered only for the loaded, unpaused guest scope, so the
  // postcard context is the ready guest tree of this browser.
  const postcards = useMemo<PostcardAccess>(() => ({ context: { kind: 'guest', status: 'ready' }, locale }), [locale])

  useEffect(() => {
    // Only this guest scope's keys or a full clear. Account scopes, legacy
    // keys, the probe key and the auth session key are ignored. Pausing only
    // sets state: no storage write, no copy, so repeated events cannot grow
    // storage and the handling is idempotent.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || scope.ownsPhysicalKey(event.key)) setPaused(true)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [scope])

  const exportCopy = () => downloadBackup(repository.exportBackupJson())
  const reloadSaved = (): boolean => {
    if (!window.confirm(t.reloadConfirm)) return false
    const mark = tracker.mark()
    // Pre-check: both loaded keys must be readable now. Otherwise this tab's
    // copy stays in memory and exportable (the existing reloadFailed path).
    try {
      scope.getItem(STORAGE_KEY)
      scope.getItem(CREATURE_POSITIONS_STORAGE_KEY)
    } catch {
      setReloadError(t.reloadFailed)
      return false
    }
    const failuresBefore = reads.failures()
    try {
      repository.reload()
    } catch {
      // The tab's in-memory copy is unchanged and still exportable, so its
      // outstanding failures stay.
      setReloadError(t.reloadFailed)
      return false
    }
    if (reads.failures() > failuresBefore) {
      // The reload's own read failed after the pre-check, so the repository
      // now holds fallback defaults. The user confirmed replacing this tab's
      // copy; this repository is never shown, exported or written again.
      tracker.discardBefore(mark)
      onLoadBlocked()
      return false
    }
    // Explicit, confirmed discard: earlier failures no longer describe data
    // held only in this tab. Writes made by the reload itself still count.
    tracker.discardBefore(mark)
    setReloadError('')
    setGeneration((value) => value + 1)
    return true
  }

  if (paused) {
    return <main className="guest-screen" lang={LANG_ATTRIBUTE[locale]}>
      <section className="guest-card" aria-labelledby="guest-paused-title">
        <h1 id="guest-paused-title" tabIndex={-1} data-guest-screen-heading="">{t.pausedTitle}</h1>
        <p role="alert">{t.pausedBody}</p>
        {reloadError && <p className="guest-error" role="alert">{reloadError}</p>}
        <div className="guest-actions">
          <button type="button" className="guest-primary" onClick={() => { if (reloadSaved()) setPaused(false) }}>{t.reloadLatest}</button>
          <button type="button" onClick={exportCopy}>{t.exportTabCopy}</button>
          <button type="button" onClick={onHome}>{t.backToHome}</button>
        </div>
      </section>
    </main>
  }

  // M1.3-R1: the growth story entry follows the tutorial flag; the safe hold suppresses it.
  const growthStoryLocale = FEATURES.tutorial && !FEATURES.safeHold ? locale : undefined
  // WELCOME-DEMO-REFINE-001: guests never see or apply the DEV stage preview.
  return <App key={generation} hideDeveloperTools homeNavigation={{ label: t.backToHome, onHome }} growthStoryLocale={growthStoryLocale} postcards={visible ? postcards : undefined} guestPanel={<GuestPanel tracker={tracker} locale={locale} reloadError={reloadError}
    onReloadLastSaved={() => { reloadSaved() }} onExport={exportCopy} onUseAccount={onUseAccount} />} />
}
