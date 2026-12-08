// @vitest-environment jsdom
// M1.2-R1 acceptance matrix through the real entry chain (AuthenticatedApp ->
// AuthGate -> GuestEntry -> WelcomeScreen / GuestApp -> App): Back to Home
// preservation (H1-H9), guarded sign-in (G1-G9), neutral initialization
// (N1, N3, N5-N8; N2/N4/N9 also in guestRepository.test.ts) and the
// failed-load barrier (B1-B8). Only Supabase Auth, the cloud adapter and
// browser storage are synthetic in-memory doubles. No network, account or
// real data is used. No rendered-layout or screenshot evidence.
import { StrictMode } from 'react'
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { createFreshState, createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type LocalRepository, type PersistedState } from '../data/localRepository'
import { createCloudSync } from '../data/cloudSync'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { MESSAGES } from '../i18n/messages'
import { PROBE_KEY } from '../storage/scopedStorage'
import { createCreatureCollection, unlockEarnedCreatures } from '../domain/creatures/creatureCollection'
import {
  ACCOUNT_A, ACCOUNT_B, createMemoryCloud, createRecordingStorage, guestPrefix,
  populatedSnapshot, positionsJson, seedContext, seedLegacy, sentinel, type RecordingStorage,
} from '../test/fixtures/populatedContexts'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, flags: { safeHold: false, guestMode: true, tutorial: false } }))
vi.mock('../lib/supabase', () => ({ get supabase() { return { auth } } }))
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

const t = MESSAGES.en
const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }
const APP_HEADING = { name: /^Magical (spring|summer|autumn|winter) practice$/ }
const WELCOME_HEADING = { name: 'A Music Tree, waiting just for you' }
const BLOCKED_HEADING = { name: 'Your guest tree could not be opened' }
const PAUSED_HEADING = { name: 'Music Tree changed in another tab' }
const HOME = { name: 'Back to Home' }
const SIGN_IN = { name: 'Already have a tree? Sign in.' }
const SCENE = { name: 'A Music Tree with music friends in a snowy garden' }
const SAVED_TEXT = 'Saved on this browser only. Clearing browser data removes it.'
const NOT_SAVED_TEXT = 'Not saved — browser storage is full or unavailable.'
const STORAGE_MESSAGE = 'Browser storage is unavailable. Changes cannot be saved on this device right now.'
const guestKey = () => guestPrefix() + STORAGE_KEY
const positionsKey = () => guestPrefix() + CREATURE_POSITIONS_STORAGE_KEY
const blobs: Blob[] = []
const fetchSpy = vi.fn()

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let outsideBefore: Map<string, string>
// Read failures injected per physical key: 'all' throws every read; a number throws that many more.
let readFailures = new Map<string, 'all' | number>()
let readCounts = new Map<string, number>()

/** A browser with populated A and B account scopes and legacy bundle L. */
function setup() {
  base = createRecordingStorage()
  seedLegacy(base)
  seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
  seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
  memoryCloud = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') })
  env.base = base
  env.cloud = memoryCloud.cloud
  readFailures = new Map()
  readCounts = new Map()
  base.getItem.mockImplementation((key: string) => {
    readCounts.set(key, (readCounts.get(key) ?? 0) + 1)
    const failure = readFailures.get(key)
    if (failure === 'all' || (typeof failure === 'number' && failure > 0)) {
      if (typeof failure === 'number') readFailures.set(key, failure - 1)
      throw new DOMException('Storage read blocked', 'SecurityError')
    }
    return base.values.get(key) ?? null
  })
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
/** Back to Home from the visible session; resolves when Welcome shows. */
async function goHome() {
  const home = screen.getByRole('button', HOME)
  home.focus()
  fireEvent.click(home)
  return screen.findByRole('heading', WELCOME_HEADING)
}
const clickContinue = () => fireEvent.click(screen.getByRole('button', { name: 'Continue my tree' }))
async function savePractice(note: string, expected = 'Practice saved safely.') {
  fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: note } })
  fireEvent.click(screen.getByRole('button', { name: 'Save practice' }))
  return screen.findAllByText(expected)
}
function renameChild(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Save child profile' }))
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
}
function grantReward(title: string) {
  fireEvent.change(screen.getByLabelText('Reward content'), { target: { value: title } })
  fireEvent.click(screen.getByRole('button', { name: 'Grant reward' }))
}
/** The repository the mounted guest App is using (the latest one constructed). */
const guestRepository = () => vi.mocked(createLocalRepository).mock.results.at(-1)!.value as LocalRepository
const storedGuest = () => JSON.parse(base.values.get(guestKey())!) as PersistedState
const storageEvent = (key: string | null) => act(async () => { window.dispatchEvent(new StorageEvent('storage', { key })) })
const downloads = () => Promise.all(blobs.map((blob) => blob.text()))
const discardPrompts = () => vi.mocked(window.confirm).mock.calls.filter(([message]) => message === t.signInDiscardConfirm).length
const guestWrites = () => [...base.setItem.mock.calls, ...base.removeItem.mock.calls].filter(([key]) => key.startsWith(guestPrefix()))
const storageCalls = () => base.getItem.mock.calls.length + base.setItem.mock.calls.length + base.removeItem.mock.calls.length
const host = () => document.querySelector<HTMLElement>('.guest-session-host')!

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
/** The blocked screen exposes nothing editable or exportable and no tree. */
function expectBlockedOnly(hidden: string[] = []) {
  expect(screen.getByRole('heading', BLOCKED_HEADING)).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toBe(t.loadBlockedBody)
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Try again', 'Back to Home'])
  expect(document.querySelector('.topbar, .guest-panel, svg.music-tree, input, textarea, select, dialog')).toBeNull()
  expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
  for (const text of ['Lucy', 'Little Musician', 'Export', ...hidden]) expect(document.body.textContent).not.toContain(text)
}
const seededGuest = () => JSON.parse(populatedSnapshot('G')) as PersistedState

