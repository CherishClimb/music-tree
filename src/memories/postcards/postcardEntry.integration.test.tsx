// @vitest-environment jsdom
// MT-E1.1 Postcard Studio through the real entry chains and the real App:
// AuthenticatedApp -> AuthGate -> CloudApp -> RepositoryProvider -> CloudGate -> App -> ChildPage, and
// AuthenticatedApp -> AuthGate -> GuestEntry -> GuestApp -> RepositoryProvider -> App -> ChildPage.
// Only Supabase Auth, the cloud table adapter, browser storage, layout and
// rasterization are synthetic (jsdom has no layout or canvas). Populated
// synthetic A, B, guest and legacy scopes; no network, account or real data.
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import type { CloudMusicTreeRepository } from '../../data/cloudMusicTreeRepository'
import { STORAGE_KEY } from '../../data/localRepository'
import { AuthenticatedApp } from '../../auth/AuthenticatedApp'
// Transform the real lazy pages before tests begin; assertions below still use
// AuthenticatedApp's real entry chain, without a cold compiler delay in waitFor.
import '../../cloud/CloudApp'
import '../../guest/GuestApp'
import {
  ACCOUNT_A, ACCOUNT_B, accountPrefix, createMemoryCloud, createRecordingStorage, foreignSentinels, guestPrefix,
  populatedSnapshot, seedContext, seedLegacy, sentinelsOf, type RecordingStorage,
} from '../../test/fixtures/populatedContexts'
import { SNAPSHOT_LAYOUT_WIDTH, type TemporaryUrls } from '../snapshotImage'
import { PostcardEnvironmentContext, type PostcardEnvironment, type PostcardPicture } from './postcardEnvironment'
import type { SavePlatform } from './postcardExport'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, flags: { safeHold: false, guestMode: true, tutorial: false } }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }))
vi.mock('../../featureFlags', () => ({ FEATURES: env.flags }))
vi.mock('../../storage/scopedStorage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../storage/scopedStorage')>()
  return { ...original, getBrowserStorage: vi.fn(() => env.base) }
})
vi.mock('../../data/cloudMusicTreeRepository', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../data/cloudMusicTreeRepository')>()
  return { ...original, createCloudMusicTreeRepository: vi.fn(() => env.cloud as CloudMusicTreeRepository) }
})

configure({ asyncUtilTimeout: 8000 })
vi.setConfig({ testTimeout: 60_000 })

const ASSET = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='
const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let captureRaster: Mock
let drawCard: Mock<PostcardEnvironment['drawCard']>
let holdCapture: boolean
let heldCaptures: (() => void)[]
let environment: PostcardEnvironment
let downloads: { href: string; download: string }[]
let heldShares: (() => void)[]
const iphonePlatform = (): SavePlatform => ({
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true, canShare: () => true,
  share: vi.fn(() => new Promise<void>((resolve) => { heldShares.push(resolve) })),
})

function setup() {
  base = createRecordingStorage()
  seedLegacy(base)
  seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
  seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
  seedContext(base, 'G', { kind: 'guest' }, null)
  memoryCloud = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') })
  env.base = base
  env.cloud = memoryCloud.cloud
}
const cloudWrites = () => memoryCloud.cloud.updateCloudState.mock.calls.length + memoryCloud.cloud.createCloudState.mock.calls.length + memoryCloud.cloud.createMusicTreeForUser.mock.calls.length
const activity = () => ({ bytes: base.snapshot(), writes: base.setItem.mock.calls.length, removes: base.removeItem.mock.calls.length, cloud: cloudWrites() })
const scopes = () => ({ a: base.keysWithPrefix(accountPrefix(ACCOUNT_A)), b: base.keysWithPrefix(accountPrefix(ACCOUNT_B)), guest: base.keysWithPrefix(guestPrefix()), legacy: base.legacyKeys() })
const created = () => vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value as string)
const urlsBalanced = () => expect(vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url).sort()).toEqual(created().sort())

