// @vitest-environment jsdom
// M1.3-R1 entries, preservation and isolation through the real entry chain
// (plan §13: T1-T4, T12-T14, T15d, T17 and root StrictMode):
// AuthenticatedApp -> AuthGate -> GuestEntry / CloudApp -> App -> overlay.
// Only Supabase Auth, the cloud table adapter and browser storage are
// synthetic in-memory doubles. No network, account or real data is used.
// The isolation assertions of the retired M1.3 tutorial tests (V30, V33, V24,
// V17) carry over here. jsdom has no showModal, inert or CSS paint.
import { StrictMode } from 'react'
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { CloudConflictError, createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { createLocalRepository, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import { createCloudSync } from '../data/cloudSync'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { localCalendarDate } from '../domain/localCalendarDate'
import { MESSAGES } from '../i18n/messages'
import { PROBE_KEY } from '../storage/scopedStorage'
import {
  ACCOUNT_A, ACCOUNT_B, createMemoryCloud, createRecordingStorage, guestPrefix,
  populatedSnapshot, seedContext, seedLegacy, sentinel, type RecordingStorage,
} from '../test/fixtures/populatedContexts'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, flags: { safeHold: false, guestMode: true, tutorial: true } }))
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
configure({ asyncUtilTimeout: 8000 })
vi.setConfig({ testTimeout: 60_000 })

const t = MESSAGES.en
const STORY = { name: t.growthStoryOpen }
const WELCOME_HEADING = { name: 'Let their love of music grow.' }
const APP_HEADING = { name: 'Magical winter practice' }
const DISCOVER_TITLE = 'The Secret of the Music Tree'
const STORAGE_ALERT = /not allowing Music Tree to save, so guest progress cannot be kept here/
const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }
const fetchSpy = vi.fn()

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let browserStorageSpies: MockInstance[]

