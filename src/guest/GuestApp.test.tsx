// @vitest-environment jsdom
// M1.2 guest-mode matrix rows (plan §7.3 V21-V28 and the 1.2 parts of V17 and
// V24) through the real entry chain: AuthenticatedApp -> AuthGate ->
// GuestEntry -> WelcomeScreen / GuestApp -> RepositoryProvider -> App, and
// the unchanged account chain AuthGate -> CloudApp -> CloudGate -> App.
// Only Supabase Auth, the cloud table adapter and browser storage are
// synthetic in-memory doubles. No network, account or real data is used.
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type LocalRepository, type PersistedState } from '../data/localRepository'
import { createCloudSync } from '../data/cloudSync'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { AuthGate } from '../auth/AuthGate'
import { PROBE_KEY, type ScopedStorage } from '../storage/scopedStorage'
import {
  ACCOUNT_A, ACCOUNT_B, accountPrefix, createMemoryCloud, createRecordingStorage, guestPrefix,
  populatedSnapshot, seedContext, seedLegacy, sentinel, type RecordingStorage,
} from '../test/fixtures/populatedContexts'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, configured: true, flags: { safeHold: false, guestMode: true } }))
vi.mock('../lib/supabase', () => ({ get supabase() { return env.configured ? { auth } : null } }))
vi.mock('../featureFlags', () => ({ FEATURES: env.flags }))
vi.mock('../storage/scopedStorage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../storage/scopedStorage')>()
  return { ...original, getBrowserStorage: vi.fn(() => env.base) }
})
vi.mock('../data/localRepository', async (importOriginal) => {
  const original = await importOriginal<typeof import('../data/localRepository')>()
  return { ...original, createLocalRepository: vi.fn(original.createLocalRepository) }
})
vi.mock('../data/cloudSync', async (importOriginal) => {
  const original = await importOriginal<typeof import('../data/cloudSync')>()
  return { ...original, createCloudSync: vi.fn(original.createCloudSync) }
})
vi.mock('../data/cloudMusicTreeRepository', async (importOriginal) => {
  const original = await importOriginal<typeof import('../data/cloudMusicTreeRepository')>()
  return { ...original, createCloudMusicTreeRepository: vi.fn(() => env.cloud as CloudMusicTreeRepository) }
})

// Lazily imported chunks can take over a second to load on first use.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }
const APP_HEADING = { name: /^Magical (spring|summer|autumn|winter) practice$/ }
const WELCOME_HEADING = { name: 'A Music Tree, waiting just for you' }
const SAVED_TEXT = 'Saved on this browser only. Clearing browser data removes it.'
const NOT_SAVED_TEXT = 'Not saved — browser storage is full or unavailable.'
const STORAGE_ALERT = /not allowing Music Tree to save, so guest progress cannot be kept here/
const guestKey = () => guestPrefix() + STORAGE_KEY
const blobs: Blob[] = []
const fetchSpy = vi.fn()

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let outsideBefore: Map<string, string>

