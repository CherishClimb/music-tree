// @vitest-environment jsdom
// MUSIC-TREE-LEGAL-001: the legal footer is reachable in every existing gate
// state through the real entry chain (AuthenticatedApp -> AuthGate ->
// GuestEntry / LoginScreen / PasswordRecoveryScreen / CloudApp) without
// changing what AuthGate renders, focus, form drafts or Auth calls.
// Supabase Auth, browser storage and the account app are synthetic doubles;
// no network, account or real data is used.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { AuthenticatedApp } from './AuthenticatedApp'
import { AuthGate } from './AuthGate'
import { createRecordingStorage, type RecordingStorage } from '../test/fixtures/populatedContexts'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, configured: true, flags: { safeHold: false, guestMode: true, tutorial: true } }))
vi.mock('../lib/supabase', () => ({ get supabase() { return env.configured ? { auth } : null } }))
vi.mock('../featureFlags', () => ({ FEATURES: env.flags }))
vi.mock('../storage/scopedStorage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../storage/scopedStorage')>()
  return { ...original, getBrowserStorage: vi.fn(() => env.base) }
})
// The account app itself is out of scope here; a stand-in proves the footer
// sits beside it and the keyed mount is unchanged.
vi.mock('../cloud/CloudApp', () => ({ default: ({ userId }: { userId: string }) => <main><h1>Account app {userId}</h1></main> }))

const USER_ID = '00000000-0000-4000-8000-0000000000aa'
const session: Session = {
  access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', token_type: 'bearer', expires_in: 3600,
  user: { id: USER_ID, email: 'parent@example.test', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
}
const WELCOME_HEADING = { name: 'A Music Tree, waiting just for you' }
let listeners: ((event: AuthChangeEvent, value: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, value: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, value) }) }
let base: RecordingStorage

const footer = () => screen.getByRole('contentinfo')
const legalHrefs = () => within(footer()).getAllByRole('link').map((link) => link.getAttribute('href'))
const expectFooterLast = (container: HTMLElement) => {
  const nav = within(footer()).getByRole('navigation', { name: 'Rechtliches' })
  expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual([
    'Impressum (öffnet in einem neuen Tab)', 'Datenschutz (öffnet in einem neuen Tab)',
  ])
  // Outside every gate surface: the footer is the container's last child, not
  // nested in AuthGate's main/section, and is the last stop in tab order.
  expect(container.lastElementChild).toBe(footer())
  expect(footer().closest('main')).toBeNull()
  const focusable = [...container.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])')]
  expect(focusable.slice(-2).map((element) => element.textContent)).toEqual([
    'Impressum (öffnet in einem neuen Tab)', 'Datenschutz (öffnet in einem neuen Tab)',
  ])
}

