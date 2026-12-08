import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { LANG_ATTRIBUTE, LOCALE_NAMES, LOCALES, MESSAGES, type Locale } from '../i18n/messages'
import './entry.css'

// The illustration (tree renderer and creature artwork) loads separately, so
// the entry bundle stays light. Its fallback keeps the same box: no layout shift.
const WelcomeScene = lazy(() => import('./WelcomeScene'))

type WelcomeScreenProps = {
  locale: Locale
  onLocaleChange: (locale: Locale) => void
  // False without browser storage or after a failed probe on start. Disables
  // guest start (D8).
  storageAvailable: boolean
  // A guest tree exists on this browser or a session is preserved (label only).
  guestExists: boolean
  // M1.2-R1: the preserved guest session holds a failed write (Not saved).
  saveFailed?: boolean
  // M1.2-R1: reached through Back to Home, so the heading takes focus.
  focusHeading?: boolean
  onStart: () => void
  onSignIn: () => void
  // Opens the existing login card in its sign-up mode. Absent: Sign in only,
  // with no account button and no sync note.
  onCreateAccount?: () => void
  // M1.3-R1: the discreet "How your tree grows" control; present only when the
  // tutorial flag is on and the safe hold is off. The story is memory-only, so
  // it stays available when storage is unavailable (D8).
  onGrowthStory?: () => void
  // The control that opens the growth story, so the host can return focus.
  growthStoryButtonRef?: Ref<HTMLButtonElement>
}

// Welcome Page Refinement: one action button with its explanation as a
// tooltip. The tip shows while its information button (or the tip) is hovered
// and while the action or that button has keyboard focus (CSS); a tap or click
// on the information button toggles it for touch. The information
// button is a sibling, never inside the action button, so it cannot trigger
// the action. Escape hides the tip; it stays in the DOM, so aria-describedby
// keeps announcing it.
function ActionWithTip({ tipId, tip, infoLabel, tipAbove = false, children }: { tipId: string; tip: string; infoLabel: string; tipAbove?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); setDismissed(true) } }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
  useEffect(() => {
    if (!open) return
    // A tap or click elsewhere closes a tip opened from its information button.
    const onPointerDown = (event: PointerEvent) => { if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const className = ['entry-cta', tipAbove && 'entry-cta-tip-above', open && 'is-open', dismissed && 'is-dismissed'].filter(Boolean).join(' ')
  // A new hover or focus shows the tip again after an Escape.
  return <div ref={wrapperRef} className={className} onPointerEnter={() => setDismissed(false)} onFocus={() => setDismissed(false)}>
    {children}
    <button type="button" className="entry-info" aria-label={infoLabel} aria-expanded={open} aria-controls={tipId} aria-describedby={tipId}
      onClick={() => { setDismissed(false); setOpen((value) => !value) }}>
      <span aria-hidden="true">i</span>
    </button>
    <p id={tipId} role="tooltip" className="entry-tip">{tip}</p>
  </div>
}

// S01 (M1.2-R1): the full-page winter Welcome. No forced sign-in and no card;
// it reads no repository, profile or storage. WELCOME-DEMO-REFINE-001: the
// guest start/continue and "Create an account" share one action group, and
// the Welcome-only "Discover the magic" story entry is gone (the Child view
// keeps its own Story button).
export function WelcomeScreen({ locale, onLocaleChange, storageAvailable, guestExists, saveFailed = false, focusHeading = false, onStart, onSignIn, onCreateAccount, onGrowthStory, growthStoryButtonRef }: WelcomeScreenProps) {
  const t = MESSAGES[locale]
  const headingRef = useRef<HTMLHeadingElement>(null)
  const showSaveAlert = storageAvailable && saveFailed

  useEffect(() => { if (focusHeading) headingRef.current?.focus() }, [focusHeading])

  return <main className="entry-screen" lang={LANG_ATTRIBUTE[locale]} aria-labelledby="welcome-title">
    <header className="entry-bar">
      <p className="entry-brand" lang="en">Music Tree</p>
      <div className="entry-language">
        <label htmlFor="entry-language-select" className="entry-visually-hidden">{t.languageLabel}</label>
        <select id="entry-language-select" value={locale} onChange={(event) => onLocaleChange(event.target.value as Locale)}>
          {LOCALES.map((value) => <option key={value} value={value} lang={LANG_ATTRIBUTE[value]}>{LOCALE_NAMES[value]}</option>)}
        </select>
      </div>
    </header>
    <div className="entry-intro">
      <h1 id="welcome-title" ref={headingRef} tabIndex={-1}>{t.welcomeTitle}</h1>
      <p className="entry-tagline"><em>{t.welcomeTagline}</em></p>
    </div>
    <Suspense fallback={<div className="entry-scene" aria-hidden="true" />}>
      <WelcomeScene label={t.welcomeSceneLabel} />
    </Suspense>
    <div className="entry-actions">
      {!storageAvailable && <p id="entry-storage-alert" className="entry-alert" role="alert">{t.storageUnavailable}</p>}
      {showSaveAlert && <div id="entry-save-alert" className="entry-alert entry-save-alert" role="alert">
        <p><strong>{t.statusNotSaved}</strong></p>
        <p>{t.statusNotSavedHelp}</p>
      </div>}
      <div className="entry-cta-group">
        {/* Its tip opens above, so it never covers "Create an account" below or beside it. */}
        <ActionWithTip tipId="entry-local-body" tip={t.localOnlyBody} infoLabel={t.welcomeLocalInfo} tipAbove>
          <button type="button" className="entry-primary" disabled={!storageAvailable}
            aria-describedby={!storageAvailable ? 'entry-storage-alert' : showSaveAlert ? 'entry-save-alert' : 'entry-local-body'} onClick={onStart}>
            {guestExists ? t.continueTree : t.startTree}
          </button>
        </ActionWithTip>
        {/* The existing sign-up entry, unchanged; it stays usable without storage.
            Its tip promises no transfer of guest data. */}
        {onCreateAccount && <ActionWithTip tipId="entry-sync-body" tip={t.accountSyncNote} infoLabel={t.welcomeAccountInfo}>
          <button type="button" className="entry-account-primary" aria-describedby="entry-sync-body" onClick={onCreateAccount}>{t.welcomeCreateAccount}</button>
        </ActionWithTip>}
      </div>
      <p className="entry-support">{t.welcomeSupport}</p>
      {onGrowthStory && <button ref={growthStoryButtonRef} type="button" className="entry-text-button entry-growth-story" aria-haspopup="dialog" onClick={onGrowthStory}>{t.growthStoryOpen}</button>}
      <button type="button" className="entry-text-button entry-signin" onClick={onSignIn}>{t.welcomeSignIn}</button>
    </div>
  </main>
}