/** A browser with populated A and B account scopes and legacy bundle L. */
function setup() {
  base = createRecordingStorage()
  seedLegacy(base)
  seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
  seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
  memoryCloud = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') })
  env.base = base
  env.cloud = memoryCloud.cloud
}
const outsideGuest = () => new Map([...base.values].filter(([key]) => !key.startsWith(guestPrefix())))
/** Call after seeding: spies then see only application activity. */
function arm() {
  outsideBefore = outsideGuest()
  base.setItem.mockClear(); base.removeItem.mockClear(); base.getItem.mockClear(); base.clear.mockClear()
  vi.mocked(createLocalRepository).mockClear()
  vi.mocked(createCloudSync).mockClear()
  vi.mocked(createCloudMusicTreeRepository).mockClear()
}
const openSignedOut = (session: Session | null = null) => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  return render(<AuthenticatedApp />)
}
async function openGuest(name: 'Grow my Music Tree' | 'Continue my tree' = 'Grow my Music Tree') {
  fireEvent.click(await screen.findByRole('button', { name }))
  return screen.findByRole('heading', APP_HEADING)
}
async function savePractice(note: string, expected = 'Practice saved safely.') {
  fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: note } })
  fireEvent.click(screen.getByRole('button', { name: 'Save practice' }))
  return screen.findAllByText(expected)
}
function openSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
}
function renameChild(name: string) {
  openSettings()
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Save child profile' }))
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
}
/** The repository the mounted guest App is using (the latest one constructed). */
const guestRepository = () => vi.mocked(createLocalRepository).mock.results.at(-1)!.value as LocalRepository
const positionsKey = () => guestPrefix() + CREATURE_POSITIONS_STORAGE_KEY
function grantReward(title: string) {
  fireEvent.change(screen.getByLabelText('Reward content'), { target: { value: title } })
  fireEvent.click(screen.getByRole('button', { name: 'Grant reward' }))
}
const storedGuest = () => JSON.parse(base.values.get(guestKey())!) as PersistedState
const storageEvent = (key: string | null) => act(async () => { window.dispatchEvent(new StorageEvent('storage', { key })) })
const downloads = () => Promise.all(blobs.map((blob) => blob.text()))

/** Every app write and removal stayed in the guest scope (or the disposable probe key). */
function expectGuestOnlyWrites() {
  for (const [key] of [...base.setItem.mock.calls, ...base.removeItem.mock.calls]) {
    expect(key === PROBE_KEY || key.startsWith(guestPrefix())).toBe(true)
  }
  expect(base.clear).not.toHaveBeenCalled()
  expect(base.values.has(PROBE_KEY)).toBe(false)
  expect(outsideGuest()).toEqual(outsideBefore)
}
/** No cloud adapter, sync controller, network request or Auth write. */
function expectNoBackend() {
  expect(fetchSpy).not.toHaveBeenCalled()
  expect(createCloudMusicTreeRepository).not.toHaveBeenCalled()
  expect(createCloudSync).not.toHaveBeenCalled()
  for (const call of Object.values(memoryCloud.cloud)) expect(call).not.toHaveBeenCalled()
  for (const call of [auth.signInWithPassword, auth.signUp, auth.signOut, auth.updateUser, auth.resetPasswordForEmail]) expect(call).not.toHaveBeenCalled()
}
/** Every repository was built on the guest scope only. */
function expectGuestRepositoriesOnly() {
  expect(createLocalRepository).toHaveBeenCalled()
  for (const [storage] of vi.mocked(createLocalRepository).mock.calls) {
    expect((storage as ScopedStorage).ownsPhysicalKey(guestKey())).toBe(true)
    expect((storage as ScopedStorage).ownsPhysicalKey(accountPrefix(ACCOUNT_A) + STORAGE_KEY)).toBe(false)
  }
}

beforeEach(() => {
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  vi.clearAllMocks()
  listeners = []
  env.flags.safeHold = false
  env.flags.guestMode = true
  env.configured = true
  blobs.length = 0
  window.history.replaceState(null, '', '/')
  auth.onAuthStateChange.mockImplementation((notify) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((item) => item !== notify) } } } }
  })
  auth.signOut.mockImplementation(async () => { for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => { blobs.push(blob as Blob); return 'blob:test' })
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal('fetch', fetchSpy)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

describe('V21 guest persistence', () => {
  it('Welcome -> Start gives a Fresh guest tree; practice persists across refresh and reopen in the guest scope only, with no backend', async () => {
    setup()
    arm()
    const first = openSignedOut()
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByText(/tutorial/i)).toBeNull()
    expect(base.values.has(guestKey())).toBe(false)
    await openGuest()
    // Fresh: no account, guest or legacy sentinel anywhere.
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    expect(screen.getByRole('status', { name: '' }).textContent).toBe(SAVED_TEXT)
    await savePractice('GUEST-PRACTICE-NOTE')
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['GUEST-PRACTICE-NOTE'])
    first.unmount()

    // Refresh / reopen: a new page load finds the one guest tree of this browser.
    openSignedOut()
    await openGuest('Continue my tree')
    expect(screen.getByText('15 min · focused')).toBeTruthy()
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['GUEST-PRACTICE-NOTE'])
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expectGuestOnlyWrites()
    expectNoBackend()
    expectGuestRepositoriesOnly()
  })
})