const raster = (bytes: number[], hold: () => boolean) => vi.fn((markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => {
  urls.create(new Blob([markup], { type: 'image/svg+xml' }))
  const png = new Blob([new Uint8Array(bytes)], { type: 'image/png' })
  if (!hold()) return Promise.resolve(png)
  return new Promise<Blob>((resolve) => { heldCaptures.push(() => resolve(png)) })
})

const signedIn = async (userId: string | null) => {
  auth.getSession.mockResolvedValue({ data: { session: userId ? sessionFor(userId) : null }, error: null })
  return render(<PostcardEnvironmentContext.Provider value={environment}><AuthenticatedApp /></PostcardEnvironmentContext.Provider>)
}
const idle = async (ms = 50) => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) }) }
const steadyApp = async () => {
  await screen.findByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })
  await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
  await idle()
}
const toChild = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^(Child|Show tree)$/ }))
  await screen.findByRole('heading', { name: /Music Tree$/, level: 1 })
  await idle()
}
const returnToParent = async () => {
  const button = screen.getByRole('button', { name: 'Hold 2s for parent' })
  fireEvent.keyDown(button, { key: 'Enter' })
  await screen.findByRole('button', { name: 'Show tree' }, { timeout: 3500 })
}
const entry = () => screen.getByRole('button', { name: 'Create a postcard' })
const noEntry = () => expect(document.querySelector('.postcard-entry-button')).toBeNull()
const studio = () => screen.getByRole('dialog', { name: 'Postcard Studio' })
const openStudio = async () => {
  fireEvent.click(entry())
  return await within(studio()).findByRole('group', { name: /^Your postcard/ })
}
const action = () => studio().querySelector<HTMLButtonElement>('.postcard-studio-header .postcard-primary')!
const openTab = (name: string) => fireEvent.click(within(studio()).getByRole('tab', { name }))
const toReadyCard = async () => {
  await openStudio()
  openTab('Decor')
  fireEvent.click(within(studio()).getByRole('button', { name: 'Add Star' }))
  openTab('Text')
  fireEvent.change(within(studio()).getByRole('textbox', { name: 'Message (optional)' }), { target: { value: 'Hello from my tree' } })
  openTab('Scene')
  fireEvent.click(within(studio()).getByRole('radio', { name: 'Autumn' }))
  await waitFor(() => expect(action().getAttribute('aria-disabled')).toBeNull())
  expect(drawCard.mock.calls.at(-1)![0].overlay).toContain('data-scene="autumn"')
}
/** Adds a decoration and message, downloads the PNG and closes (confirmed). */
const useStudio = async () => {
  await toReadyCard()
  fireEvent.click(action())
  expect(downloads).toEqual([{ href: created().at(-1), download: expect.stringMatching(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/) }])
  expect(document.querySelectorAll('a[download]')).toHaveLength(0)
  fireEvent.click(within(studio()).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
}

beforeEach(() => {
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  // A fixed day (only Date is faked; timers stay real). On some days the
  // fixture's next leaf loss is near, and the nibbler's snow mound would add a
  // second, winter-only picture to every capture.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
  vi.clearAllMocks()
  listeners = []
  env.flags.safeHold = false
  holdCapture = false
  heldCaptures = []
  downloads = []
  heldShares = []
  captureRaster = raster([137, 80, 78, 71, 1], () => holdCapture)
  drawCard = vi.fn(async (picture: PostcardPicture, _signal: AbortSignal | undefined, urls: TemporaryUrls) => {
    urls.create(picture.subject)
    return new Blob([new Uint8Array([137, 80, 78, 71, 2])], { type: 'image/png' })
  })
  environment = { captureImage: { loadAsset: async () => ASSET, rasterize: captureRaster }, drawCard }
  window.history.replaceState(null, '', '/')
  auth.onAuthStateChange.mockImplementation((notify) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((item) => item !== notify) } } } }
  })
  auth.signOut.mockImplementation(async () => { for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
  let serial = 0
  URL.createObjectURL = vi.fn(() => `blob:e1-${++serial}`)
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ href: this.getAttribute('href') ?? '', download: this.download })
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-snapshot-scene') || this.matches('svg.music-tree, [data-snapshot-layer="backdrop"]')) return DOMRect.fromRect({ x: 0, y: 0, width: SNAPSHOT_LAYOUT_WIDTH, height: SNAPSHOT_LAYOUT_WIDTH * 460 / 400 })
    return DOMRect.fromRect({ x: 10, y: 10, width: 80, height: 80 })
  })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); document.body.style.overflow = '' })

