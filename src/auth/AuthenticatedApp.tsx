import { lazy, Suspense, useState } from 'react'
import { AuthGate } from './AuthGate'
import { FEATURES } from '../featureFlags'
import { GuestEntry, LoginReturn } from '../guest/GuestEntry'
import { detectLocale, type Locale } from '../i18n/messages'
import { LegalLinks } from '../legal/LegalLinks'

// Load the account application only after sign-in.
const CloudApp = lazy(() => import('../cloud/CloudApp'))

export function AuthenticatedApp() {
  // Locale of the new M1.2 surfaces only; kept in memory, never stored.
  const [locale, setLocale] = useState<Locale>(() => detectLocale())
  // The safe hold always suppresses every guest entry (M1.1 §4.7). With the
  // flag off, AuthGate receives no signed-out hook: the M1.1 entry exactly.
  const guestEntry = FEATURES.guestMode && !FEATURES.safeHold
  // Legal links sit beside AuthGate, never inside it: every gate state shows
  // them, and they cannot change recovery, sessions or the mounted app.
  return <>
    <AuthGate
      renderSignedOut={guestEntry ? (showLogin, showSignUp) => <GuestEntry locale={locale} onLocaleChange={setLocale} onShowLogin={showLogin} onShowSignUp={showSignUp} /> : undefined}
      renderLoginReturn={guestEntry ? (back) => <LoginReturn locale={locale} onReturn={back} /> : undefined}
    >{(user) =>
      <Suspense fallback={<main className="auth-screen"><p role="status">Loading Music Tree...</p></main>}>
        <CloudApp key={user.id} userId={user.id} locale={locale} />
      </Suspense>
    }</AuthGate>
    <LegalLinks />
  </>
}