describe('V22 guest <-> accounts with the real UI', () => {
  it('D6 warning, then A signs in and sees only A; guest data is not offered or uploaded; logout returns to Welcome; Continue shows only the guest tree', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('GUEST-CHILD-NAME')
    await savePractice('GUEST-PRACTICE-NOTE')
    const guestBefore = base.keysWithPrefix(guestPrefix())

    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    expect(screen.getByText('Your guest tree stays on this browser and is not moved to the account.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your guest tree stays here' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    // The existing sign-in, sign-up and recovery entry, unchanged.
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeTruthy()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')

    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(B|G|L)-/)
    expect(screen.queryByText(/existing Music Tree/)).toBeNull()
    expect(screen.queryByText('Guest mode')).toBeNull()
    expect(JSON.stringify(memoryCloud.states)).not.toMatch(/GUEST-/)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_B))).toEqual(new Map([...outsideBefore].filter(([key]) => key.startsWith(accountPrefix(ACCOUNT_B)))))
    expect(base.legacyKeys()).toEqual(new Map([...outsideBefore].filter(([key]) => !key.startsWith('music-tree:v2:'))))

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    // No cached account content after logout.
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    await openGuest('Continue my tree')
    expect(document.body.innerHTML).toContain('GUEST-CHILD-NAME')
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['GUEST-PRACTICE-NOTE'])
  })

  it('Stay in guest mode keeps the guest tree; Back to start from sign-in returns to Welcome with Continue', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('GUEST-CHILD-NAME')
    const useAccount = screen.getByRole('button', { name: 'Use an account instead' })
    fireEvent.click(useAccount)
    fireEvent.click(screen.getByRole('button', { name: 'Stay in guest mode' }))
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Use an account instead' }))

    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Back to start' }))
    await openGuest('Continue my tree')
    expect(document.body.innerHTML).toContain('GUEST-CHILD-NAME')
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('another tab signing in switches this guest tab to that account; the guest scope is untouched and not merged', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('GUEST-CHILD-NAME')
    const guestBefore = base.keysWithPrefix(guestPrefix())
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('B', 'child')))
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(A|G|L)-/)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
    expect(JSON.stringify(memoryCloud.states)).not.toMatch(/GUEST-/)
  })
})