/** A browser with populated A and B account scopes, legacy bundle L and (optionally) guest G. */
function setup({ guest = true } = {}) {
  base = createRecordingStorage()
  seedLegacy(base)
  seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
  seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
  if (guest) seedContext(base, 'G', { kind: 'guest' })
  memoryCloud = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') })
  env.base = base
  env.cloud = memoryCloud.cloud
}
/** From here on the spies see only what happens next. */
function arm() {
  base.setItem.mockClear(); base.removeItem.mockClear(); base.getItem.mockClear(); base.clear.mockClear()
  vi.mocked(createLocalRepository).mockClear()
  vi.mocked(createCloudSync).mockClear()
  vi.mocked(createCloudMusicTreeRepository).mockClear()
  for (const call of Object.values(memoryCloud.cloud)) call.mockClear()
  for (const spy of browserStorageSpies) spy.mockClear()
  fetchSpy.mockClear()
}
const openSignedOut = (session: Session | null = null, strict = false) => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  return render(strict ? <StrictMode><AuthenticatedApp /></StrictMode> : <AuthenticatedApp />)
}
async function openGuest() {
  fireEvent.click(await screen.findByRole('button', { name: /^(Grow my Music Tree|Continue my tree)$/ }))
  return screen.findByRole('heading', APP_HEADING)
}
/** A signed-in account whose App has hydrated and finished its first sync. */
async function openAccount(id = ACCOUNT_A, label: 'A' | 'B' = 'A') {
  const view = openSignedOut(sessionFor(id))
  await waitFor(() => expect(document.body.innerHTML).toContain(sentinel(label, 'child')))
  await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
  return view
}
const storyDialog = () => document.querySelector<HTMLDialogElement>('dialog.growth-story-overlay')
async function openStory(opener: HTMLElement = screen.getByRole('button', STORY)) {
  opener.focus()
  fireEvent.click(opener)
  await waitFor(() => expect(storyDialog()).not.toBeNull())
  return storyDialog()!
}
const storyStatus = () => within(storyDialog()!).getByRole('status').textContent
const storyButton = (name: string) => within(storyDialog()!).getByRole('button', { name })
async function storyNext(expected: string) {
  fireEvent.click(storyButton(t.growthStoryNext))
  await waitFor(() => expect(storyStatus()).toBe(expected))
}
/** Close, Escape or the end action: the story and every trace of it go away. */
function expectStoryGone() {
  expect(storyDialog()).toBeNull()
  expect(document.querySelector('.growth-story-portal')).toBeNull()
  expect(document.querySelector('[inert]:not(.guest-session-host)')).toBeNull()
  expect(document.body.style.overflow).toBe('')
}
/** Story repositories: private memory stores with a pretend clock, never browser or scoped storage. */
function storyRepositories(): LocalRepository[] {
  const { calls, results } = vi.mocked(createLocalRepository).mock
  return calls.flatMap(([storage, , , clock], index) => {
    if (!clock) return []
    expect(storage).not.toBe(base)
    expect(storage && 'ownsPhysicalKey' in storage).toBe(false)
    return [results[index].value as LocalRepository]
  })
}
/** No browser storage access, network, cloud or Auth activity since arm(). */
function expectNoPersistentOrNetworkActivity() {
  expect(base.setItem).not.toHaveBeenCalled()
  expect(base.removeItem).not.toHaveBeenCalled()
  expect(base.getItem).not.toHaveBeenCalled()
  expect(base.clear).not.toHaveBeenCalled()
  for (const spy of browserStorageSpies) expect(spy).not.toHaveBeenCalled()
  expect(fetchSpy).not.toHaveBeenCalled()
  expect(createCloudMusicTreeRepository).not.toHaveBeenCalled()
  expect(createCloudSync).not.toHaveBeenCalled()
  for (const call of Object.values(memoryCloud.cloud)) expect(call).not.toHaveBeenCalled()
  for (const call of [auth.signInWithPassword, auth.signUp, auth.signOut, auth.updateUser, auth.resetPasswordForEmail]) expect(call).not.toHaveBeenCalled()
}
const svgIds = (root: ParentNode) => Array.from(root.querySelectorAll('svg [id]'), (element) => element.id)
/** Every story SVG ID is unique in the document and every story url(#) resolves inside its own <svg>. */
function expectStoryIdsIsolated() {
  const all = svgIds(document)
  expect(new Set(all).size).toBe(all.length)
  const story = storyDialog()!
  const storyIds = svgIds(story)
  expect(storyIds.length).toBeGreaterThan(0)
  for (const id of storyIds) expect(id, id).toMatch(/^growth-story-\d+-[ab]-/)
  for (const svg of Array.from(story.querySelectorAll('svg.music-tree'))) {
    const own = new Set(svgIds(svg))
    const style = svg.getAttribute('style') ?? ''
    for (const [, reference] of [...svg.outerHTML.matchAll(/url\(#([^)]+)\)/g), ...style.matchAll(/url\(#([^)]+)\)/g)]) {
      expect(own.has(reference), reference).toBe(true)
    }
  }
}

beforeEach(() => {
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  vi.clearAllMocks()
  listeners = []
  Object.assign(env.flags, { safeHold: false, guestMode: true, tutorial: true })
  window.history.replaceState(null, '', '/')
  auth.onAuthStateChange.mockImplementation((notify) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((item) => item !== notify) } } } }
  })
  auth.signOut.mockImplementation(async () => { for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
  vi.stubGlobal('fetch', fetchSpy)
  browserStorageSpies = (['getItem', 'setItem', 'removeItem', 'clear'] as const).map((method) => vi.spyOn(Storage.prototype, method))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

describe('T1 guest Parent, Child and Teacher entries', () => {
  it.each(['Parent', 'Child', 'Teacher'] as const)('%s: the topbar control opens the story; Close returns to the same role with focus on the control', async (role) => {
    setup()
    openSignedOut()
    await openGuest()
    fireEvent.click(screen.getByRole('button', { name: role }))
    const opener = screen.getByRole('button', STORY)
    expect(opener.closest('header.topbar')).not.toBeNull()
    expect(opener.getAttribute('lang')).toBe('en')
    const dialog = await openStory(opener)
    expect(within(dialog).getByRole('heading', STORY)).toBeTruthy()
    expect(document.querySelector('.app-shell')!.closest('[inert]')).not.toBeNull()
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    expect(screen.getByRole('button', { name: role }).className).toBe('pill active')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
  })
})

describe('T2 registered entries follow the tutorial flag, not guestMode', () => {
  it.each(['Parent', 'Child', 'Teacher'] as const)('%s view of account A (guestMode off): open, Escape, focus returns', async (role) => {
    env.flags.guestMode = false
    setup()
    await openAccount()
    fireEvent.click(screen.getByRole('button', { name: role }))
    const dialog = await openStory()
    expect(within(dialog).getByRole('status').textContent).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    // The account's own data is never shown inside the story.
    expect(dialog.textContent).not.toMatch(/SENTINEL-/)
    fireEvent.keyDown(document, { key: 'Escape' })
    expectStoryGone()
    expect(screen.getByRole('button', { name: role }).className).toBe('pill active')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
  })

  it('the account control uses the entry locale chosen on Welcome', async () => {
    setup()
    openSignedOut()
    fireEvent.change(await screen.findByLabelText('Language'), { target: { value: 'de' } })
    fireEvent.click(screen.getByRole('button', { name: MESSAGES.de.welcomeSignIn }))
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    const opener = await screen.findByRole('button', { name: MESSAGES.de.growthStoryOpen })
    expect(opener.getAttribute('lang')).toBe('de')
    const dialog = await openStory(opener)
    expect(dialog.querySelector('.growth-story')!.getAttribute('lang')).toBe('de')
  })
})

describe('T3 Welcome entry, including unavailable storage', () => {
  it('opens over the mounted Welcome with zero storage access; Close returns focus to the control; the probe does not rerun', async () => {
    setup()
    openSignedOut()
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    const probes = base.setItem.mock.calls.filter(([key]) => key === PROBE_KEY).length
    const before = base.snapshot()
    arm()
    await openStory()
    expect(screen.getByRole('heading', WELCOME_HEADING).closest('[inert]')).not.toBeNull()
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
    expect(screen.getByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(storyRepositories().length).toBeGreaterThan(0)
    expectNoPersistentOrNetworkActivity()
    expect(base.setItem.mock.calls.filter(([key]) => key === PROBE_KEY)).toHaveLength(0)
    expect(probes).toBe(1)
    expect(base.snapshot()).toEqual(before)
  })

  const variants = { quota: () => base.failWritesWhen(() => true), absent: () => { env.base = null } }
  it.each(Object.keys(variants) as (keyof typeof variants)[])('%s storage: the story stays available memory-only; the alert survives the round trip', async (variant) => {
    setup()
    variants[variant]()
    openSignedOut()
    expect((await screen.findByRole('alert')).textContent).toMatch(STORAGE_ALERT)
    const before = base.snapshot()
    arm()
    const dialog = await openStory()
    expect(within(dialog).getByRole('button', { name: t.growthStoryNext })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expectStoryGone()
    expect(screen.getByRole('alert').textContent).toMatch(STORAGE_ALERT)
    expect((screen.getByRole('button', { name: 'Grow my Music Tree' }) as HTMLButtonElement).disabled).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expectNoPersistentOrNetworkActivity()
    expect(base.snapshot()).toEqual(before)
  })
})

describe('T4 drafts, role, scroll and the App instance survive open, play, replay and close', () => {
  it('guest Parent drafts and the Child role/scroll are preserved; App is not remounted and no live repository is created', async () => {
    setup()
    openSignedOut()
    await openGuest()
    fireEvent.change(screen.getByLabelText('Practice minutes'), { target: { value: '37' } })
    fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: 'DRAFT-NOTE' } })
    fireEvent.change(screen.getByLabelText('Practice date'), { target: { value: '2026-11-20' } })
    fireEvent.change(screen.getByLabelText('Piece or exercise name'), { target: { value: 'DRAFT-HOMEWORK' } })
    fireEvent.change(screen.getByLabelText('Reward content'), { target: { value: 'DRAFT-REWARD' } })
    const shell = document.querySelector('.app-shell')
    const tree = document.querySelector('svg.music-tree')
    arm()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryPlay))
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    expect(document.querySelector('.app-shell')).toBe(shell)
    expect(document.querySelector('svg.music-tree')).toBe(tree)
    expect((screen.getByLabelText('Practice minutes') as HTMLInputElement).value).toBe('37')
    expect((screen.getByLabelText('Parent note') as HTMLTextAreaElement).value).toBe('DRAFT-NOTE')
    expect((screen.getByLabelText('Practice date') as HTMLInputElement).value).toBe('2026-11-20')
    expect((screen.getByLabelText('Piece or exercise name') as HTMLInputElement).value).toBe('DRAFT-HOMEWORK')
    expect((screen.getByLabelText('Reward content') as HTMLInputElement).value).toBe('DRAFT-REWARD')
    // Only the story's own memory repositories were constructed meanwhile.
    expect(storyRepositories()).toHaveLength(vi.mocked(createLocalRepository).mock.calls.length)
    expectNoPersistentOrNetworkActivity()

    // Child view with a scroll position, then Replay inside the story.
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    window.scrollY = 640
    await openStory()
    fireEvent.click(storyButton(t.growthStoryNext))
    await waitFor(() => expect(storyStatus()).toBe(`Scene 2 of 7. ${t.growthStory2a}`))
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    expect(window.scrollY).toBe(640)
    expect(screen.getByRole('button', { name: 'Child' }).className).toBe('pill active')
    expect(document.querySelector('.app-shell')).toBe(shell)
    window.scrollY = 0
  })
})

