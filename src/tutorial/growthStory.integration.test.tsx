// @vitest-environment jsdom
// M1.3-R1 entry, preservation and isolation through the real entry chain
// (plan §13: T1-T4, T12-T14, T15d, T17 and root StrictMode), since 2026-12-07
// with the Welcome entry only: AuthenticatedApp -> AuthGate -> GuestEntry ->
// overlay; the guest and account apps have no entry.
// Only Supabase Auth, the cloud table adapter and browser storage are
// synthetic in-memory doubles. No network, account or real data is used.
// The isolation assertions of the retired M1.3 tutorial tests (V30, V33, V24,
// V17) carry over here. jsdom has no showModal, inert or CSS paint.
import { StrictMode } from 'react'
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { createLocalRepository, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import { createCloudSync } from '../data/cloudSync'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { localCalendarDate } from '../domain/localCalendarDate'
import { familyText } from '../familyText'
import { LANG_ATTRIBUTE, MESSAGES, type Locale } from '../i18n/messages'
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
const WELCOME_HEADING = { name: 'A Music Tree, waiting just for you' }
const APP_HEADING = { name: /^Magical (spring|summer|autumn|winter) practice$/ }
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
const HOME = { name: 'Back to Home' }
async function goHome() {
  fireEvent.click(screen.getByRole('button', HOME))
  return screen.findByRole('heading', WELCOME_HEADING)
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

describe('T1/T2 no demo in the app views (PO decision, 2026-12-07)', () => {
  const ROLES = ['Parent', 'Child', 'Teacher'] as const
  function expectNoEntry(locale: Locale) {
    for (const role of ROLES) {
      fireEvent.click(screen.getByRole('button', { name: role }))
      expect(screen.queryByRole('button', { name: MESSAGES[locale].growthStoryOpen })).toBeNull()
      expect(document.body.textContent).not.toContain(MESSAGES[locale].growthStoryOpen)
    }
  }

  async function expectNoFamilyEntry(locale: Locale) {
    const check = () => {
      expect(screen.queryByRole('button', { name: MESSAGES[locale].growthStoryOpen })).toBeNull()
      expect(document.body.textContent).not.toContain(MESSAGES[locale].growthStoryOpen)
    }
    const family = familyText[locale]
    check()
    fireEvent.click(screen.getByRole('button', { name: family.tree }))
    check()
    fireEvent.keyDown(screen.getByRole('button', { name: family.hold }), { key: 'Enter' })
    await screen.findByRole('button', { name: family.tree }, { timeout: 3500 })
    check()
    fireEvent.click(screen.getByText(family.more))
    fireEvent.click(screen.getByRole('button', { name: family.teacher }))
    check()
    fireEvent.click(screen.getByRole('button', { name: '← ' + family.back }))
    check()
  }

  it.each(['en', 'de', 'zh'] as const)('%s: offered on Welcome, gone in the Parent, Child and Teacher views of a guest, back on Home', async (locale) => {
    setup()
    openSignedOut()
    fireEvent.change(await screen.findByLabelText('Language'), { target: { value: locale } })
    const name = MESSAGES[locale].growthStoryOpen
    expect(screen.getByRole('button', { name })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: MESSAGES[locale].continueTree }))
    await screen.findByRole('heading', APP_HEADING)
    expectNoEntry(locale)
    fireEvent.click(screen.getByRole('button', { name: MESSAGES[locale].backToHome }))
    const dialog = await openStory(await screen.findByRole('button', { name }))
    expect(dialog.querySelector('.growth-story')!.getAttribute('lang')).toBe(LANG_ATTRIBUTE[locale])
  })

  it.each([true, false])('not in any view of a signed-in family (guestMode %s)', async (guestMode) => {
    env.flags.guestMode = guestMode
    setup()
    await openAccount()
    await expectNoFamilyEntry('en')
  })

  it('not after signing in from a German Welcome', async () => {
    setup()
    openSignedOut()
    fireEvent.change(await screen.findByLabelText('Language'), { target: { value: 'de' } })
    fireEvent.click(screen.getByRole('button', { name: MESSAGES.de.welcomeSignIn }))
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    await expectNoFamilyEntry('de')
  })
})

