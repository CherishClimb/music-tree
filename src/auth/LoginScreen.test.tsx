// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LoginScreen } from './LoginScreen'

// Mocked Auth only: no live sign-up, email or account is ever contacted.
const auth = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}
const client = { auth } as unknown as SupabaseClient

beforeEach(() => {
  vi.resetAllMocks()
  auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null })
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
})
afterEach(cleanup)

const password = () => screen.getByLabelText('Password') as HTMLInputElement
const fill = async () => {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), '  parent@example.com ')
  await user.type(password(), 'test-password')
  return user
}
const expectSignUpMode = () => {
  expect(screen.getByText('Create your account')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Create account' }).getAttribute('type')).toBe('submit')
  expect(screen.getByRole('button', { name: 'Back to log in' })).toBeTruthy()
  expect(password().getAttribute('autocomplete')).toBe('new-password')
  expect(password().getAttribute('minlength')).toBe('6')
  expect(password().getAttribute('aria-describedby')).toBe('auth-password-help')
  expect(screen.getByText('Use at least 6 characters.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Forgot Password?' })).toBeNull()
}
const expectLogInMode = () => {
  expect(screen.getByText('Welcome back. Let your music grow.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Log in' }).getAttribute('type')).toBe('submit')
  expect(screen.getByRole('button', { name: 'Create account' }).getAttribute('type')).toBe('button')
  expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeTruthy()
  expect(password().getAttribute('autocomplete')).toBe('current-password')
  expect(password().getAttribute('minlength')).toBeNull()
}

describe('LoginScreen initial mode (account entry)', () => {
  it('A1: default props open the unchanged log-in form', () => {
    render(<LoginScreen client={client} sessionError="" />)
    expectLogInMode()
  })

  it('A1: an explicit login mode is identical to the default', () => {
    const { container } = render(<LoginScreen client={client} sessionError="" />)
    const defaultMarkup = container.innerHTML
    cleanup()
    const explicit = render(<LoginScreen client={client} sessionError="" initialMode="login" />)
    expect(explicit.container.innerHTML).toBe(defaultMarkup)
  })

  it('A2: initialMode signup opens the existing sign-up form directly', () => {
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    expectSignUpMode()
  })

  it('A3: a recovery request wins over signup, and its Back shows log-in mode', async () => {
    render(<LoginScreen client={client} sessionError="" initialMode="signup" initialRecoveryRequest />)
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Back to log in' }))
    expectLogInMode()
  })

  it('A4: the existing toggle works both ways and keeps the email', async () => {
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Back to log in' }))
    expectLogInMode()
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('parent@example.com')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expectSignUpMode()
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('parent@example.com')
  })

  it('A5: opening, typing and toggling call no Auth API before an explicit submit', async () => {
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    await user.click(screen.getByRole('button', { name: 'Back to log in' }))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUp).not.toHaveBeenCalled()
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('A6: submit calls signUp once with the trimmed email and unchanged redirect; a double submit is ignored', async () => {
    let finish!: (value: unknown) => void
    auth.signUp.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    await fill()
    const form = screen.getByLabelText('Email').closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(screen.getByRole('button', { name: 'Please wait…' })).toBeTruthy()
    expect((screen.getByLabelText('Email') as HTMLInputElement).disabled).toBe(true)
    expect(auth.signUp).toHaveBeenCalledTimes(1)
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'parent@example.com', password: 'test-password',
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
    finish({ data: { session: null }, error: null })
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('A7: confirmation required clears the password and keeps sign-up mode', async () => {
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect((await screen.findByRole('status')).textContent).toBe('Check your email for a confirmation link, then come back to log in.')
    expect(password().value).toBe('')
    expectSignUpMode()
  })

  it('A7: a provider error is shown and sign-up mode stays', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: { message: 'Signups not allowed for this instance' } })
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Signups not allowed for this instance')
    expect(screen.queryByRole('status')).toBeNull()
    expectSignUpMode()
  })

  it('A7: a thrown request shows the connection error and re-enables the form', async () => {
    auth.signUp.mockRejectedValue(new Error('offline'))
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Unable to connect')
    expect(password().disabled).toBe(false)
    expectSignUpMode()
  })

  it('A7: a returned session shows no confirmation message', async () => {
    auth.signUp.mockResolvedValue({ data: { session: { user: { id: 'new-user' } } }, error: null })
    render(<LoginScreen client={client} sessionError="" initialMode="signup" />)
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUp).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
