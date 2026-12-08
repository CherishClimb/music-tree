// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import MusicTreeApp from '../App'
import { STORAGE_KEY } from '../data/localRepository'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createScopedStorage, scopePrefix } from '../storage/scopedStorage'
import { AuthGate } from './AuthGate'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))

const session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  user: {
    id: '00000000-0000-4000-8000-0000000000aa', email: 'musician@example.com', aud: 'authenticated',
    app_metadata: {}, user_metadata: {}, created_at: '2026-10-07T00:00:00Z',
  },
} satisfies Session
let notify: (event: AuthChangeEvent, session: Session | null) => void
const unsubscribe = vi.fn()
// The signed-in app runs inside its own account scope, as CloudApp provides it.
const App = ({ userId = session.user.id }: { userId?: string }) =>
  <RepositoryProvider storage={createScopedStorage(localStorage, { kind: 'account', userId })}><MusicTreeApp /></RepositoryProvider>
const LEGACY_FIXTURE = '{"existing":"legacy-practice-fixture"}'
const mount = () => render(<AuthGate>{(user) => <App userId={user.id} />}</AuthGate>)
const emit = async (event: AuthChangeEvent, value: Session | null) => {
  await act(async () => { notify(event, value) })
}
const fillCredentials = async () => {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email'), 'musician@example.com')
  await user.type(screen.getByLabelText('Password'), 'test-password')
  return user
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
  auth.onAuthStateChange.mockImplementation((callback) => {
    notify = callback
    return { data: { subscription: { unsubscribe } } }
  })
  auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null })
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
  auth.signOut.mockResolvedValue({ error: null })
})
afterEach(cleanup)