describe('V23 guest cross-tab changes', () => {
  it('pauses on this scope\'s change with Reload latest and Export this tab\'s copy; other scopes are ignored; no silent overwrite or storage growth', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('TAB-ONE-NAME')
    await waitFor(() => expect(storedGuest().childProfile.displayName).toBe('TAB-ONE-NAME'))
    const otherTab = JSON.stringify({ ...storedGuest(), childProfile: { ...storedGuest().childProfile, displayName: 'TAB-TWO-NAME' } })
    base.values.set(guestKey(), otherTab)
    base.setItem.mockClear(); base.removeItem.mockClear()

    // Other accounts, legacy keys, the probe and the auth session key are ignored.
    for (const key of [accountPrefix(ACCOUNT_A) + STORAGE_KEY, STORAGE_KEY, PROBE_KEY, 'sb-test-auth-token']) await storageEvent(key)
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()

    await storageEvent(guestKey())
    expect(await screen.findByRole('heading', { name: 'Music Tree changed in another tab' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Editing is paused')
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    // Bounded and idempotent: repeated events and a full clear write nothing.
    for (let index = 0; index < 5; index += 1) await storageEvent(guestKey())
    await storageEvent(null)
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.values.get(guestKey())).toBe(otherTab)
    expect(base.keysWithPrefix(guestPrefix()).size).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'Export this tab\'s copy' }))
    const [tabCopy] = await downloads()
    expect(tabCopy).toContain('TAB-ONE-NAME')
    expect(tabCopy).not.toContain('TAB-TWO-NAME')

    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Reload latest' }))
    expect(screen.getByRole('heading', { name: 'Music Tree changed in another tab' })).toBeTruthy()
    expect(base.values.get(guestKey())).toBe(otherTab)

    fireEvent.click(screen.getByRole('button', { name: 'Reload latest' }))
    await screen.findByRole('heading', APP_HEADING)
    expect(document.body.innerHTML).toContain('TAB-TWO-NAME')
    expect(document.body.innerHTML).not.toContain('TAB-ONE-NAME')
    expect(storedGuest().childProfile.displayName).toBe('TAB-TWO-NAME')
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('a full clear by another tab pauses this tab; its copy stays exportable', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('TAB-ONE-NAME')
    await storageEvent(null)
    expect(await screen.findByRole('heading', { name: 'Music Tree changed in another tab' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export this tab\'s copy' }))
    expect((await downloads())[0]).toContain('TAB-ONE-NAME')
    expectGuestOnlyWrites()
  })
})

describe('V24 storage unavailable at start (D8)', () => {
  const variants = {
    quota: () => base.failWritesWhen(() => true),
    mismatch: () => base.getItem.mockImplementation((key: string) => key === PROBE_KEY ? null : base.values.get(key) ?? null),
    absent: () => { env.base = null },
  }
  it.each(Object.keys(variants) as (keyof typeof variants)[])('%s: Start is disabled with an alert; no guest mount and no saved text; sign-in still works', async (variant) => {
    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    variants[variant]()
    openSignedOut()
    // Welcome itself writes nothing; the probe runs when a guest tree is opened.
    if (variant !== 'absent') {
      const open = await screen.findByRole('button', { name: 'Continue my tree' })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(base.setItem).not.toHaveBeenCalled()
      expect(base.removeItem).not.toHaveBeenCalled()
      fireEvent.click(open)
      expect(base.setItem.mock.calls.map(([key]) => key)).toEqual([PROBE_KEY])
    }
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(STORAGE_ALERT)
    const start = screen.getByRole('button', { name: 'Grow my Music Tree' }) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    expect(start.getAttribute('aria-describedby')).toBe(alert.id)
    fireEvent.click(start)
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(screen.queryByText(/^Saved|^Gespeichert|已保存/)).toBeNull()
    expect(createLocalRepository).not.toHaveBeenCalled()
    for (const [key] of base.setItem.mock.calls) expect(key).toBe(PROBE_KEY)
    expect(outsideGuest()).toEqual(outsideBefore)

    fireEvent.click(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    // The account path is the unchanged M1.1 one for each storage condition.
    if (variant === 'absent') expect((await screen.findByRole('alert')).textContent).toContain('not allowing Music Tree to use its storage')
    else if (variant === 'quota') await waitFor(() => expect(createCloudSync).toHaveBeenCalledTimes(1))
    else await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(B|G|L)-/)
  })

  it('is distinct from the isolation failure: the safe hold shows no Welcome at all (V26)', async () => {
    setup()
    arm()
    env.flags.safeHold = true
    openSignedOut()
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(screen.queryByText(STORAGE_ALERT)).toBeNull()
    expect(base.setItem).not.toHaveBeenCalled()
  })
})