describe('T3 Welcome entry, including unavailable storage', () => {
  it('opens over the mounted Welcome with zero storage access; Close returns focus to the control; no probe runs', async () => {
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
    expect(probes).toBe(0)
    expect(base.snapshot()).toEqual(before)
  })

  const variants = { quota: () => base.failWritesWhen(() => true), absent: () => { env.base = null } }
  it.each(Object.keys(variants) as (keyof typeof variants)[])('%s storage: the story stays available memory-only; the alert survives the round trip', async (variant) => {
    setup()
    variants[variant]()
    openSignedOut()
    if (variant === 'quota') fireEvent.click(await screen.findByRole('button', { name: 'Continue my tree' }))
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

describe('T4 a preserved guest session survives the story on Home', () => {
  it('guest Parent drafts and the Child role are preserved; App is not remounted and no live repository is created', async () => {
    setup()
    openSignedOut()
    await openGuest()
    fireEvent.change(screen.getByLabelText('Practice minutes'), { target: { value: '37' } })
    fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: 'DRAFT-NOTE' } })
    fireEvent.change(screen.getByLabelText('Practice date'), { target: { value: '2026-11-20' } })
    fireEvent.change(screen.getByLabelText('Piece or exercise name'), { target: { value: 'DRAFT-HOMEWORK' } })
    fireEvent.change(screen.getByLabelText('Reward content'), { target: { value: 'DRAFT-REWARD' } })
    const shell = document.querySelector('.app-shell')
    const tree = shell!.querySelector('svg.music-tree')
    await goHome()
    arm()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryPlay))
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    // Only the story's own memory repositories were constructed meanwhile.
    expect(storyRepositories()).toHaveLength(vi.mocked(createLocalRepository).mock.calls.length)
    expectNoPersistentOrNetworkActivity()
    await openGuest()
    expect(document.querySelector('.app-shell')).toBe(shell)
    expect(shell!.querySelector('svg.music-tree')).toBe(tree)
    expect((screen.getByLabelText('Practice minutes') as HTMLInputElement).value).toBe('37')
    expect((screen.getByLabelText('Parent note') as HTMLTextAreaElement).value).toBe('DRAFT-NOTE')
    expect((screen.getByLabelText('Practice date') as HTMLInputElement).value).toBe('2026-11-20')
    expect((screen.getByLabelText('Piece or exercise name') as HTMLInputElement).value).toBe('DRAFT-HOMEWORK')
    expect((screen.getByLabelText('Reward content') as HTMLInputElement).value).toBe('DRAFT-REWARD')

    // The Child view, with the story opened and closed on Home in between.
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    await goHome()
    await openStory()
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await openGuest()
    expect(screen.getByRole('button', { name: 'Child' }).className).toBe('pill active')
    expect(document.querySelector('.app-shell')).toBe(shell)
  })
})