describe('T12 byte preservation and the differential control', () => {
  it('with G, A, B and legacy L populated, a full story session (play, replay, close, reopen) leaves every key byte-identical with zero story-originated activity', async () => {
    setup()
    const RealDate = Date
    const cookies = document.cookie
    openSignedOut()
    await openGuest()
    const before = base.snapshot()
    arm()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryPlay))
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    await storyNext(`Scene 2 of 7. ${t.growthStory2b}`)
    // Jump to the end screen and replay (Next until the last beat).
    for (let index = 2; index < 15; index += 1) {
      fireEvent.click(storyButton(t.growthStoryNext))
      await waitFor(() => expect(storyStatus()).not.toMatch(/Preparing/))
    }
    expect(storyStatus()).toBe('Scene 7 of 7. Stage 5: Grand Memory Tree!')
    expect(storyButton(t.growthStoryReturnApp)).toBeTruthy()
    fireEvent.click(storyButton(t.growthStoryReplay))
    expect(storyStatus()).toBe(`Scene 1 of 7. ${t.growthStory1}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryClose))
    expect(storyRepositories().length).toBeGreaterThanOrEqual(3)
    expectNoPersistentOrNetworkActivity()
    expect(base.snapshot()).toEqual(before)
    expect([...base.values.keys()].some((key) => /tutorial|story/i.test(key))).toBe(false)
    expect(document.cookie).toBe(cookies)
    expect(Date).toBe(RealDate)
    expect(vi.isFakeTimers()).toBe(false)
  })

  it('background lifecycle activity is identical with and without the story open (registered A)', async () => {
    const run = async (withStory: boolean) => {
      setup()
      const view = await openAccount()
      arm()
      if (withStory) await openStory()
      // The live leaf lifecycle reconciles on focus; sync then runs as usual.
      await act(async () => { window.dispatchEvent(new Event('focus')) })
      await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
      if (withStory) { fireEvent.click(storyButton(t.growthStoryClose)); expectStoryGone() }
      const activity = {
        writes: base.setItem.mock.calls.map(([key]) => key),
        removals: base.removeItem.mock.calls.map(([key]) => key),
        reads: base.getItem.mock.calls.map(([key]) => key),
        cloud: Object.fromEntries(Object.entries(memoryCloud.cloud).map(([name, call]) => [name, call.mock.calls.length])),
        fetches: fetchSpy.mock.calls.length,
        syncs: vi.mocked(createCloudSync).mock.calls.length,
        liveRepositories: vi.mocked(createLocalRepository).mock.calls.filter(([, , , clock]) => !clock).length,
      }
      view.unmount()
      return activity
    }
    const control = await run(false)
    const withStory = await run(true)
    expect(withStory).toEqual(control)
  })
})

describe('T13 the system clock is never replaced', () => {
  it('after the story, the live practice date default is real today and Date is the real constructor', async () => {
    setup()
    const RealDate = Date
    openSignedOut()
    await openGuest()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryNext))
    await waitFor(() => expect(storyStatus()).toBe(`Scene 2 of 7. ${t.growthStory2a}`))
    fireEvent.click(storyButton(t.growthStoryClose))
    expect((screen.getByLabelText('Practice date') as HTMLInputElement).value).toBe(localCalendarDate())
    expect(Date).toBe(RealDate)
    expect(Math.abs(Date.now() - new RealDate().getTime())).toBeLessThan(5_000)
  })
})

describe('T14 precedence and teardown during playback', () => {
  /** The story's pretend repositories never change again after teardown (prefetch cancelled). */
  async function expectStoryWorkStopped() {
    const repositories = storyRepositories()
    const persisted = vi.fn()
    for (const repository of repositories) repository.subscribeToPersistence(persisted)
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 200)) })
    expect(persisted).not.toHaveBeenCalled()
  }

  it('a recovery event replaces the account App and the story with the recovery UI; no stale focus, data unchanged', async () => {
    setup()
    await openAccount()
    const before = base.snapshot()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryPlay))
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expectStoryGone()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(document.activeElement === document.body || document.activeElement?.isConnected).toBe(true)
    expect(screen.queryByRole('button', STORY)).toBeNull()
    await expectStoryWorkStopped()
    expect(base.snapshot()).toEqual(before)
  })

  it('a recovery callback on Welcome shows recovery first: no Welcome, story entry or data mount', async () => {
    setup()
    arm()
    window.history.replaceState(null, '', '/?auth=recovery')
    openSignedOut(sessionFor(ACCOUNT_A))
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('heading', WELCOME_HEADING)).toBeNull()
    expect(screen.queryByRole('button', STORY)).toBeNull()
    expect(createLocalRepository).not.toHaveBeenCalled()
  })

  it('an account switch A -> B during the story leaves B with no story, no A data and no focus restored into A', async () => {
    setup()
    await openAccount()
    const opener = screen.getByRole('button', STORY)
    await openStory(opener)
    fireEvent.click(storyButton(t.growthStoryNext))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('B', 'child')))
    expectStoryGone()
    expect(document.body.innerHTML).not.toContain(sentinel('A', 'child'))
    expect(opener.isConnected).toBe(false)
    expect(document.activeElement).not.toBe(screen.getByRole('button', STORY))
    await expectStoryWorkStopped()
  })

  it('logout during the story returns to Welcome with no story', async () => {
    setup()
    await openAccount()
    await openStory()
    await emit('SIGNED_OUT', null)
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expectStoryGone()
  })

  it('a CloudGate conflict while the story is open unmounts App and the story', async () => {
    setup()
    await openAccount()
    const live = vi.mocked(createLocalRepository).mock.results.map((result) => result.value as LocalRepository).at(-1)!
    memoryCloud.cloud.updateCloudState.mockRejectedValueOnce(new CloudConflictError())
    await openStory()
    await act(async () => {
      live.savePracticeRecord({ date: localCalendarDate(), minutes: 21, quality: 'focused', achievements: [], customAchievement: '', improvement: 'small', parentNote: 'CONFLICT-TRIGGER' })
    })
    expect(await screen.findByRole('button', { name: 'Reload latest version' })).toBeTruthy()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expectStoryGone()
  })

  it('a guest cross-tab change during the story pauses the guest session and removes the story', async () => {
    setup()
    openSignedOut()
    await openGuest()
    await openStory()
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: guestPrefix() + STORAGE_KEY })) })
    expect(await screen.findByRole('heading', { name: 'Music Tree changed in another tab' })).toBeTruthy()
    expectStoryGone()
  })

  it('safe hold, flags off and an ownership block show no entry anywhere', async () => {
    // Safe hold: no Welcome and a blocked account.
    setup()
    env.flags.safeHold = true
    let view = openSignedOut()
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.queryByRole('button', STORY)).toBeNull()
    view.unmount()
    view = openSignedOut(sessionFor(ACCOUNT_A))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeNull())
    expect(screen.queryByRole('button', STORY)).toBeNull()
    view.unmount()
    // Tutorial flag off: Welcome, guest topbar and account topbar have no entry.
    env.flags.safeHold = false
    env.flags.tutorial = false
    view = openSignedOut()
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expect(screen.queryByRole('button', STORY)).toBeNull()
    await openGuest()
    expect(screen.queryByRole('button', STORY)).toBeNull()
    view.unmount()
    view = await openAccount()
    expect(screen.queryByRole('button', STORY)).toBeNull()
    view.unmount()
    // Ownership block: A's scope carries B's marker.
    env.flags.tutorial = true
    setup()
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A }, ACCOUNT_B)
    openSignedOut(sessionFor(ACCOUNT_A))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeNull())
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(screen.queryByRole('button', STORY)).toBeNull()
  })
})

describe('T15d coexisting trees: no story ID collides or resolves outside its own <svg>', () => {
  it('(i) over the live guest Parent and Child trees', async () => {
    setup()
    openSignedOut()
    await openGuest()
    await openStory()
    expect(document.querySelectorAll('#trunkCrystal')).toHaveLength(1)
    expectStoryIdsIsolated()
    fireEvent.click(storyButton(t.growthStoryClose))
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    await openStory()
    expectStoryIdsIsolated()
  })

  it('(ii) over Welcome\'s scene tree with a preserved hidden guest tree; close and reopen leaves no story ID behind', async () => {
    setup()
    openSignedOut()
    await openGuest()
    const home = screen.getByRole('button', { name: 'Back to Home' })
    home.focus()
    fireEvent.click(home)
    await screen.findByRole('heading', WELCOME_HEADING)
    await waitFor(() => expect(document.querySelector('svg [id^="welcome-scene-"]')).not.toBeNull())
    await openStory()
    expectStoryIdsIsolated()
    expect(document.querySelectorAll('#trunkCrystal')).toHaveLength(1)
    const firstIds = svgIds(storyDialog()!)
    fireEvent.click(storyButton(t.growthStoryClose))
    expect(document.querySelector('svg [id^="growth-story-"]')).toBeNull()
    await openStory()
    expectStoryIdsIsolated()
    expect(svgIds(storyDialog()!).some((id) => firstIds.includes(id))).toBe(false)
  })

  it('(iii) over the registered Parent tree', async () => {
    setup()
    await openAccount()
    await openStory()
    expectStoryIdsIsolated()
  })
})

describe('T17 the growth story and "Discover the magic" / Child "Story" stay distinct', () => {
  it('on Welcome: each opens only its own dialog and returns focus to its own control; approved strings unchanged', async () => {
    setup()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    for (const text of ['Let their love of music grow.', 'Make everyday practice a little more magical.', 'Discover the magic', 'Free to start · No account needed.', 'Already have a tree? Sign in.']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
    const discover = screen.getByRole('button', { name: 'Discover the magic' })
    discover.focus()
    fireEvent.click(discover)
    expect(await screen.findByRole('heading', { name: DISCOVER_TITLE })).toBeTruthy()
    expect(storyDialog()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close story' }))
    await waitFor(() => expect(document.activeElement).toBe(discover))
    await openStory()
    expect(screen.queryByRole('heading', { name: DISCOVER_TITLE })).toBeNull()
    // The Welcome controls, Discover included, are inert under the growth story.
    expect(discover.closest('[inert]')).not.toBeNull()
    fireEvent.click(storyButton(t.growthStoryClose))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
  })

  it('in the Child view: "Story" opens MusicTreeStory, the topbar control opens the growth story', async () => {
    setup()
    openSignedOut()
    await openGuest()
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    fireEvent.click(screen.getByRole('button', { name: /Story$/ }))
    expect(await screen.findByRole('heading', { name: DISCOVER_TITLE })).toBeTruthy()
    expect(storyDialog()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close story' }))
    await openStory()
    expect(screen.queryByRole('heading', { name: DISCOVER_TITLE })).toBeNull()
  })
})

describe('root StrictMode (as mounted by main.tsx)', () => {
  it('opens, replays and closes cleanly in guest and Welcome contexts', async () => {
    setup()
    openSignedOut(null, true)
    await screen.findByRole('heading', WELCOME_HEADING)
    await openStory()
    expect(document.querySelectorAll('.growth-story-portal')).toHaveLength(1)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await openGuest()
    await openStory()
    expect(document.querySelectorAll('.growth-story-portal')).toHaveLength(1)
    expect(document.querySelectorAll('dialog.growth-story-overlay')).toHaveLength(1)
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
  })
})