describe('V25 mid-session write failure', () => {
  it('shows a persistent Not saved alert with Export and Reload; never claims saved until a successful write; other scopes unchanged', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    base.failWritesWhen((key) => key.startsWith(guestPrefix()))

    renameChild('UNSAVED-NAME')
    const alert = await screen.findByText(NOT_SAVED_TEXT)
    expect(alert.closest('[role="alert"]')).not.toBeNull()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
    expect(screen.getAllByText('Browser storage is unavailable. Changes cannot be saved on this device right now.').length).toBeGreaterThan(0)
    await savePractice('FAILED-PRACTICE', 'Browser storage is unavailable. Changes cannot be saved on this device right now.')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
    // M1.2-R1: the confirmed-new guest tree was saved with the neutral name before the failure.
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')

    // Export current progress keeps this tab's unsaved data (existing repository semantics).
    fireEvent.click(screen.getByRole('button', { name: 'Export current progress' }))
    expect((await downloads())[0]).toContain('UNSAVED-NAME')

    // Reload last saved: cancel changes nothing; accept shows the last saved tree.
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(document.body.innerHTML).toContain('UNSAVED-NAME')
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    await waitFor(() => expect(document.body.innerHTML).not.toContain('UNSAVED-NAME'))
    // The reload's own rewrite still failed, so nothing claims saved yet.
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()

    base.failWritesWhen(null)
    await savePractice('RECOVERED-PRACTICE')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(NOT_SAVED_TEXT)).toBeNull()
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['RECOVERED-PRACTICE'])
    expect(outsideGuest()).toEqual(outsideBefore)
    expectNoBackend()
  })

  it('review-1 P1: a failed snapshot is not cleared by a successful write of another key; it clears only when the snapshot itself is saved', async () => {
    setup()
    arm()
    const first = openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key === guestKey())

    grantReward('UNSAVED-REWARD')
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    // The repository keeps the reward in memory; the stored snapshot does not have it.
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    expect(storedGuest().parentRewards).toEqual([])

    // Unrelated successful writes (positions) prove nothing about the snapshot.
    act(() => { guestRepository().saveCreaturePosition('bellwing-bird', { x: 0.3, y: 0.4 }) })
    expect(base.values.get(positionsKey())).toContain('0.3')
    expect(screen.getByText(NOT_SAVED_TEXT).closest('[role="alert"]')).not.toBeNull()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
    expect(screen.getByRole('button', { name: 'Reload last saved' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export current progress' }))
    expect((await downloads())[0]).toContain('UNSAVED-REWARD')

    // A refresh now would show only what is stored: no reward.
    expect(storedGuest().parentRewards).toEqual([])

    // A legitimate snapshot save writes the whole tree, including the reward.
    base.failWritesWhen(null)
    renameChild('SAVED-NAME')
    expect(await screen.findByText(SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(NOT_SAVED_TEXT)).toBeNull()
    expect(storedGuest().parentRewards.map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    first.unmount()

    // Refresh: the saved reward and position are really persisted.
    openSignedOut()
    await openGuest('Continue my tree')
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    expect(document.body.innerHTML).toContain('SAVED-NAME')
    expect(outsideGuest()).toEqual(outsideBefore)
    expectNoBackend()
  })

  it('review-1 P1 converse: a failed position write stays Not saved after successful snapshot writes until a confirmed reload discards it', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key === positionsKey())

    act(() => { expect(() => guestRepository().saveCreaturePosition('bellwing-bird', { x: 0.7, y: 0.2 })).toThrow() })
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    // Existing repository semantics: a position is applied only after its write succeeds.
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toBeUndefined()
    // Successful snapshot saves do not prove the position was saved.
    await savePractice('SNAPSHOT-OK')
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['SNAPSHOT-OK'])
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
    expect(base.values.has(positionsKey())).toBe(false)

    // A cancelled reload keeps the warning.
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()

    // A confirmed, successful reload explicitly discards the failed move.
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(await screen.findByText(SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(NOT_SAVED_TEXT)).toBeNull()
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toBeUndefined()
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['SNAPSHOT-OK'])
    expectNoBackend()
  })

  it('a failed first write at guest start shows Not saved immediately, never Saved', async () => {
    setup()
    arm()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    base.failWritesWhen((key) => key.startsWith(guestPrefix()))
    await openGuest()
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
  })
})