describe('T12 byte preservation', () => {
  it('with G, A, B and legacy L populated, a full story session (play, replay, close, reopen) leaves every key byte-identical with zero story-originated activity', async () => {
    setup()
    const RealDate = Date
    const cookies = document.cookie
    openSignedOut()
    await openGuest()
    await goHome()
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
    expect(storyButton(t.growthStoryReturnWelcome)).toBeTruthy()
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
})

describe('T13 the system clock is never replaced', () => {
  it('after the story, the live practice date default is real today and Date is the real constructor', async () => {
    setup()
    const RealDate = Date
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    await openStory()
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    await openGuest()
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

  it('a recovery event during the story replaces Welcome and the story with the recovery UI; no stale focus, data unchanged', async () => {
    setup()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    const before = base.snapshot()
    await openStory()
    fireEvent.click(storyButton(t.growthStoryPlay))
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expectStoryGone()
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

  it('signing in during the story (for example in another tab) shows the family\'s app with no story and no demo entry; signing out returns to Welcome', async () => {
    setup()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    const opener = screen.getByRole('button', STORY)
    await openStory(opener)
    fireEvent.click(storyButton(t.growthStoryNext))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await waitFor(() => expect(document.body.innerHTML).toContain(sentinel('A', 'child')))
    expectStoryGone()
    expect(opener.isConnected).toBe(false)
    expect(screen.queryByRole('button', STORY)).toBeNull()
    await expectStoryWorkStopped()
    await emit('SIGNED_OUT', null)
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
    expectStoryGone()
    expect(screen.getByRole('button', STORY)).toBeTruthy()
  })

  it('a guest cross-tab change during the story on Home leaves the story usable; the session is paused when the guest returns', async () => {
    setup()
    openSignedOut()
    await openGuest()
    await goHome()
    await openStory()
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: guestPrefix() + STORAGE_KEY })) })
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    fireEvent.click(screen.getByRole('button', { name: 'Continue my tree' }))
    expect(await screen.findByRole('heading', { name: 'Music Tree changed in another tab' })).toBeTruthy()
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
    // Tutorial flag off: Welcome has no entry either.
    env.flags.safeHold = false
    env.flags.tutorial = false
    view = openSignedOut()
    expect(await screen.findByRole('heading', WELCOME_HEADING)).toBeTruthy()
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
  it('over Welcome\'s scene tree with a preserved hidden guest tree; close and reopen leaves no story ID behind', async () => {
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
})

describe('T17 the growth story and the Child "Story" stay distinct; Welcome has no "Discover the magic" (WELCOME-DEMO-REFINE-001)', () => {
  it('on Welcome: only the growth story opens, with no MusicTreeStory; focus returns to its control; current approved strings', async () => {
    setup()
    openSignedOut()
    await screen.findByRole('heading', WELCOME_HEADING)
    for (const text of ['A Music Tree, waiting just for you', 'Let your music make it bloom.', 'Free to start · No account needed.', 'Already have a tree? Sign in.']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
    expect(screen.queryByRole('button', { name: 'Discover the magic' })).toBeNull()
    const create = screen.getByRole('button', { name: 'Create an account' })
    await openStory()
    expect(screen.queryByRole('heading', { name: DISCOVER_TITLE })).toBeNull()
    // The Welcome controls are inert under the growth story.
    expect(create.closest('[inert]')).not.toBeNull()
    fireEvent.click(storyButton(t.growthStoryClose))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
    expect(screen.queryByRole('heading', { name: DISCOVER_TITLE })).toBeNull()
  })

  it('in the Child view: "Story" still opens MusicTreeStory, never the growth story', async () => {
    setup()
    openSignedOut()
    await openGuest()
    fireEvent.click(screen.getByRole('button', { name: 'Child' }))
    fireEvent.click(screen.getByRole('button', { name: /Story$/ }))
    expect(await screen.findByRole('heading', { name: DISCOVER_TITLE })).toBeTruthy()
    expect(storyDialog()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close story' }))
    expect(screen.queryByRole('heading', { name: DISCOVER_TITLE })).toBeNull()
    expect(screen.queryByRole('button', STORY)).toBeNull()
  })
})

describe('root StrictMode (as mounted by main.tsx)', () => {
  it('opens, replays and closes cleanly on Welcome, also over a preserved guest session', async () => {
    setup()
    openSignedOut(null, true)
    await screen.findByRole('heading', WELCOME_HEADING)
    await openStory()
    expect(document.querySelectorAll('.growth-story-portal')).toHaveLength(1)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await openGuest()
    await goHome()
    await openStory()
    expect(document.querySelectorAll('.growth-story-portal')).toHaveLength(1)
    expect(document.querySelectorAll('dialog.growth-story-overlay')).toHaveLength(1)
    await storyNext(`Scene 2 of 7. ${t.growthStory2a}`)
    fireEvent.click(storyButton(t.growthStoryClose))
    expectStoryGone()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', STORY)))
  })
})