beforeEach(() => {
  listeners = []
  env.configured = true
  env.flags.safeHold = false
  env.flags.guestMode = true
  base = createRecordingStorage()
  env.base = base
  window.history.replaceState(null, '', '/')
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
  auth.onAuthStateChange.mockImplementation((notify: (event: AuthChangeEvent, value: Session | null) => void) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  auth.signOut.mockResolvedValue({ error: null })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('legal footer in every gate state (mocked Auth only)', () => {
  it('signed-out Welcome: footer after the Welcome surface, which renders exactly as AuthGate alone renders it', async () => {
    const { container } = render(<AuthenticatedApp />)
    await screen.findByRole('heading', WELCOME_HEADING)
    expectFooterLast(container)
    // Built from BASE_URL ('/' under Vitest, './' in the Vite build; see dist checks).
    expect(legalHrefs()).toEqual([`${import.meta.env.BASE_URL}impressum/index.html`, `${import.meta.env.BASE_URL}datenschutz/index.html`])
    // Everything before the footer is the unchanged gate output.
    const gateMarkup = [...container.children].slice(0, -1).map((element) => element.outerHTML).join('')
    cleanup()
    listeners = []
    const { GuestEntry } = await import('../guest/GuestEntry')
    const alone = render(<AuthGate renderSignedOut={(showLogin, showSignUp) => <GuestEntry locale="en" onLocaleChange={() => {}} onShowLogin={showLogin} onShowSignUp={showSignUp} />}>{() => null}</AuthGate>)
    await screen.findByRole('heading', WELCOME_HEADING)
    expect(alone.container.innerHTML).toBe(gateMarkup)
  })

  it.each([
    ['Already have a tree? Sign in.', 'Welcome back. Let your music grow.', 'Log in'],
    ['Create an account', 'Create your account', 'Create account'],
  ])('%s: the form keeps focus, drafts and Auth calls unchanged with the footer present', async (entry, intro, submit) => {
    const { container } = render(<AuthenticatedApp />)
    await screen.findByRole('heading', WELCOME_HEADING)
    const opener = screen.getByRole('button', { name: entry })
    opener.focus()
    fireEvent.click(opener)
    expect(await screen.findByText(intro)).toBeTruthy()
    expect(screen.getByRole('button', { name: submit })).toBeTruthy()
    // Opening the entry moves no focus (account-entry plan D2 option a).
    expect(document.activeElement === opener || document.activeElement === document.body).toBe(true)
    expectFooterLast(container)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'draft@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'draft-password' } })
    // Activating a legal link is a native new-tab navigation; it never unmounts the form.
    const impressum = within(footer()).getByRole('link', { name: /Impressum/ })
    impressum.focus()
    expect(document.activeElement).toBe(impressum)
    expect(impressum.getAttribute('target')).toBe('_blank')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('draft@example.test')
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('draft-password')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
    expect(auth.signUp).not.toHaveBeenCalled()
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('guest mode off: the plain login screen still gets the footer', async () => {
    env.flags.guestMode = false
    const { container } = render(<AuthenticatedApp />)
    expect(await screen.findByText('Welcome back. Let your music grow.')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expectFooterLast(container)
  })

  it('safe hold: no Welcome, login with the footer', async () => {
    env.flags.safeHold = true
    const { container } = render(<AuthenticatedApp />)
    expect(await screen.findByText('Welcome back. Let your music grow.')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expectFooterLast(container)
  })

  it('backend not configured: Welcome and the not-configured card both keep the footer', async () => {
    env.configured = false
    const { container } = render(<AuthenticatedApp />)
    await screen.findByRole('heading', WELCOME_HEADING)
    expectFooterLast(container)
    fireEvent.click(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    expect(await screen.findByText(/Sign-in is not configured/)).toBeTruthy()
    expectFooterLast(container)
  })

  it('loading state shows the footer while the session is restored', () => {
    auth.getSession.mockReturnValue(new Promise(() => {}))
    const { container } = render(<AuthenticatedApp />)
    expect(screen.getByRole('status').textContent).toBe('Loading Music Tree...')
    expectFooterLast(container)
  })

  it('a recovery callback keeps precedence over Welcome; the recovery form shows with the footer', async () => {
    window.history.replaceState(null, '', '/?auth=recovery')
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    const { container } = render(<AuthenticatedApp />)
    await emit('PASSWORD_RECOVERY', session)
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(screen.queryByRole('heading', { name: `Account app ${USER_ID}` })).toBeNull()
    expectFooterLast(container)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('signed in: the keyed account app mounts once, the footer follows it, and signing out returns to Welcome with the footer', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    const { container } = render(<AuthenticatedApp />)
    const heading = await screen.findByRole('heading', { name: `Account app ${USER_ID}` })
    expectFooterLast(container)
    // A token refresh keeps the same mounted account app.
    await emit('TOKEN_REFRESHED', session)
    expect(screen.getByRole('heading', { name: `Account app ${USER_ID}` })).toBe(heading)
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' }))
    await screen.findByRole('heading', WELCOME_HEADING)
    expectFooterLast(container)
  })

  it('the footer adds no storage access of its own', async () => {
    env.flags.guestMode = false
    render(<AuthenticatedApp />)
    await screen.findByText('Welcome back. Let your music grow.')
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.getItem).not.toHaveBeenCalled()
  })
})