describe('V27 guest import/export (D7)', () => {
  it('exports only the guest tree; import validates, cancel changes nothing, accept replaces only the guest scope', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    openSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Export complete backup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export practice CSV' }))
    for (const text of await downloads()) expect(text).not.toMatch(/SENTINEL-/)

    const input = screen.getByLabelText('Import JSON backup')
    fireEvent.change(input, { target: { files: [new File(['{"not":"a backup"}'], 'bad.json', { type: 'application/json' })] } })
    expect(await screen.findByText(/backup|valid/i, { selector: '.data-tool-message' })).toBeTruthy()
    const guestBefore = base.values.get(guestKey())

    const backup = populatedSnapshot('G')
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.change(input, { target: { files: [new File([backup], 'guest.json', { type: 'application/json' })] } })
    expect(await screen.findByText('Import cancelled. Current data was not changed.')).toBeTruthy()
    expect(base.values.get(guestKey())).toBe(guestBefore)

    fireEvent.change(input, { target: { files: [new File([backup], 'guest.json', { type: 'application/json' })] } })
    expect(await screen.findByText('Backup restored successfully.')).toBeTruthy()
    expect(storedGuest().childProfile.displayName).toBe(sentinel('G', 'child'))
    expect(document.body.innerHTML).toContain(sentinel('G', 'child'))
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(A|B|L)-/)
    expectGuestOnlyWrites()
    expectNoBackend()
  })
})

