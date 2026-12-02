import { lazy, Suspense, useCallback, useEffect, useRef, useState, type Ref } from 'react'
import { MusicTreeStory } from '../components/child/MusicTreeStory'
import { LANG_ATTRIBUTE, LOCALE_NAMES, LOCALES, MESSAGES, type Locale } from '../i18n/messages'
import './entry.css'

// The illustration (tree renderer and creature artwork) loads separately, so
// the entry bundle stays light. Its fallback keeps the same box: no layout shift.
const WelcomeScene = lazy(() => import('./WelcomeScene'))

type WelcomeScreenProps = {
  locale: Locale
  onLocaleChange: (locale: Locale) => void
  // Result of the one entry probe. False disables guest start (D8).
  storageAvailable: boolean
  // A guest tree exists on this browser or a session is preserved (label only).
  guestExists: boolean
  // M1.2-R1: the preserved guest session holds a failed write (Not saved).
  saveFailed?: boolean
  // M1.2-R1: reached through Back to Home, so the heading takes focus.
  focusHeading?: boolean
  onStart: () => void
  onSignIn: () => void
  // Opens the existing login card in its sign-up mode. Absent: Sign in only.
  onCreateAccount?: () => void
  // M1.3-R1: the discreet "How your tree grows" control; present only when the
  // tutorial flag is on and the safe hold is off. The story is memory-only, so
  // it stays available when storage is unavailable (D8).
  onGrowthStory?: () => void
  // The control that opens the growth story, so the host can return focus.
  growthStoryButtonRef?: Ref<HTMLButtonElement>
}

// S01 (M1.2-R1): the full-page winter Welcome. No forced sign-in and no card;
// it reads no repository, profile or storage.
export function WelcomeScreen({ locale, onLocaleChange, storageAvailable, guestExists, saveFailed = false, focusHeading = false, onStart, onSignIn, onCreateAccount, onGrowthStory, growthStoryButtonRef }: WelcomeScreenProps) {
  const t = MESSAGES[locale]
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [storyOpen, setStoryOpen] = useState(false)
  // Stable, so tracker or locale re-renders never re-run the story's open/focus effect.
  const closeStory = useCallback(() => setStoryOpen(false), [])
  const showSaveAlert = storageAvailable && saveFailed

  useEffect(() => { if (focusHeading) headingRef.current?.focus() }, [focusHeading])

  // The story renders outside <main>, so no Welcome style reaches it.
  return <><main className="entry-screen" lang={LANG_ATTRIBUTE[locale]} aria-labelledby="welcome-title">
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
      <p className="entry-lead">{t.welcomeLead}</p>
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
      <button type="button" className="entry-primary" disabled={!storageAvailable}
        aria-describedby={!storageAvailable ? 'entry-storage-alert' : showSaveAlert ? 'entry-save-alert' : 'entry-local-body'} onClick={onStart}>
        {guestExists ? t.continueTree : t.startTree}
      </button>
      <button type="button" className="entry-secondary" onClick={() => setStoryOpen(true)}>{t.discoverMagic}</button>
      <p className="entry-support">{t.welcomeSupport}</p>
      <p id="entry-local-body" className="entry-storage-note">{t.localOnlyBody}</p>
      {onGrowthStory && <button ref={growthStoryButtonRef} type="button" className="entry-text-button entry-growth-story" aria-haspopup="dialog" onClick={onGrowthStory}>{t.growthStoryOpen}</button>}
      {onCreateAccount
        ? <div className="entry-account">
          <button type="button" className="entry-text-button entry-signin" onClick={onSignIn}>{t.welcomeSignIn}</button>
          <button type="button" className="entry-text-button entry-create-account" onClick={onCreateAccount}>{t.welcomeCreateAccount}</button>
        </div>
        : <button type="button" className="entry-text-button entry-signin" onClick={onSignIn}>{t.welcomeSignIn}</button>}
    </div>
  </main>
  {storyOpen && <MusicTreeStory onClose={closeStory} />}</>
}