describe('account (real AuthGate -> CloudApp -> CloudGate -> App -> ChildPage)', () => {
  it('offers the entry only in the child view; a full studio session writes nothing anywhere and leaks no names', async () => {
    setup()
    await signedIn(ACCOUNT_A)
    await steadyApp()
    noEntry()
    await toChild()
    const before = activity()
    const scopesBefore = scopes()
    await openStudio()
    // One capture; this young tree has no snowman yet, so one picture serves every scene.
    expect(captureRaster).toHaveBeenCalledTimes(1)
    for (const value of [...sentinelsOf('A'), ...foreignSentinels('A'), ACCOUNT_A, ACCOUNT_B]) expect(studio().outerHTML).not.toContain(value)
    fireEvent.click(within(studio()).getByRole('button', { name: 'Close' }))
    await useStudio()
    expect(drawCard).toHaveBeenCalled()
    for (const markup of [...drawCard.mock.calls.map(([picture]) => picture.overlay), ...captureRaster.mock.calls.map(([captured]) => captured as string)]) {
      for (const value of [...sentinelsOf('A'), ...foreignSentinels('A'), ACCOUNT_A, ACCOUNT_B]) expect(markup).not.toContain(value)
    }
    // Byte-identical A/B/guest/legacy scopes, practice payloads and backups; no cloud write.
    expect(activity()).toEqual(before)
    expect(scopes()).toEqual(scopesBefore)
    urlsBalanced()
    // Teacher and parent views have no entry.
    await returnToParent()
    noEntry()
    fireEvent.click(screen.getByText('More'))
    fireEvent.click(screen.getByRole('button', { name: 'Teacher tools' }))
    noEntry()
  })

  it('returns to the parent for explicit logout without changing another account or guest data', async () => {
    setup()
    await signedIn(ACCOUNT_A)
    await steadyApp()
    await toChild()
    const before = scopes()
    await returnToParent()
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ })
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(scopes().b).toEqual(before.b)
    expect(scopes().guest).toEqual(before.guest)
    expect(scopes().legacy).toEqual(before.legacy)
  })

  it('control: the same idle window without the studio also changes nothing', async () => {
    setup()
    await signedIn(ACCOUNT_A)
    await steadyApp()
    await toChild()
    const before = activity()
    await idle(100)
    expect(activity()).toEqual(before)
  })

  it('logout while the picture is being taken closes the studio and delivers nothing', async () => {
    setup()
    holdCapture = true
    await signedIn(ACCOUNT_A)
    await steadyApp()
    await toChild()
    fireEvent.click(entry())
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    const before = activity()
    await emit('SIGNED_OUT', null)
    await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ })
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    await act(async () => { heldCaptures[0]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    expect(activity().cloud).toBe(before.cloud)
    expect(document.body.style.overflow).toBe('')
    urlsBalanced()
  })

  it('MT-E1.2: an A -> B switch or logout while the phone menu is open closes the studio; the late result reaches nothing', async () => {
    setup()
    const platform = iphonePlatform()
    environment.savePlatform = () => platform
    await signedIn(ACCOUNT_A)
    await steadyApp()
    await toChild()
    await toReadyCard()
    expect(action().textContent).toBe('Share & Save')
    fireEvent.click(action())
    expect(platform.share).toHaveBeenCalledTimes(1)
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await steadyApp()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    // Baseline after B's own sign-in sync: the late menu result must add nothing.
    const before = activity()
    await act(async () => { heldShares[0]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    expect(activity()).toEqual(before)
    // B: a new card, then logout while B's menu is open.
    await toChild()
    await toReadyCard()
    expect(action().textContent).toBe('Share & Save')
    fireEvent.click(action())
    await emit('SIGNED_OUT', null)
    await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ })
    await act(async () => { heldShares[1]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    expect(platform.share).toHaveBeenCalledTimes(2)
    expect(downloads).toHaveLength(0)
    expect(document.querySelectorAll('a[download]')).toHaveLength(0)
    expect(document.body.style.overflow).toBe('')
    urlsBalanced()
  })

  it('an account switch A -> B discards A\'s open card; B starts without a studio and captures only B', async () => {
    setup()
    holdCapture = true
    await signedIn(ACCOUNT_A)
    await steadyApp()
    await toChild()
    fireEvent.click(entry())
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    const aScope = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await steadyApp()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    await act(async () => { heldCaptures[0]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    holdCapture = false
    await toChild()
    await openStudio()
    for (const value of [...sentinelsOf('B'), ...foreignSentinels('B'), ACCOUNT_A, ACCOUNT_B]) expect(studio().outerHTML).not.toContain(value)
    fireEvent.click(within(studio()).getByRole('button', { name: 'Close' }))
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(aScope)
    urlsBalanced()
  })

  it('while the DEV stage preview is active the child view has no entry', async () => {
    setup()
    await signedIn(ACCOUNT_A)
    await steadyApp()
    fireEvent.click(screen.getByRole('checkbox', { name: /Developer preview/ }))
    await toChild()
    noEntry()
    await returnToParent()
    fireEvent.click(screen.getByRole('checkbox', { name: /Developer preview/ }))
    await toChild()
    expect(entry()).toBeTruthy()
  })

  it('the safe hold mounts no App, so there is no entry', async () => {
    setup()
    env.flags.safeHold = true
    await signedIn(ACCOUNT_A)
    await screen.findByRole('alert')
    noEntry()
  })
})

describe('guest (real AuthGate -> GuestEntry -> GuestApp -> App -> ChildPage)', () => {
  const openGuest = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ }))
    await steadyApp()
  }

  it('Welcome has no entry; the guest child view does, and a full studio session writes nothing', async () => {
    setup()
    await signedIn(null)
    await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ })
    noEntry()
    await openGuest()
    await toChild()
    const before = activity()
    const scopesBefore = scopes()
    await useStudio()
    expect(activity()).toEqual(before)
    expect(scopes()).toEqual(scopesBefore)
    expect(memoryCloud.cloud.findMusicTreeForUser).not.toHaveBeenCalled()
    for (const [picture] of drawCard.mock.calls) for (const value of [...sentinelsOf('G'), ...foreignSentinels('G')]) expect(picture.overlay).not.toContain(value)
    urlsBalanced()
  })

  it('Home cannot hide an open studio; once closed, the hidden session has no entry and Continue restores it', async () => {
    setup()
    await signedIn(null)
    await openGuest()
    await toChild()
    await openStudio()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(studio()).toBeTruthy()
    fireEvent.click(within(studio()).getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    await screen.findByRole('button', { name: 'Continue my tree' })
    noEntry()
    fireEvent.click(screen.getByRole('button', { name: 'Continue my tree' }))
    await waitFor(() => expect(entry()).toBeTruthy())
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    urlsBalanced()
  })

  it('a cross-tab change that pauses the guest session closes the studio and cancels the capture', async () => {
    setup()
    holdCapture = true
    await signedIn(null)
    await openGuest()
    await toChild()
    fireEvent.click(entry())
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: guestPrefix() + STORAGE_KEY })) })
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    noEntry()
    await act(async () => { heldCaptures[0]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    urlsBalanced()
  })

  it('signing in from the guest session discards the guest card; the account starts without a studio', async () => {
    setup()
    holdCapture = true
    await signedIn(null)
    await openGuest()
    await toChild()
    fireEvent.click(entry())
    await waitFor(() => expect(heldCaptures).toHaveLength(1))
    const guestBefore = base.keysWithPrefix(guestPrefix())
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await steadyApp()
    await act(async () => { heldCaptures[0]() })
    await idle()
    expect(screen.queryByRole('dialog', { name: 'Postcard Studio' })).toBeNull()
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
    urlsBalanced()
  })
})