// ACCOUNT-ENTRY-PLAN §3.3 and §5 (S2, G4, G6) through the real entry chain; mocked Auth only.
describe('Account entry: Create an account from Welcome', () => {
  const CREATE = { name: 'Create an account' }

  it('opens the existing sign-up form; a returned session mounts only that account; guest data is not copied; logout returns to Welcome', async () => {
    setup()
    arm()
    auth.signUp.mockImplementation(async () => {
      for (const notify of listeners) notify('SIGNED_IN', sessionFor(ACCOUNT_A))
      return { data: { session: sessionFor(ACCOUNT_A) }, error: null }
    })
    openSignedOut()
    await openGuest()
    renameChild('GUEST-CHILD-NAME')
    await savePractice('GUEST-PRACTICE-NOTE')
    const guestBefore = base.keysWithPrefix(guestPrefix())
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    fireEvent.click(await screen.findByRole('button', CREATE))
    expect(window.confirm).not.toHaveBeenCalled()
    expect(await screen.findByText('Create your account')).toBeTruthy()
    expect(auth.signUp).not.toHaveBeenCalled()
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new-parent@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUp).toHaveBeenCalledTimes(1)
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'new-parent@example.test', password: 'test-password',
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(B|G|L)-/)
    expect(JSON.stringify(memoryCloud.states)).not.toMatch(/GUEST-/)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_B))).toEqual(new Map([...outsideBefore].filter(([key]) => key.startsWith(accountPrefix(ACCOUNT_B)))))
    expect(base.legacyKeys()).toEqual(new Map([...outsideBefore].filter(([key]) => !key.startsWith('music-tree:v2:'))))
    for (const [key, value] of base.keysWithPrefix(accountPrefix(ACCOUNT_A))) expect(value, key).not.toMatch(/GUEST-/)

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    await openGuest('Continue my tree')
    expect(document.body.innerHTML).toContain('GUEST-CHILD-NAME')
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['GUEST-PRACTICE-NOTE'])
  })

  it('confirmation-required sign-up keeps the form with its message; Back to start returns to Welcome and the guest tree', async () => {
    setup()
    arm()
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', CREATE))
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'new-parent@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect((await screen.findByRole('status')).textContent).toContain('Check your email')
    expect(screen.getByText('Create your account')).toBeTruthy()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(createCloudSync).not.toHaveBeenCalled()
    expect(createCloudMusicTreeRepository).not.toHaveBeenCalled()
    expectGuestOnlyWrites()
  })

  it('G6: without a configured backend it shows the same not-configured card with Back to start', async () => {
    setup()
    arm()
    env.configured = false
    render(<AuthenticatedApp />)
    fireEvent.click(await screen.findByRole('button', CREATE))
    expect((await screen.findByRole('alert')).textContent).toContain('Sign-in is not configured')
    expect(screen.queryByLabelText('Email')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
    expect(await screen.findByRole('button', CREATE)).toBeTruthy()
    expect(auth.getSession).not.toHaveBeenCalled()
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('G6: flags off or the safe hold show no Welcome and no Create an account control', async () => {
    setup()
    arm()
    env.flags.guestMode = false
    openSignedOut()
    await screen.findByLabelText('Email')
    expect(screen.queryByRole('button', CREATE)).toBeNull()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    cleanup()
    env.flags.guestMode = true
    env.flags.safeHold = true
    openSignedOut()
    await screen.findByLabelText('Email')
    expect(screen.queryByRole('button', CREATE)).toBeNull()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
  })
})

describe('V28 entry precedence and flags off; V17 (1.2) recovery precedence', () => {
  it('flags off gives exactly the M1.1 signed-out entry and touches no storage', async () => {
    setup()
    arm()
    env.flags.guestMode = false
    openSignedOut()
    await screen.findByLabelText('Email')
    // MUSIC-TREE-LEGAL-001 (PO-approved test-only scope addition): the legal
    // footer beside AuthGate is the only addition; AuthGate's own output stays
    // byte-identical to the M1.1 entry.
    const footers = document.body.querySelectorAll('footer.legal-links')
    expect(footers).toHaveLength(1)
    const footerMarkup = footers[0].outerHTML
    const withFlagOff = document.body.innerHTML
    expect(withFlagOff.endsWith(`${footerMarkup}</div>`)).toBe(true)
    const gateOnly = `${withFlagOff.slice(0, -`${footerMarkup}</div>`.length)}</div>`
    cleanup()
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    render(<AuthGate>{() => null}</AuthGate>)
    await screen.findByLabelText('Email')
    expect(document.body.innerHTML).toBe(gateOnly)
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.getItem).not.toHaveBeenCalled()
  })

  it('a stored session restores only its own account: no Welcome, no probe, no guest read', async () => {
    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    openSignedOut(sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-(B|G|L)-/)
    expect(base.setItem.mock.calls.some(([key]) => key === PROBE_KEY)).toBe(false)
    expect(base.getItem.mock.calls.some(([key]) => key.startsWith(guestPrefix()))).toBe(false)
  })

  it('a recovery callback shows recovery first with the guest flag on: no Welcome, probe or data mount', async () => {
    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    const before = base.snapshot()
    window.history.replaceState(null, '', '/?auth=recovery')
    openSignedOut(sessionFor(ACCOUNT_A))
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(createLocalRepository).not.toHaveBeenCalled()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(before)
  })

  it('a recovery callback without a session never falls back to Welcome', async () => {
    setup()
    arm()
    window.history.replaceState(null, '', '/?auth=recovery')
    openSignedOut()
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(base.setItem).not.toHaveBeenCalled()
  })

  it('a recovery event during guest use replaces the guest tree with the recovery UI; guest data unchanged', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    renameChild('GUEST-CHILD-NAME')
    const guestBefore = base.keysWithPrefix(guestPrefix())
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(document.body.innerHTML).not.toContain('GUEST-CHILD-NAME')
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
  })

  it('guest entry needs no configured backend; sign-in then reports the existing configuration message', async () => {
    setup()
    arm()
    env.configured = false
    render(<AuthenticatedApp />)
    await openGuest()
    await savePractice('OFFLINE-GUEST')
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Sign-in is not configured')
    fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
    expect(await screen.findByRole('button', { name: 'Continue my tree' })).toBeTruthy()
    expect(auth.getSession).not.toHaveBeenCalled()
    expectGuestOnlyWrites()
    expectNoBackend()
  })
})