beforeEach(() => {
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  vi.clearAllMocks()
  listeners = []
  env.flags.safeHold = false
  env.flags.guestMode = true
  env.flags.tutorial = false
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
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

describe('H: Back to Home preserves the same guest session', () => {
  it('H1/H7: Parent -> Home -> Continue keeps the role, a form draft, an open D6 warning and records; focus moves to Welcome and back', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    await savePractice('SAVED-NOTE')
    fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: 'DRAFT-NOTE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    const homeButton = screen.getByRole('button', HOME)
    expect(within(document.querySelector('.topbar')!).getAllByRole('button')[0]).toBe(homeButton)

    await goHome()
    expect(document.activeElement).toBe(screen.getByRole('heading', WELCOME_HEADING))
    // Hidden, inert and still mounted; Welcome offers Continue.
    expect(host().hidden).toBe(true)
    expect(host().hasAttribute('inert')).toBe(true)
    expect(host().textContent).toContain('15 min · focused')
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(screen.queryByText(NOT_SAVED_TEXT)).toBeNull()

    clickContinue()
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(host().hidden).toBe(false)
    expect(host().hasAttribute('inert')).toBe(false)
    expect((screen.getByLabelText('Parent note') as HTMLTextAreaElement).value).toBe('DRAFT-NOTE')
    expect(screen.getByRole('heading', { name: 'Your guest tree stays here' })).toBeTruthy()
    expect(screen.getByText('15 min · focused')).toBeTruthy()
    expect(document.activeElement).toBe(homeButton)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expect(base.setItem.mock.calls.filter(([key]) => key === PROBE_KEY)).toHaveLength(1)
    expect(storedGuest().practiceRecords.map((record) => record.parentNote)).toEqual(['SAVED-NOTE'])
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('H2: Child -> Home -> Continue keeps the child view and a keyboard-moved creature position', async () => {
    setup()
    const state = createFreshState()
    state.childProfile.displayName = 'H2-CHILD'
    state.migrationBaseEarnedLeafCount = 30
    state.treeState.leafCount = 30
    state.creatureCollection = unlockEarnedCreatures(createCreatureCollection(), 30, '2026-10-07T12:00:00.000Z', () => 0)
    base.values.set(guestKey(), JSON.stringify(state))
    arm()
    openSignedOut()
    await openGuest('Continue my tree')
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    const visitor = await screen.findByRole('button', { name: /Move Bellwing Bird on tree/ })
    vi.spyOn(document.querySelector('.music-friends-world')!, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 400, bottom: 460, width: 400, height: 460, x: 0, y: 0, toJSON: () => ({}) })
    vi.spyOn(visitor, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 276, right: 84, bottom: 360, width: 84, height: 84, x: 0, y: 276, toJSON: () => ({}) })
    fireEvent.keyDown(visitor, { key: 'ArrowRight' })
    const moved = guestRepository().getCreaturePositions()['bellwing-bird']
    expect(moved).toEqual({ x: 0.125, y: 318 / 460 })
    const style = visitor.getAttribute('style')

    await goHome()
    clickContinue()
    expect(await screen.findByRole('heading', { name: 'H2-CHILD’s Music Tree' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Move Bellwing Bird on tree/ })).toBe(visitor)
    expect(visitor.getAttribute('style')).toBe(style)
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toEqual(moved)
    expect(JSON.parse(base.values.get(positionsKey())!)['bellwing-bird']).toEqual(moved)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expectGuestOnlyWrites()
  })

  it('H3: Teacher -> Home -> Continue keeps the teacher view', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    fireEvent.click(screen.getByRole('button', { name: 'Teacher' }))
    expect(await screen.findByRole('heading', { name: 'Weekly lesson evaluation' })).toBeTruthy()
    await goHome()
    clickContinue()
    expect(await screen.findByRole('heading', { name: 'Weekly lesson evaluation' })).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
  })

  it('H4: a failed save stays visible on Welcome and in the session; the unsaved edit survives Home and is exportable', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key.startsWith(guestPrefix()))
    renameChild('UNSAVED-NAME')
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()

    await goHome()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain(NOT_SAVED_TEXT)
    expect(alert.textContent).toContain(t.statusNotSavedHelp)
    expect(screen.getByRole('button', { name: 'Continue my tree' }).getAttribute('aria-describedby')).toBe(alert.id)
    clickContinue()
    await screen.findByRole('heading', APP_HEADING)
    expect(document.body.innerHTML).toContain('UNSAVED-NAME')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export current progress' }))
    expect((await downloads())[0]).toContain('UNSAVED-NAME')
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')

    base.failWritesWhen(null)
    await savePractice('RECOVERED')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expect(storedGuest().childProfile.displayName).toBe('UNSAVED-NAME')
  })

  it('H5: a cross-tab change while Home shows pauses the session; Continue shows the paused screen and its Home returns to Welcome; nothing is written', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    await goHome()
    base.setItem.mockClear(); base.removeItem.mockClear()
    await storageEvent(guestKey())
    expect(screen.getByRole('heading', WELCOME_HEADING)).toBeTruthy()
    clickContinue()
    expect(await screen.findByRole('heading', PAUSED_HEADING)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', PAUSED_HEADING))
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Reload latest', 'Export this tab\'s copy', 'Back to Home'])
    fireEvent.click(screen.getByRole('button', HOME))
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    clickContinue()
    expect(await screen.findByRole('heading', PAUSED_HEADING)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', PAUSED_HEADING))
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.keysWithPrefix(guestPrefix()).size).toBe(1)
  })

  it('H6: ordinary persistence: practice -> Home -> refresh -> Continue loads the record from the guest scope', async () => {
    setup()
    arm()
    const first = openSignedOut()
    await openGuest()
    await savePractice('PERSISTED-NOTE')
    await goHome()
    first.unmount()
    openSignedOut()
    await openGuest('Continue my tree')
    expect(screen.getByText('15 min · focused')).toBeTruthy()
    expect(guestRepository().getPracticeRecords().map((record) => record.parentNote)).toEqual(['PERSISTED-NOTE'])
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('H8: Home does nothing while a dialog is open without native modality; after Close it works', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    expect(typeof HTMLDialogElement.prototype.showModal).not.toBe('function')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(host().querySelector('dialog[open]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', HOME))
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(host().hidden).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(await goHome()).toBeTruthy()
  })

  it('H9: with the session preserved and Welcome shown, every ID in the document is unique and the Welcome tree is namespaced', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    await goHome()
    const scene = await screen.findByRole('img', SCENE)
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id)
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index)
    expect(duplicates).toEqual([])
    const welcomeIds = Array.from(scene.querySelectorAll('[id]'), (element) => element.id)
    expect(welcomeIds.length).toBeGreaterThan(4)
    for (const id of welcomeIds) expect(id.startsWith('welcome-scene-'), id).toBe(true)
    // The hidden live tree stays the only unprefixed instance.
    expect(host().querySelector('#trunkCrystal')).not.toBeNull()
    expect(document.querySelectorAll('#trunkCrystal')).toHaveLength(1)
  })

  it('W6/P1 (M1.3-R1): the growth story entry stays on Welcome while a session is preserved (its trees are prefixed); accounts get no Home control', async () => {
    setup()
    arm()
    env.flags.tutorial = true
    openSignedOut()
    expect(await screen.findByRole('button', { name: 'Watch the Magic Unfold' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try the interactive tutorial' })).toBeNull()
    await openGuest()
    await goHome()
    expect(screen.getByRole('button', { name: 'Watch the Magic Unfold' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try the interactive tutorial' })).toBeNull()
    cleanup()
    openSignedOut(sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(screen.queryByRole('button', HOME)).toBeNull()
    expect(document.querySelector('.app-home-button')).toBeNull()
  })
})

describe('G: guarded sign-in while Not saved (addendum A.1)', () => {
  /**
   * A saved start, then snapshot writes fail and a rename, a reward and a
   * creature move are made. (A failed practice save is rolled back by the
   * existing repository, so it is not unsaved data: it is not kept in memory.)
   */
  async function notSavedSession() {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    const lastSaved = base.values.get(guestKey())!
    base.failWritesWhen((key) => key === guestKey())
    await savePractice('ROLLED-BACK-PRACTICE', STORAGE_MESSAGE)
    renameChild('UNSAVED-NAME')
    grantReward('UNSAVED-REWARD')
    act(() => { guestRepository().saveCreaturePosition('bellwing-bird', { x: 0.3, y: 0.4 }) })
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    return lastSaved
  }

  it('G1/G3: Cancel changes nothing; Continue still holds the unsaved data, which stays exportable and guarded', async () => {
    await notSavedSession()
    await goHome()
    expect(screen.getByRole('alert').textContent).toContain(NOT_SAVED_TEXT)
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    const before = storageCalls()
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(vi.mocked(window.confirm).mock.calls.at(-1)).toEqual([t.signInDiscardConfirm])
    expect(discardPrompts()).toBe(1)
    expect(storageCalls()).toBe(before)
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.getByRole('heading', WELCOME_HEADING)).toBeTruthy()

    clickContinue()
    await screen.findByRole('heading', APP_HEADING)
    expect(guestRepository().getChildProfile().displayName).toBe('UNSAVED-NAME')
    expect(guestRepository().getPracticeRecords()).toEqual([])
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toEqual({ x: 0.3, y: 0.4 })
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Export current progress' }))
    const [exported] = await downloads()
    expect(exported).toContain('UNSAVED-NAME')
    expect(exported).toContain('UNSAVED-REWARD')
    await goHome()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(2)
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('G2: a deliberate continue discards only this tab\'s unsaved changes; the last saved tree loads after Back to start', async () => {
    const lastSaved = await notSavedSession()
    await goHome()
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(1)
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(document.querySelector('.guest-session-host')).toBeNull()
    expect(document.body.innerHTML).not.toContain('UNSAVED-')
    expect(base.values.get(guestKey())).toBe(lastSaved)
    fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
    base.failWritesWhen(null)
    await openGuest('Continue my tree')
    expect(guestRepository().getChildProfile().displayName).toBe('Little Musician')
    expect(guestRepository().getParentRewards()).toEqual([])
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('G4: a later successful write of the same key clears the guard', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key === guestKey())
    renameChild('UNSAVED-NAME')
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    base.failWritesWhen(null)
    await savePractice('SAVED-AGAIN')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    await goHome()
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(0)
    expect(await screen.findByLabelText('Email')).toBeTruthy()
  })

  it('G5: an unrelated successful write does not clear the guard, and the converse', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key === guestKey())
    renameChild('UNSAVED-NAME')
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    act(() => { guestRepository().saveCreaturePosition('bellwing-bird', { x: 0.2, y: 0.2 }) })
    expect(base.values.get(positionsKey())).toContain('0.2')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    await goHome()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(1)
    expect(screen.getByRole('heading', WELCOME_HEADING)).toBeTruthy()
    cleanup()

    setup()
    arm()
    openSignedOut()
    await openGuest()
    base.failWritesWhen((key) => key === positionsKey())
    act(() => { expect(() => guestRepository().saveCreaturePosition('bellwing-bird', { x: 0.7, y: 0.2 })).toThrow() })
    await savePractice('SNAPSHOT-OK')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    await goHome()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(2)
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('G6: D6 keeps its warning first; Continue to sign in then asks only while Not saved; cancel keeps the warning, panel and data', async () => {
    await notSavedSession()
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    expect(screen.getByText(t.useAccountWarning)).toBeTruthy()
    expect(discardPrompts()).toBe(0)
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(discardPrompts()).toBe(1)
    expect(screen.getByRole('heading', { name: 'Your guest tree stays here' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export current progress' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload last saved' })).toBeTruthy()
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(discardPrompts()).toBe(2)
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    cleanup()
    vi.mocked(window.confirm).mockClear()

    setup()
    arm()
    openSignedOut()
    await openGuest()
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(window.confirm).not.toHaveBeenCalled()
  })

  it('G7: ordinary sign-in is unchanged with no session, a saved session and unavailable storage', async () => {
    setup()
    arm()
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', SIGN_IN))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    cleanup()

    setup()
    arm()
    openSignedOut()
    await openGuest()
    await goHome()
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    cleanup()

    setup()
    arm()
    base.failWritesWhen(() => true)
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', { name: 'Grow my Music Tree' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not allowing Music Tree to save/)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(window.confirm).not.toHaveBeenCalled()
  })

  it('G8: a confirmed, successful Reload last saved discards the guard', async () => {
    await notSavedSession()
    base.failWritesWhen(null)
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(await screen.findByText(SAVED_TEXT)).toBeTruthy()
    await goHome()
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(0)
    expect(await screen.findByLabelText('Email')).toBeTruthy()
  })

  it('G9: a paused Not saved session stays guarded from its Home; cancel returns to the paused screen with no write', async () => {
    await notSavedSession()
    await storageEvent(guestKey())
    expect(await screen.findByRole('heading', PAUSED_HEADING)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', HOME))
    await screen.findByRole('heading', WELCOME_HEADING)
    base.setItem.mockClear(); base.removeItem.mockClear()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(discardPrompts()).toBe(1)
    clickContinue()
    expect(await screen.findByRole('heading', PAUSED_HEADING)).toBeTruthy()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
  })

  // Account entry (ACCOUNT-ENTRY-PLAN §5 S1-S4): Create an account uses the
  // same guard with its own accurate text, and opens the existing sign-up form.
  const createPrompts = () => vi.mocked(window.confirm).mock.calls.filter(([message]) => message === t.createAccountDiscardConfirm).length
  const expectSignUpCard = () => {
    expect(screen.getByText('Create your account')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Back to log in' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Forgot Password?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Back to start' })).toBeTruthy()
  }

  it('S1: Not saved -> Create an account -> Cancel changes nothing; the same session keeps drafts, D6, unsaved data and positions', async () => {
    await notSavedSession()
    fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: 'DRAFT-NOTE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    await goHome()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    const before = storageCalls()
    const guestBytes = base.keysWithPrefix(guestPrefix())
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(vi.mocked(window.confirm).mock.calls.at(-1)).toEqual([t.createAccountDiscardConfirm])
    expect(createPrompts()).toBe(1)
    expect(discardPrompts()).toBe(0)
    expect(storageCalls()).toBe(before)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBytes)
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.getByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain(NOT_SAVED_TEXT)

    clickContinue()
    await screen.findByRole('heading', APP_HEADING)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expect((screen.getByLabelText('Parent note') as HTMLTextAreaElement).value).toBe('DRAFT-NOTE')
    expect(screen.getByRole('heading', { name: 'Your guest tree stays here' })).toBeTruthy()
    expect(guestRepository().getChildProfile().displayName).toBe('UNSAVED-NAME')
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual(['UNSAVED-REWARD'])
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toEqual({ x: 0.3, y: 0.4 })
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    // Still guarded, by both routes.
    await goHome()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(createPrompts()).toBe(2)
    expect(discardPrompts()).toBe(1)
    expect(screen.queryByLabelText('Email')).toBeNull()
    expectNoBackend()
  })

  it('S2: Not saved -> Create an account -> OK opens sign-up; guest bytes unchanged, nothing copied to any account; no Auth call', async () => {
    const lastSaved = await notSavedSession()
    await goHome()
    const guestBytes = base.keysWithPrefix(guestPrefix())
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(createPrompts()).toBe(1)
    expect(discardPrompts()).toBe(0)
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectSignUpCard()
    expect(document.querySelector('.guest-session-host')).toBeNull()
    expect(document.body.innerHTML).not.toContain('UNSAVED-')
    expect(base.values.get(guestKey())).toBe(lastSaved)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBytes)
    expectGuestOnlyWrites()
    expectNoBackend()

    // S3 / mode reset: Back to start, then Sign in opens log-in mode with the unchanged text.
    fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
    fireEvent.click(await screen.findByRole('button', SIGN_IN))
    expect(window.confirm).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeTruthy()
  })

  it('S3: Sign in and D6 Continue to sign in keep their unchanged text and log-in mode while Not saved', async () => {
    await notSavedSession()
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(vi.mocked(window.confirm).mock.calls).toEqual([[t.signInDiscardConfirm]])
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Forgot Password?' })).toBeTruthy()
    expect(screen.queryByText('Create your account')).toBeNull()
    expect(createPrompts()).toBe(0)
    expectNoBackend()
  })

  it('S4: nothing unsaved -> Create an account opens sign-up directly (no session, saved session, unavailable storage, blocked load)', async () => {
    setup()
    arm()
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', { name: 'Create an account' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectSignUpCard()
    expectGuestOnlyWrites()
    expectNoBackend()
    cleanup()

    setup()
    arm()
    openSignedOut()
    await openGuest()
    await goHome()
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectSignUpCard()
    cleanup()

    setup()
    arm()
    base.failWritesWhen(() => true)
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', { name: 'Grow my Music Tree' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not allowing Music Tree to save/)
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectSignUpCard()
    cleanup()

    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    openSignedOut()
    const continueButton = await screen.findByRole('button', { name: 'Continue my tree' })
    readFailures.set(guestKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    fireEvent.click(continueButton)
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', HOME))
    fireEvent.click(await screen.findByRole('button', { name: 'Create an account' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expectSignUpCard()
    expect(window.confirm).not.toHaveBeenCalled()
    expect(guestWrites()).toEqual([])
  })
})

describe('N: neutral initialization only for a confirmed-absent guest tree (addendum A.2)', () => {
  it('N1/N8: an empty guest scope starts as Little Musician, saved; accounts and createFreshState are untouched', async () => {
    setup()
    arm()
    openSignedOut()
    await openGuest()
    expect(storedGuest().childProfile).toEqual({ id: 'child_001', displayName: 'Little Musician', avatarId: 'ice_princess' })
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expect(screen.getByText('Current profile: Little Musician')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Lucy')
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    expect(await screen.findByRole('heading', { name: 'Little Musician’s Music Tree' })).toBeTruthy()
    expect(createFreshState().childProfile.displayName).toBe('Lucy')
    expectGuestOnlyWrites()
    expectNoBackend()
    // A then signs in on this browser: only A's own profile.
    fireEvent.click(screen.getByRole('button', { name: 'Parent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use an account instead' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expect(document.body.textContent).not.toContain('Little Musician')
  })

  it('N2/N4: existing guest trees named Lucy or a custom name keep their profile, history, rewards and positions', async () => {
    for (const name of ['Lucy', sentinel('G', 'child')]) {
      setup()
      const seed = seededGuest()
      base.values.set(guestKey(), JSON.stringify({ ...seed, childProfile: { ...seed.childProfile, displayName: name } }))
      base.values.set(positionsKey(), positionsJson('G'))
      arm()
      openSignedOut()
      await openGuest('Continue my tree')
      await goHome()
      clickContinue()
      await screen.findByRole('heading', APP_HEADING)
      expect(guestRepository().getChildProfile().displayName).toBe(name)
      expect(storedGuest().childProfile).toEqual({ ...seed.childProfile, displayName: name })
      expect(storedGuest().practiceRecords).toEqual(seed.practiceRecords)
      expect(storedGuest().parentRewards).toEqual(seed.parentRewards)
      expect(base.values.get(positionsKey())).toBe(positionsJson('G'))
      expect(document.body.textContent).not.toContain('Little Musician')
      cleanup()
    }
  })

  it('N3: a thrown entry presence read shows Grow but never renames the existing Lucy tree', async () => {
    setup()
    const seed = seededGuest()
    base.values.set(guestKey(), JSON.stringify({ ...seed, childProfile: { ...seed.childProfile, displayName: 'Lucy' } }))
    readFailures.set(guestKey(), 1)
    arm()
    openSignedOut()
    await openGuest('Grow my Music Tree')
    expect(guestRepository().getChildProfile().displayName).toBe('Lucy')
    expect(storedGuest().childProfile.displayName).toBe('Lucy')
    expect(storedGuest().practiceRecords).toEqual(seed.practiceRecords)
    expect(document.body.textContent).not.toContain('Little Musician')
  })

  it('N5: an invalid stored value keeps the existing backup, Lucy defaults and warning; App mounts; no rename', async () => {
    setup()
    base.values.set(guestKey(), '{not json')
    arm()
    openSignedOut()
    await openGuest('Continue my tree')
    expect(storedGuest().childProfile.displayName).toBe('Lucy')
    expect([...base.values].some(([key, value]) => key.startsWith(`${guestKey()}:invalid:`) && value === '{not json')).toBe(true)
    expect(screen.getAllByText('Saved Music Tree data could not be loaded. Safe demo data was restored.').length).toBeGreaterThan(0)
  })

  it('N6: on confirmed absence with failing writes the neutral name stays in memory with Not saved; a later rename write can save it', async () => {
    setup()
    arm()
    base.failWritesWhen((key) => key.startsWith(guestPrefix()))
    openSignedOut()
    await openGuest()
    expect(guestRepository().getChildProfile().displayName).toBe('Little Musician')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    expect(screen.queryByText(SAVED_TEXT)).toBeNull()
    expect(base.values.has(guestKey())).toBe(false)
    cleanup()

    setup()
    arm()
    let snapshotWrites = 0
    base.failWritesWhen((key) => key === guestKey() && (snapshotWrites += 1) === 1)
    openSignedOut()
    await openGuest()
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
  })

  it('N7: after a failed first load read, Try again confirms absence and initializes as N1', async () => {
    setup()
    arm()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    readFailures.set(guestKey(), 'all')
    fireEvent.click(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(base.values.has(guestKey())).toBe(false)
    readFailures.delete(guestKey())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expect(createLocalRepository).toHaveBeenCalledTimes(2)
  })

  it('N10 (review 1): an empty scope whose first positions read fails is blocked; Try again after recovery starts as Little Musician', async () => {
    setup()
    arm()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    readFailures.set(positionsKey(), 'all')
    fireEvent.click(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expectBlockedOnly()
    // The blocked load had already stored the factory snapshot.
    expect(storedGuest().childProfile.displayName).toBe('Lucy')
    readFailures.delete(positionsKey())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(2)
    expect(guestRepository().getChildProfile()).toEqual({ id: 'child_001', displayName: 'Little Musician', avatarId: 'ice_princess' })
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expect(screen.getByText('Current profile: Little Musician')).toBeTruthy()
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expect(document.body.textContent).not.toContain('Lucy')
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('N10 counterpart: an existing tree deliberately named Lucy whose first positions read fails keeps Lucy, history and positions after Try again', async () => {
    setup()
    const seed = seededGuest()
    base.values.set(guestKey(), JSON.stringify({ ...seed, childProfile: { ...seed.childProfile, displayName: 'Lucy' } }))
    base.values.set(positionsKey(), positionsJson('G'))
    arm()
    openSignedOut()
    await screen.findByRole('button', { name: 'Continue my tree' })
    readFailures.set(positionsKey(), 'all')
    clickContinue()
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expectBlockedOnly()
    readFailures.delete(positionsKey())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(guestRepository().getChildProfile().displayName).toBe('Lucy')
    expect(storedGuest().childProfile).toEqual({ ...seed.childProfile, displayName: 'Lucy' })
    expect(storedGuest().practiceRecords).toEqual(seed.practiceRecords)
    expect(storedGuest().parentRewards).toEqual(seed.parentRewards)
    expect(base.values.get(positionsKey())).toBe(positionsJson('G'))
    expect(document.body.textContent).not.toContain('Little Musician')
  })
})

describe('B: failed-load barrier (addendum A.3)', () => {
  /** Seeded guest tree (sentinel name, practice, reward, positions, backups); Welcome reached with a readable entry check. */
  async function seededWelcome() {
    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    openSignedOut()
    expect(await screen.findByRole('button', { name: 'Continue my tree' })).toBeTruthy()
    return base.keysWithPrefix(guestPrefix())
  }

  it('B1: an unreadable snapshot shows only the blocked screen; events, timers and attempted editing write nothing', async () => {
    const before = await seededWelcome()
    readFailures.set(guestKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    clickContinue()
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', BLOCKED_HEADING))
    expectBlockedOnly([sentinel('G', 'child')])
    vi.useFakeTimers()
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new StorageEvent('storage', { key: guestKey() }))
      vi.advanceTimersByTime(48 * 60 * 60 * 1000)
    })
    vi.useRealTimers()
    expectBlockedOnly([sentinel('G', 'child')])
    // Keyboard reaches only Try again and Back to Home; nothing editable exists.
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryAllByRole('spinbutton')).toEqual([])
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(before)
  })

  it('B2: an unreadable positions read is blocked; positions and backups are unchanged and the snapshot keeps its content', async () => {
    const before = await seededWelcome()
    readFailures.set(positionsKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    clickContinue()
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expectBlockedOnly([sentinel('G', 'child')])
    for (const [key] of guestWrites()) expect(key).toBe(guestKey())
    expect(storedGuest()).toEqual(seededGuest())
    for (const [key, value] of before) if (key !== guestKey()) expect(base.values.get(key)).toBe(value)
  })

  it('B3/B4: Try again while still failing stays blocked with no automatic retry; after recovery it loads the original tree without rename', async () => {
    const before = await seededWelcome()
    readFailures.set(guestKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    clickContinue()
    await screen.findByRole('heading', BLOCKED_HEADING)
    const retry = screen.getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry)
    expectBlockedOnly([sentinel('G', 'child')])
    expect(document.activeElement).toBe(retry)
    expect(createLocalRepository).toHaveBeenCalledTimes(2)
    const reads = base.getItem.mock.calls.length
    vi.useFakeTimers()
    act(() => { vi.advanceTimersByTime(48 * 60 * 60 * 1000) })
    vi.useRealTimers()
    expect(base.getItem.mock.calls.length).toBe(reads)
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(before)

    readFailures.delete(guestKey())
    fireEvent.click(retry)
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(3)
    const seed = seededGuest()
    expect(guestRepository().getChildProfile()).toEqual(seed.childProfile)
    expect(storedGuest().childProfile).toEqual(seed.childProfile)
    expect(storedGuest().practiceRecords).toEqual(seed.practiceRecords)
    expect(guestRepository().getParentRewards().map((reward) => reward.title)).toEqual([sentinel('G', 'reward')])
    expect(guestRepository().getCreaturePositions()['bellwing-bird']).toEqual({ x: 0.63, y: 0.5 })
    expect(document.body.innerHTML).toContain(sentinel('G', 'child'))
    for (const [key, value] of before) if (key !== guestKey()) expect(base.values.get(key)).toBe(value)
    expectGuestOnlyWrites()
  })

  it('B5: Home and Continue while blocked never retry implicitly; sign-in needs no confirmation', async () => {
    const before = await seededWelcome()
    readFailures.set(guestKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    clickContinue()
    await screen.findByRole('heading', BLOCKED_HEADING)
    fireEvent.click(screen.getByRole('button', HOME))
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    const reads = base.getItem.mock.calls.length
    clickContinue()
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', BLOCKED_HEADING))
    expect(base.getItem.mock.calls.length).toBe(reads)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', HOME))
    await screen.findByRole('heading', WELCOME_HEADING)
    fireEvent.click(screen.getByRole('button', SIGN_IN))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(window.confirm).not.toHaveBeenCalled()
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(before)
  })

  /** A normal seeded session with an unsaved rename (snapshot writes failing). */
  async function unsavedSeededSession() {
    await seededWelcome()
    await openGuest('Continue my tree')
    base.failWritesWhen((key) => key === guestKey())
    renameChild('UNSAVED-NAME')
    expect(await screen.findByText(NOT_SAVED_TEXT)).toBeTruthy()
    const stored = base.keysWithPrefix(guestPrefix())
    base.setItem.mockClear(); base.removeItem.mockClear(); base.getItem.mockClear()
    readCounts = new Map()
    return stored
  }

  it('B6: when the confirmed reload\'s own read fails after the pre-check, the session is blocked and writes nothing; Try again loads the stored tree', async () => {
    const stored = await unsavedSeededSession()
    // Pre-check read (1) and the activation check (2) succeed; load()'s read (3) throws.
    base.getItem.mockImplementation((key: string) => {
      const count = (readCounts.get(key) ?? 0) + 1
      readCounts.set(key, count)
      if (key === guestKey() && count >= 3 && readFailures.get(guestKey()) !== 0) throw new DOMException('Storage read blocked', 'SecurityError')
      return base.values.get(key) ?? null
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(readCounts.get(guestKey())).toBeGreaterThanOrEqual(3)
    expectBlockedOnly(['UNSAVED-NAME', sentinel('G', 'child')])
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(stored)

    readFailures.set(guestKey(), 0)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(document.body.innerHTML).toContain(sentinel('G', 'child'))
    expect(document.body.innerHTML).not.toContain('UNSAVED-NAME')
    expect(base.keysWithPrefix(guestPrefix())).toEqual(stored)
  })

  it('B7: a failed reload pre-check keeps the session, its unsaved edit, Not saved and Export; the paused Reload latest behaves the same', async () => {
    const stored = await unsavedSeededSession()
    readFailures.set(guestKey(), 1)
    fireEvent.click(screen.getByRole('button', { name: 'Reload last saved' }))
    expect(await screen.findByText(t.reloadFailed)).toBeTruthy()
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()
    expect(document.body.innerHTML).toContain('UNSAVED-NAME')
    expect(screen.getByText(NOT_SAVED_TEXT)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export current progress' }))
    expect((await downloads())[0]).toContain('UNSAVED-NAME')
    expect(guestWrites()).toEqual([])

    await storageEvent(guestKey())
    expect(await screen.findByRole('heading', PAUSED_HEADING)).toBeTruthy()
    readFailures.set(guestKey(), 1)
    fireEvent.click(screen.getByRole('button', { name: 'Reload latest' }))
    expect(await screen.findByText(t.reloadFailed)).toBeTruthy()
    expect(screen.getByRole('heading', PAUSED_HEADING)).toBeTruthy()
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(stored)
  })

  it('B8: a construction throw (invalid leaf-punishment ledger) is blocked with no App and no guest write', async () => {
    setup()
    const seed = seededGuest()
    base.values.set(guestKey(), JSON.stringify({ ...seed, leafPunishment: { ...seed.leafPunishment!, childId: 'someone-else' } }))
    arm()
    const before = base.snapshot()
    openSignedOut()
    fireEvent.click(await screen.findByRole('button', { name: 'Continue my tree' }))
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expectBlockedOnly()
    expect(guestWrites()).toEqual([])
    for (const [key, value] of before) if (key !== PROBE_KEY) expect(base.values.get(key)).toBe(value)
  })
})

describe('StrictMode: the tree as mounted by main.tsx', () => {
  const openStrict = () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    return render(<StrictMode><AuthenticatedApp /></StrictMode>)
  }

  it('a new guest tree is constructed and initialized once, and Home/Continue reuse it', async () => {
    setup()
    arm()
    openStrict()
    await openGuest()
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/changed in another tab|could not be loaded/)
    await goHome()
    clickContinue()
    await screen.findByRole('heading', APP_HEADING)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expectGuestOnlyWrites()
    expectNoBackend()
  })

  it('a blocked load writes nothing; each explicit Try again constructs exactly once', async () => {
    setup()
    seedContext(base, 'G', { kind: 'guest' })
    arm()
    openStrict()
    await screen.findByRole('button', { name: 'Continue my tree' })
    const before = base.keysWithPrefix(guestPrefix())
    readFailures.set(guestKey(), 'all')
    base.setItem.mockClear(); base.removeItem.mockClear()
    clickContinue()
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expectBlockedOnly([sentinel('G', 'child')])
    expect(createLocalRepository).toHaveBeenCalledTimes(2)
    expect(guestWrites()).toEqual([])
    expect(base.keysWithPrefix(guestPrefix())).toEqual(before)
    readFailures.delete(guestKey())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(3)
    expect(guestRepository().getChildProfile().displayName).toBe(sentinel('G', 'child'))
  })

  it('N10 (review 1): a new tree blocked by its first positions read is constructed once per attempt and recovers as Little Musician', async () => {
    setup()
    arm()
    openStrict()
    await screen.findByRole('heading', WELCOME_HEADING)
    readFailures.set(positionsKey(), 'all')
    fireEvent.click(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    expect(await screen.findByRole('heading', BLOCKED_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expectBlockedOnly()
    expect(createLocalRepository).toHaveBeenCalledTimes(2)
    readFailures.delete(positionsKey())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
    expect(createLocalRepository).toHaveBeenCalledTimes(3)
    expect(guestRepository().getChildProfile().displayName).toBe('Little Musician')
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy()
    await goHome()
    clickContinue()
    await screen.findByRole('heading', APP_HEADING)
    expect(createLocalRepository).toHaveBeenCalledTimes(3)
    expect(storedGuest().childProfile.displayName).toBe('Little Musician')
    expectGuestOnlyWrites()
    expectNoBackend()
  })
})
