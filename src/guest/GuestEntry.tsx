import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { WelcomeScreen } from '../entry/WelcomeScreen'
import { FEATURES } from '../featureFlags'
import { LANG_ATTRIBUTE, MESSAGES, type Locale } from '../i18n/messages'
import { getBrowserStorage, hasGuestData, probeStorage, type StorageLike } from '../storage/scopedStorage'
import { createSaveTracker } from './saveTracker'
import './guest.css'

// The editable application loads only when a guest tree is opened.
const GuestApp = lazy(() => import('./GuestApp'))
// The memory-only growth story (M1.3-R1) loads only when it is opened.
const GrowthStoryOverlay = lazy(() => import('../tutorial/GrowthStoryOverlay'))

type EntryCheck = { base: StorageLike | null; guestExists: boolean }

// Welcome writes nothing: only a read-only presence check of the guest
// snapshot. No account scope or legacy key is read. The presence result is a
// Welcome label only; it never drives initialization.
function checkEntry(): EntryCheck {
  const base = getBrowserStorage()
  return { base, guestExists: base !== null && hasGuestData(base) }
}

type GuestEntryProps = { locale: Locale; onLocaleChange: (locale: Locale) => void; onShowLogin: () => void; onShowSignUp?: () => void }

type View = 'welcome' | 'guest'

/**
 * Signed-out surface: Welcome (S01), then the local guest tree (S04). The
 * M1.3-R1 growth story is an overlay over the still-mounted Welcome, so it
 * never changes the view. M1.2-R1: once opened, the guest session stays mounted for
 * the life of this entry. Back to Home only hides it (hidden + inert), and
 * Continue reveals the same instance, so role, records, unsaved edits, form
 * drafts, positions, the save tracker and a paused or blocked state survive.
 */