describe('Music Tree authentication boundary', () => {
  it('shows loading until authentication is known, then shows login instead of Music Tree', async () => {
    let resolveSession!: (value: unknown) => void
    auth.getSession.mockReturnValue(new Promise((resolve) => { resolveSession = resolve }))
    mount()
    expect(screen.getByRole('status').textContent).toContain('Loading Music Tree')
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
    await act(async () => { resolveSession({ data: { session: null }, error: null }) })
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
  })

  it('restores the persisted session on mount and again after a page remount', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    const first = mount()
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    first.unmount()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    mount()
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect(auth.getSession).toHaveBeenCalledTimes(2)
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('shows the existing application after a successful email/password login', async () => {
    auth.signInWithPassword.mockImplementation(async () => {
      notify('SIGNED_IN', session)
      return { data: { session }, error: null }
    })
    mount()
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'musician@example.com', password: 'test-password' })
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
  })

  it('displays Supabase login errors and allows a retry', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { message: 'Invalid login credentials' } })
    mount()
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Invalid login credentials')
    expect((screen.getByRole('button', { name: 'Log in' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
  })

  it('reports network failures without leaving the form disabled', async () => {
    auth.signInWithPassword.mockRejectedValue(new Error('offline'))
    mount()
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Unable to connect')
    expect((screen.getByLabelText('Password') as HTMLInputElement).disabled).toBe(false)
  })

  it('rejects empty credentials without contacting Supabase', async () => {
    mount()
    const email = await screen.findByLabelText('Email')
    fireEvent.submit(email.closest('form')!)
    expect(screen.getByRole('alert').textContent).toContain('email and password')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('supports account creation requiring email confirmation', async () => {
    mount()
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'musician@example.com', password: 'test-password',
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    expect((await screen.findByRole('status')).textContent).toContain('Check your email')
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('')
  })

  it('opens Music Tree when signup immediately returns an authenticated session', async () => {
    auth.signUp.mockImplementation(async () => {
      notify('SIGNED_IN', session)
      return { data: { session }, error: null }
    })
    mount()
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
  })

  it('logs out and returns to login while preserving Music Tree storage', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    localStorage.setItem(STORAGE_KEY, LEGACY_FIXTURE)
    mount()
    const button = await screen.findByRole('button', { name: 'Log out' })
    const scopedKey = scopePrefix({ kind: 'account', userId: session.user.id }) + STORAGE_KEY
    const storedTree = localStorage.getItem(scopedKey)
    expect(storedTree).not.toBeNull()
    await userEvent.click(button)
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
    expect(localStorage.getItem(scopedKey)).toBe(storedTree)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(LEGACY_FIXTURE)
  })

  it('keeps the application open and reports a failed logout', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    auth.signOut.mockResolvedValue({ error: { message: 'network error' } })
    mount()
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Could not log out')
    expect(screen.getByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Log out' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('responds to session refresh and sign-out events from another tab', async () => {
    mount()
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', session)
    expect(screen.getByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    await emit('TOKEN_REFRESHED', { ...session, access_token: 'refreshed-token' })
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
    await emit('SIGNED_OUT', null)
    expect(screen.getByLabelText('Email')).toBeTruthy()
  })

  it('does not overwrite a newer sign-out event with a stale restoration result', async () => {
    let resolveSession!: (value: unknown) => void
    auth.getSession.mockReturnValue(new Promise((resolve) => { resolveSession = resolve }))
    mount()
    await emit('SIGNED_OUT', null)
    await act(async () => { resolveSession({ data: { session }, error: null }) })
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
  })

  it.each(['returned', 'thrown'])('recovers from a %s session restoration error', async (kind) => {
    if (kind === 'returned') auth.getSession.mockResolvedValue({ data: { session: null }, error: { message: 'expired' } })
    else auth.getSession.mockRejectedValue(new Error('offline'))
    mount()
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('session could not be restored')
  })

  it('cleans up subscriptions during StrictMode setup and unmount', async () => {
    const view = render(<StrictMode><AuthGate>{(user) => <App userId={user.id} />}</AuthGate></StrictMode>)
    await waitFor(() => expect(auth.onAuthStateChange).toHaveBeenCalledTimes(2))
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(unsubscribe).toHaveBeenCalledTimes(2)
  })
})

describe('M1.2 optional signed-out hook', () => {
  const signedOut = vi.fn((showLogin: () => void) => <main><h1>Signed-out surface</h1><button type="button" onClick={showLogin}>Open sign-in</button></main>)
  const loginReturn = vi.fn((back: () => void) => <button type="button" onClick={back}>Return</button>)
  const mountWithHook = () => render(<AuthGate renderSignedOut={signedOut} renderLoginReturn={loginReturn}>{(user) => <App userId={user.id} />}</AuthGate>)
  beforeEach(() => { window.history.replaceState(null, '', '/') })
  afterEach(() => { window.history.replaceState(null, '', '/') })

  it('renders only after restoration is known, never during loading', async () => {
    let resolveSession!: (value: unknown) => void
    auth.getSession.mockReturnValue(new Promise((resolve) => { resolveSession = resolve }))
    mountWithHook()
    expect(screen.getByRole('status').textContent).toContain('Loading Music Tree')
    expect(signedOut).not.toHaveBeenCalled()
    await act(async () => { resolveSession({ data: { session: null }, error: null }) })
    expect(screen.getByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('a stored session restores the account and never shows the hook', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    mountWithHook()
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect(signedOut).not.toHaveBeenCalled()
  })

  it('opens the unchanged login with a return control; returning shows the hook again', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-in' }))
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Return' }))
    expect(screen.getByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('after sign-in from the login form, sign-out returns to the hook, not the login form', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-in' }))
    await emit('SIGNED_IN', session)
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
  })

  it('a session restoration error keeps the login form with its message', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: { message: 'expired' } })
    mountWithHook()
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('session could not be restored')
    fireEvent.click(screen.getByRole('button', { name: 'Return' }))
    expect(screen.getByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
  })

  it('a recovery callback and a recovery event take precedence over the hook', async () => {
    window.history.replaceState(null, '', '/?auth=recovery')
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    mountWithHook()
    await emit('PASSWORD_RECOVERY', session)
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(signedOut).not.toHaveBeenCalled()
  })

  it('a recovery event while the hook is shown replaces it with the recovery UI', async () => {
    mountWithHook()
    await screen.findByRole('heading', { name: 'Signed-out surface' })
    await emit('PASSWORD_RECOVERY', session)
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Signed-out surface' })).toBeNull()
  })
})

// ACCOUNT-ENTRY-PLAN §5 G1-G6 (mocked Auth only).
describe('Account entry: showSignUp on the signed-out hook', () => {
  const signedOut = vi.fn((showLogin: () => void, showSignUp: () => void) => <main>
    <h1>Signed-out surface</h1>
    <button type="button" onClick={showLogin}>Open sign-in</button>
    <button type="button" onClick={showSignUp}>Open sign-up</button>
  </main>)
  const loginReturn = vi.fn((back: () => void) => <button type="button" onClick={back}>Return</button>)
  const mountWithHook = () => render(<AuthGate renderSignedOut={signedOut} renderLoginReturn={loginReturn}>{(user) => <App userId={user.id} />}</AuthGate>)
  const expectSignUp = () => {
    expect(screen.getByText('Create your account')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create account' }).getAttribute('type')).toBe('submit')
    expect(screen.getByRole('button', { name: 'Back to log in' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Forgot Password?' })).toBeNull()
    expect((screen.getByLabelText('Password') as HTMLInputElement).autocomplete).toBe('new-password')
  }
  const expectLogIn = () => {
    expect(screen.getByRole('button', { name: 'Log in' }).getAttribute('type')).toBe('submit')
    expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeTruthy()
    expect(screen.queryByText('Create your account')).toBeNull()
  }
  const noAuthWrites = () => {
    expect(auth.signUp).not.toHaveBeenCalled()
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  }
  beforeEach(() => { window.history.replaceState(null, '', '/') })
  afterEach(() => { window.history.replaceState(null, '', '/') })

  it('G1: showSignUp opens the existing sign-up form with the return control and calls no Auth API', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-up' }))
    expectSignUp()
    expect(screen.getByRole('button', { name: 'Return' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Signed-out surface' })).toBeNull()
    noAuthWrites()
  })

  it('G2: showLogin, also when called with a click event argument, opens log-in mode', async () => {
    const direct = vi.fn((showLogin: () => void) => <button type="button" onClick={showLogin}>Direct sign-in</button>)
    render(<AuthGate renderSignedOut={direct} renderLoginReturn={loginReturn}>{(user) => <App userId={user.id} />}</AuthGate>)
    fireEvent.click(await screen.findByRole('button', { name: 'Direct sign-in' }))
    expectLogIn()
    expect(direct.mock.calls[0]).toHaveLength(2)
    noAuthWrites()
  })

  it('G3: the mode does not leak between openings: sign-up -> Return -> sign-in shows log-in, and back', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-up' }))
    expectSignUp()
    fireEvent.click(screen.getByRole('button', { name: 'Return' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open sign-in' }))
    expectLogIn()
    fireEvent.click(screen.getByRole('button', { name: 'Return' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open sign-up' }))
    expectSignUp()
    // A fresh form each opening: the earlier typed email is not kept.
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('')
    noAuthWrites()
  })

  it('G4: sign-up that returns a session opens the account app; logout returns to the hook, not the form', async () => {
    auth.signUp.mockImplementation(async () => {
      notify('SIGNED_IN', session)
      return { data: { session }, error: null }
    })
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-up' }))
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUp).toHaveBeenCalledTimes(1)
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'musician@example.com', password: 'test-password',
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('G4: confirmation-required sign-up stays on the sign-up form with the message', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-up' }))
    const user = await fillCredentials()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect((await screen.findByRole('status')).textContent).toContain('Check your email')
    expectSignUp()
    expect(screen.queryByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeNull()
  })

  it('G5: a stored session or a recovery callback never renders the hook', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    mountWithHook()
    expect(await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    cleanup()
    window.history.replaceState(null, '', '/?auth=recovery')
    mountWithHook()
    await emit('PASSWORD_RECOVERY', session)
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(signedOut).not.toHaveBeenCalled()
  })

  it('G5: a restoration error keeps today\'s log-in form', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: { message: 'expired' } })
    mountWithHook()
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectLogIn()
    expect(screen.getByRole('alert').textContent).toContain('session could not be restored')
  })

  it.each(['Open sign-in', 'Open sign-up'])('G5: a recovery event with a session over the %s form takes precedence; leaving it returns to the hook', async (entry) => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: entry }))
    await emit('PASSWORD_RECOVERY', session)
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByText('Create your account')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Back to log in' }))
    // As today for Sign in: the event's user cleared the requested form.
    expect(await screen.findByRole('heading', { name: 'Signed-out surface' })).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    noAuthWrites()
  })

  it.each(['Open sign-in', 'Open sign-up'])('G5: an invalid recovery over the %s form takes precedence; its Back to log in shows log-in, never sign-up', async (entry) => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: entry }))
    await emit('PASSWORD_RECOVERY', null)
    expect((await screen.findByRole('alert')).textContent).toContain('invalid, expired or already used')
    expect(screen.queryByText('Create your account')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Back to log in' }))
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
    expectLogIn()
    expect(screen.getByRole('button', { name: 'Return' })).toBeTruthy()
    noAuthWrites()
  })

  it('G5: a post-recovery new-link request shows the reset form, whose Back is log-in mode', async () => {
    mountWithHook()
    fireEvent.click(await screen.findByRole('button', { name: 'Open sign-up' }))
    await emit('PASSWORD_RECOVERY', null)
    await userEvent.click(await screen.findByRole('button', { name: 'Request a new link' }))
    expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Back to log in' }))
    expectLogIn()
    noAuthWrites()
  })
})