describe('MVP3 signed-in save handoff and account boundaries', () => {
  it.each(['pending', 'offline'] as const)('opens newly saved and already-saved growth while cloud sync is %s', async mode => {
    setup()
    await signedIn(ACCOUNT_A)
    await steadyApp()
    const foreign = { b: scopes().b, guest: scopes().guest, legacy: scopes().legacy }
    const key = accountPrefix(ACCOUNT_A) + STORAGE_KEY
    const before = JSON.parse(base.getItem(key)!).practiceRecords.length
    const originalUpdate = memoryCloud.cloud.updateCloudState.getMockImplementation()!
    let release: (() => void) | undefined
    memoryCloud.cloud.updateCloudState.mockImplementationOnce((...args) => mode === 'offline'
      ? Promise.reject(new Error('Synthetic offline cloud'))
      : new Promise((resolve, reject) => { release = () => { void originalUpdate(...args).then(resolve, reject) } }))
    fireEvent.click(screen.getByRole('button', { name: 'Save & Show Tree' }))
    await screen.findByRole('button', { name: 'Hold 2s for parent' })
    const saved = base.getItem(key)!
    expect(JSON.parse(saved).practiceRecords).toHaveLength(before + 1)
    expect(screen.getAllByRole('button', { name: /Discover a new leaf|Discover your new leaves/ }).length).toBeGreaterThan(0)
    await returnToParent()
    const writes = cloudWrites()
    fireEvent.click(screen.getByRole('button', { name: 'Save & Show Tree' }))
    await screen.findByRole('button', { name: 'Hold 2s for parent' })
    expect(base.getItem(key)).toBe(saved)
    expect(cloudWrites()).toBe(writes)
    fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
    expect(base.getItem(key)).toBe(saved)
    expect({ b: scopes().b, guest: scopes().guest, legacy: scopes().legacy }).toEqual(foreign)
    if (release) { await act(async () => release!()); await idle() }
  })
})