export function GuestEntry({ locale, onLocaleChange, onShowLogin, onShowSignUp }: GuestEntryProps) {
  const [entry] = useState(checkEntry)
  // The probe writes, so it runs only when the visitor opens a guest tree (§ 25
  // TDDDG). The story, Home and Continue to an open session never run it.
  const [available, setAvailable] = useState(entry.base !== null)
  // Lifted from GuestApp (semantics unchanged), so Welcome stays accurate.
  const [tracker] = useState(createSaveTracker)
  // GuestApp opens its repository while rendering, and that load's writes are
  // recorded by this tracker. Welcome's copy of the state is therefore plain
  // React state updated after the current render: an external-store read here
  // would make React discard and restart GuestApp's first render, which would
  // construct a second repository and repeat the load's writes.
  const [saveFailed, setSaveFailed] = useState(false)
  useEffect(() => tracker.subscribe(() => queueMicrotask(() => setSaveFailed(tracker.get() === 'failed'))), [tracker])
  const [sessionOpen, setSessionOpen] = useState(false)
  const [view, setView] = useState<View>('welcome')
  // Welcome focuses its heading only when it was reached through Back to Home.
  const [arrivedFromHome, setArrivedFromHome] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const homeOpener = useRef<HTMLElement | null>(null)
  const homeScrollY = useRef(0)
  const returning = useRef(false)
  const [growthStoryOpen, setGrowthStoryOpen] = useState(false)
  const growthStoryButtonRef = useRef<HTMLButtonElement>(null)
  const growthStoryClosedByUser = useRef(false)
  const t = MESSAGES[locale]
  // The safe hold suppresses the growth story as well as guest entry.
  const tutorialEnabled = FEATURES.tutorial && !FEATURES.safeHold
  const guestBase = available ? entry.base : null

  // Opens the guest tree, or reveals the preserved session. Without usable
  // storage it stays on Welcome, which explains why (D8).
  const continueOrStart = () => {
    if (!guestBase) { setView('welcome'); return }
    if (!sessionOpen && probeStorage(guestBase) !== 'available') { setAvailable(false); return }
    if (sessionOpen) returning.current = true
    setSessionOpen(true)
    setView('guest')
  }

  const goHome = useCallback(() => {
    // Fallback guard (no native showModal): a dialog open inside the session
    // keeps document-level Escape/Tab handlers, so it must not be hidden.
    if (hostRef.current?.querySelector('dialog[open]')) return
    homeOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    homeScrollY.current = window.scrollY
    setArrivedFromHome(true)
    setView('welcome')
  }, [])

  // The only place guest code asks AuthGate to show the login form, in log-in
  // or sign-up mode. With nothing unsaved it opens directly; while Not saved it
  // requires an explicit, accurate discard choice. Cancel changes nothing. The
  // guard never reads, writes, copies or transfers guest data.
  const requestAccount = (open: () => void, message: string) => {
    if (tracker.get() !== 'failed') { open(); return }
    if (window.confirm(message)) open()
  }
  // Welcome Sign in and D6 Continue to sign in: unchanged text and log-in mode.
  const requestSignIn = () => requestAccount(onShowLogin, t.signInDiscardConfirm)
  const requestCreateAccount = onShowSignUp ? () => requestAccount(onShowSignUp, t.createAccountDiscardConfirm) : undefined

  const showGuest = view === 'guest' && guestBase !== null
  // The story's trees carry their own SVG ID prefixes, so it is also offered
  // while a guest session is preserved (hidden) under Welcome.
  const openGrowthStory = tutorialEnabled ? () => setGrowthStoryOpen(true) : undefined
  // Stable, so tracker or locale re-renders never re-run the overlay's effects.
  const closeGrowthStory = useCallback(() => { growthStoryClosedByUser.current = true; setGrowthStoryOpen(false) }, [])
  // Focus returns to the Welcome control only after an explicit close.
  useEffect(() => {
    if (growthStoryOpen || !growthStoryClosedByUser.current) return
    growthStoryClosedByUser.current = false
    const opener = growthStoryButtonRef.current
    if (opener?.isConnected) opener.focus()
  }, [growthStoryOpen])

  useEffect(() => {
    if (!showGuest || !returning.current) return
    returning.current = false
    const host = hostRef.current
    if (!host) return
    // A paused or blocked screen takes focus on its heading; otherwise the
    // control that opened Home, when it is still there; else the host.
    const screenHeading = host.querySelector<HTMLElement>('[data-guest-screen-heading]')
    const opener = homeOpener.current
    if (screenHeading) screenHeading.focus()
    else if (opener && opener.isConnected && host.contains(opener)) opener.focus()
    else host.focus()
    window.scrollTo(0, homeScrollY.current)
  }, [showGuest])

  const loading = (message: string) => <main className="guest-screen" lang={LANG_ATTRIBUTE[locale]}><p role="status">{message}</p></main>

  return <>
    {/* An unavailable probe never mounts the guest app, so nothing can look saved. */}
    {sessionOpen && guestBase && <div className="guest-session-host" ref={hostRef} tabIndex={-1} hidden={!showGuest} inert={!showGuest}>
      <Suspense key="guest" fallback={loading(t.loadingGuest)}>
        <GuestApp base={guestBase} tracker={tracker} locale={locale} onUseAccount={requestSignIn} onHome={goHome} visible={showGuest} />
      </Suspense>
    </div>}
    {!showGuest && <WelcomeScreen locale={locale} onLocaleChange={onLocaleChange} storageAvailable={available}
      guestExists={(available && entry.guestExists) || sessionOpen} saveFailed={saveFailed} focusHeading={arrivedFromHome}
      onStart={continueOrStart} onSignIn={requestSignIn} onCreateAccount={requestCreateAccount}
      onGrowthStory={openGrowthStory} growthStoryButtonRef={growthStoryButtonRef} />}
    {/* Closing unmounts the story, which discards its memory storage, clock
        and repository. Welcome and any preserved session stay mounted. */}
    {growthStoryOpen && tutorialEnabled && !showGuest && <Suspense key="growth-story" fallback={null}>
      <GrowthStoryOverlay locale={locale} onClose={closeGrowthStory} />
    </Suspense>}
  </>
}

/** Shown above the existing login form when it was opened from guest entry. */
export function LoginReturn({ locale, onReturn }: { locale: Locale; onReturn: () => void }) {
  const t = MESSAGES[locale]
  return <nav className="entry-return" lang={LANG_ATTRIBUTE[locale]} aria-label={t.loginReturn}>
    <button type="button" onClick={onReturn}><span aria-hidden="true">← </span>{t.loginReturn}</button>
  </nav>
}
