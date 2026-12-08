import { clearObservedRecovery, getObservedRecoveryUserId, hasObservedRecovery } from './recoverySession'
import { createContext, Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { LoginScreen, type AuthEntryMode } from './LoginScreen'
import { PasswordRecoveryScreen, type RecoveryState } from './PasswordRecoveryScreen'
import { clearRecoveryLocation, markRecoveryView, readRecoveryCallback, RECOVERY_EVENT_WAIT_MS } from './passwordRecovery'
import './auth.css'

// prepareCleanup is asked before sign-out; what it returns runs only after a
// successful, explicit logout.
export type LogoutGuard = { register: (check: () => boolean, prepareCleanup?: () => (() => void) | null) => () => void }
// The signed-in app registers whether it holds changes not yet saved to cloud.
// eslint-disable-next-line react-refresh/only-export-components -- shared with CloudGate
export const LogoutGuardContext = createContext<LogoutGuard | null>(null)
export const UNSYNCED_LOGOUT_MESSAGE = 'Some changes are not saved to the cloud yet. They stay on this device for this account. Log out anyway?'

type AuthGateProps = {
  children: ReactNode | ((user: User) => ReactNode)
  // M1.2 optional signed-out surface (Welcome / guest). Used only after
  // recovery and session restoration have been evaluated, so a recovery
  // callback/event or a stored session never shows it. Absent: LoginScreen.
  // showSignUp opens the same LoginScreen in its existing sign-up mode.
  renderSignedOut?: (showLogin: () => void, showSignUp: () => void) => ReactNode
  // Rendered above LoginScreen when it was opened from renderSignedOut.
  renderLoginReturn?: (returnToSignedOut: () => void) => ReactNode
}

export function AuthGate({ children, renderSignedOut, renderLoginReturn }: AuthGateProps) {
  const [initialCallback] = useState(() => readRecoveryCallback())
  const [recovery, setRecovery] = useState<RecoveryState>(() => ({
    kind: initialCallback.invalid ? 'invalid' : (initialCallback.requested || getObservedRecoveryUserId() !== null) ? 'waiting' : 'none',
  }))
  const recoveryRef = useRef(recovery)
  const changeRecovery = useCallback((next: RecoveryState) => {
    recoveryRef.current = next
    setRecovery(next)
  }, [])
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [initialized, setInitialized] = useState(false)
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [requestNew, setRequestNew] = useState(false)
  const [requestedMode, setRequestedMode] = useState<AuthEntryMode | null>(null)
  const showLogin = useCallback(() => setRequestedMode('login'), [])
  const showSignUp = useCallback(() => setRequestedMode('signup'), [])
  const returnToSignedOut = useCallback(() => {
    setRequestedMode(null)
    setRequestNew(false)
    setError('')
  }, [])
  const logoutChecks = useRef(new Map<() => boolean, (() => (() => void) | null) | undefined>())
  const logoutGuard = useMemo<LogoutGuard>(() => ({
    register: (check, prepareCleanup) => {
      logoutChecks.current.set(check, prepareCleanup)
      return () => { logoutChecks.current.delete(check) }
    },
  }), [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    let receivedAuthEvent = false
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      receivedAuthEvent = true
      const current = recoveryRef.current
      if (event === 'PASSWORD_RECOVERY') {
        // Only the SDK's validated recovery event authorizes this view.
        // A URL marker or an ordinary existing session is not enough.
        if (current.kind !== 'invalid' && current.kind !== 'complete') {
          markRecoveryView()
          changeRecovery(nextSession?.user
            ? { kind: 'active', userId: nextSession.user.id }
            : { kind: 'invalid' })
        }
      } else if (current.kind !== 'invalid' && current.kind !== 'complete'
        && hasObservedRecovery(nextSession?.user.id)) {
        markRecoveryView()
        changeRecovery({ kind: 'active', userId: nextSession!.user.id })
      } else if (current.kind !== 'none' && current.kind !== 'complete') {
        if (!nextSession?.user || (current.kind === 'active' && current.userId !== nextSession.user.id)) {
          changeRecovery({ kind: 'invalid' })
        }
      }
      setSession(nextSession)
      // A later sign-out returns to the signed-out surface, not the login form.
      if (nextSession?.user) setRequestedMode(null)
      setError('')
      setLoading(false)
      setInitialized(true)
    })

    // Subscribe first: late restoration must not replace a newer auth event.
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || receivedAuthEvent) return
      setSession(sessionError ? null : data.session)
      if (!sessionError && recoveryRef.current.kind !== 'invalid'
        && recoveryRef.current.kind !== 'complete' && hasObservedRecovery(data.session?.user.id)) {
        markRecoveryView()
        changeRecovery({ kind: 'active', userId: data.session!.user.id })
      } else if (recoveryRef.current.kind !== 'none') {
        if (sessionError || !data.session?.user) changeRecovery({ kind: 'invalid' })
        // No witnessed recovery event: restoration alone grants nothing.
      } else if (sessionError) {
        setError('Your session could not be restored. Please log in again.')
      }
      setLoading(false)
      setInitialized(true)
    }).catch(() => {
      if (!active || receivedAuthEvent) return
      if (recoveryRef.current.kind !== 'none') changeRecovery({ kind: 'invalid' })
      else setError('Your session could not be restored. Please log in again.')
      setLoading(false)
      setInitialized(true)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [changeRecovery])

  useEffect(() => {
    if (recovery.kind !== 'waiting' || !initialized) return
    // SDK initialization has finished. A marker without a recovery event (for
    // example refreshing an already-consumed callback) fails closed.
    const timer = window.setTimeout(() => {
      if (recoveryRef.current.kind === 'waiting') changeRecovery({ kind: 'invalid' })
    }, RECOVERY_EVENT_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [recovery.kind, initialized, changeRecovery])

  const logout = async () => {
    if (!supabase) return
    const unsynced = [...logoutChecks.current.keys()].some((check) => check())
    if (unsynced && !window.confirm(UNSYNCED_LOGOUT_MESSAGE)) return
    const cleanups = [...logoutChecks.current.values()].map((prepare) => prepare?.())
    setLoggingOut(true)
    setError('')
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) throw signOutError
      // A storage error here must not look like a failed logout.
      for (const cleanup of cleanups) try { cleanup?.() } catch (error) { console.warn('The saved local copy could not be removed.', error) }
      setSession(null)
    } catch {
      setError('Could not log out. Please check your connection and try again.')
    } finally {
      setLoggingOut(false)
    }
  }

  const finishRecovery = async () => {
    if (!supabase) return
    // Lock recovery before sign-out events; never briefly mount the cloud app.
    changeRecovery({ kind: 'complete' })
    clearObservedRecovery()
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
    if (signOutError) throw signOutError
    setSession(null)
    clearRecoveryLocation()
  }

  const exitRecovery = async (request: boolean) => {
    if (!supabase) return
    setError('')
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) throw signOutError
      setSession(null)
      clearObservedRecovery()
      clearRecoveryLocation()
      setRequestNew(request)
      changeRecovery({ kind: 'none' })
    } catch {
      setError('Could not sign out of this session. Please check your connection and try again.')
    }
  }

  if (!supabase) {
    const notConfigured = <main className="auth-screen"><section className="auth-card">
      <h1>Music Tree</h1>
      <p role="alert">Sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild the app.</p>
    </section></main>
    // Local guest entry needs no backend. A recovery callback still never shows it.
    if (!renderSignedOut || recovery.kind !== 'none') return notConfigured
    if (requestedMode === null) return <>{renderSignedOut(showLogin, showSignUp)}</>
    return <>{renderLoginReturn?.(returnToSignedOut)}{notConfigured}</>
  }
  // A recovery takes over the requested form. Leaving it shows today's log-in
  // form (its "Back to log in"), never a forced sign-up mode.
  if (recovery.kind !== 'none' && requestedMode === 'signup') setRequestedMode('login')
  if (recovery.kind !== 'none') return <PasswordRecoveryScreen client={supabase}
    recovery={recovery} exitError={error}
    onInvalid={() => changeRecovery({ kind: 'invalid' })}
    onPasswordUpdated={finishRecovery} onExit={exitRecovery} />
  if (loading) return <main className="auth-screen"><p role="status">Loading Music Tree...</p></main>
  if (!session?.user) {
    // A restoration error or a new-link request after recovery keeps the login form.
    const login = <LoginScreen client={supabase} sessionError={error} initialRecoveryRequest={requestNew}
      initialMode={requestedMode === 'signup' && !requestNew && !error ? 'signup' : 'login'} />
    if (!renderSignedOut) return login
    if (requestedMode === null && !requestNew && !error) return <>{renderSignedOut(showLogin, showSignUp)}</>
    return <>{renderLoginReturn?.(returnToSignedOut)}{login}</>
  }

  return <>
    <div className="auth-account-bar" aria-label="Account">
      <span className="auth-account-email">{session.user.email}</span>
      <button className="auth-logout" type="button" disabled={loggingOut} onClick={() => void logout()}>
        {loggingOut ? 'Logging out...' : 'Log out'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
    <LogoutGuardContext.Provider value={logoutGuard}>
      <Fragment key={session.user.id}>{typeof children === 'function' ? children(session.user) : children}</Fragment>
    </LogoutGuardContext.Provider>
  </>
}
