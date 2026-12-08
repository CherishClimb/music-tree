// @vitest-environment jsdom
// M1.1 isolation matrix rows that need the real signed-in entry chain:
// AuthenticatedApp -> AuthGate -> CloudApp -> RepositoryProvider -> CloudGate -> App.
// Only Supabase Auth, the cloud table adapter and browser storage are replaced
// by synthetic in-memory doubles. No network, account or real data is used.
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { CloudConflictError, createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type PersistedState } from '../data/localRepository'
import { createCloudSync } from '../data/cloudSync'
import { CLOUD_CACHE_OWNER_KEY, SAFETY_COPY_PREFIX } from '../data/cloudLocalCache'
import { UNSYNCED_LOGOUT_MESSAGE } from '../auth/AuthGate'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { createMemoryStorage } from '../storage/scopedStorage'
import {
  ACCOUNT_A, ACCOUNT_B, accountPrefix, createMemoryCloud, createRecordingStorage, foreignSentinels, guestPrefix,
  populatedSnapshot, seedContext, seedLegacy, sentinel, type Label, type RecordingStorage,
} from '../test/fixtures/populatedContexts'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, flags: { safeHold: false } }))
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))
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

// The lazily imported CloudApp chunk can take over a second to load on first use.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }
const markerKey = (userId: string) => accountPrefix(userId) + CLOUD_CACHE_OWNER_KEY
const snapshotKey = (userId: string) => accountPrefix(userId) + STORAGE_KEY
const APP_HEADING = { name: /^Magical (spring|summer|autumn|winter) practice$/ }
const blobs: Blob[] = []

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let legacyBefore: Map<string, string>

function setup({ cloud = {}, legacy = true }: { cloud?: Partial<Record<string, string>>; legacy?: boolean } = {}) {
  base = createRecordingStorage()
  if (legacy) seedLegacy(base)
  memoryCloud = createMemoryCloud(cloud)
  env.base = base
  env.cloud = memoryCloud.cloud
  return { base, cloud: memoryCloud.cloud }
}
/** Call after seeding: resets every spy so assertions see only app activity. */
function armSpies() {
  legacyBefore = base.legacyKeys()
  base.setItem.mockClear(); base.removeItem.mockClear(); base.getItem.mockClear(); base.clear.mockClear()
  vi.mocked(createLocalRepository).mockClear()
  vi.mocked(createCloudSync).mockClear()
  vi.mocked(createCloudMusicTreeRepository).mockClear()
}
async function signedIn(userId: string | null) {
  auth.getSession.mockResolvedValue({ data: { session: userId ? sessionFor(userId) : null }, error: null })
  return render(<AuthenticatedApp />)
}
const downloadsText = () => Promise.all(blobs.map((blob) => blob.text()))
async function expectNoForeignData(own: Label | null) {
  const markup = document.body.innerHTML
  for (const value of foreignSentinels(own)) expect(markup).not.toContain(value)
  for (const text of await downloadsText()) for (const value of foreignSentinels(own)) expect(text).not.toContain(value)
}
const expectLegacyIntact = () => expect(base.legacyKeys()).toEqual(legacyBefore)
const exportButton = (name: string) => screen.getByText(name, { selector: 'button' })
const withState = (label: Label, change: (state: PersistedState) => void) => {
  const state = JSON.parse(populatedSnapshot(label)) as PersistedState
  change(state)
  return JSON.stringify(state)
}

beforeEach(() => {
  // Build synthetic snapshots before any test-level timer changes.
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  vi.clearAllMocks()
  listeners = []
  env.flags.safeHold = false
  blobs.length = 0
  window.history.replaceState(null, '', '/')
  auth.onAuthStateChange.mockImplementation((notify) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((item) => item !== notify) } } } }
  })
  auth.signOut.mockImplementation(async () => { for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => { blobs.push(blob as Blob); return 'blob:test' })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/') })

describe('V07 ownership contradiction (pre-construction and mid-session)', () => {
  it('(a) blocks at start before any repository, controller or cloud adapter exists, with zero writes or downloads', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    // A's own physical scope holds a B marker plus a distinguishable foreign tree.
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_A }, ACCOUNT_B)
    const before = base.snapshot()
    armSpies()
    await signedIn(ACCOUNT_A)
    expect((await screen.findByRole('alert')).textContent).toContain('looks inconsistent')
    expect(createLocalRepository).not.toHaveBeenCalled()
    expect(createCloudSync).not.toHaveBeenCalled()
    expect(createCloudMusicTreeRepository).not.toHaveBeenCalled()
    expect(memoryCloud.cloud.findMusicTreeForUser).not.toHaveBeenCalled()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.clear).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Log out'])
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    expect(base.snapshot()).toEqual(before)
  })

  it('(a) keeps blocking after a reload and stays logout-capable', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_A }, ACCOUNT_B)
    const before = base.snapshot()
    armSpies()
    const first = await signedIn(ACCOUNT_A)
    await screen.findByText(/looks inconsistent/)
    first.unmount()
    await signedIn(ACCOUNT_A)
    await screen.findByText(/looks inconsistent/)
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(createLocalRepository).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(before)
  })

  it('(b) a storage event that reveals a foreign marker stops the controller and unmounts the provider', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(memoryCloud.cloud.updateCloudState).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    base.values.set(markerKey(ACCOUNT_A), ACCOUNT_B)
    const corrupted = base.snapshot()
    base.setItem.mockClear()
    const updates = memoryCloud.cloud.updateCloudState.mock.calls.length
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: markerKey(ACCOUNT_A) })) })
    expect(screen.getByRole('alert').textContent).toContain('looks inconsistent')
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    // Late work after detection: focus would normally reconcile leaf punishment.
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(corrupted)
    expect(memoryCloud.cloud.updateCloudState.mock.calls.length).toBe(updates)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Log out'])
    expectLegacyIntact()
  })

  it('(b) "Reload latest version" re-checks ownership before archiving or loading anything', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    memoryCloud.cloud.updateCloudState.mockRejectedValueOnce(new CloudConflictError())
    armSpies()
    await signedIn(ACCOUNT_A)
    const reload = await screen.findByRole('button', { name: 'Reload latest version' })
    base.values.set(markerKey(ACCOUNT_A), ACCOUNT_B)
    const corrupted = base.snapshot()
    base.setItem.mockClear()
    const loads = memoryCloud.cloud.findMusicTreeForUser.mock.calls.length
    await act(async () => { fireEvent.click(reload) })
    expect(screen.getByRole('alert').textContent).toContain('looks inconsistent')
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(corrupted)
    expect(memoryCloud.cloud.findMusicTreeForUser.mock.calls.length).toBe(loads)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('(b) "Retry cloud load" re-checks ownership first', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    memoryCloud.cloud.findMusicTreeForUser.mockRejectedValueOnce(new Error('Network unavailable'))
    armSpies()
    await signedIn(ACCOUNT_A)
    const retry = await screen.findByRole('button', { name: 'Retry cloud load' })
    base.values.set(markerKey(ACCOUNT_A), ACCOUNT_B)
    const corrupted = base.snapshot()
    base.setItem.mockClear()
    await act(async () => { fireEvent.click(retry) })
    expect(screen.getByRole('alert').textContent).toContain('looks inconsistent')
    expect(memoryCloud.cloud.findMusicTreeForUser).toHaveBeenCalledTimes(1)
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(corrupted)
  })

  it('(c) first use: a missing marker bootstraps normally and only installCloud writes the A marker', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    expect(createLocalRepository).toHaveBeenCalledTimes(1)
    expect(createCloudSync).toHaveBeenCalledTimes(1)
    const markerWrites = base.setItem.mock.calls.filter(([key]) => key.endsWith(CLOUD_CACHE_OWNER_KEY))
    expect(markerWrites).toEqual([[markerKey(ACCOUNT_A), ACCOUNT_A]])
    expect(document.body.innerHTML).toContain(sentinel('A', 'reward'))
    await expectNoForeignData('A')
    expectLegacyIntact()
  })

  it('(c) same-owner marker loads normally', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await expectNoForeignData('A')
  })

  it('(c) an ordinary network error with a trusted marker keeps the existing export and retry controls', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    memoryCloud.cloud.findMusicTreeForUser.mockRejectedValueOnce(new Error('Network unavailable'))
    armSpies()
    await signedIn(ACCOUNT_A)
    expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable')
    expect(screen.getByRole('button', { name: 'Retry cloud load' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export local backup' }))
    const [download] = await downloadsText()
    expect(download).toContain(sentinel('A', 'child'))
    await expectNoForeignData('A')
    fireEvent.click(screen.getByRole('button', { name: 'Retry cloud load' }))
    expect(await screen.findByRole('heading', APP_HEADING)).toBeTruthy()
  })
})

describe('account isolation through the signed-in UI', () => {
  it('V01: B after A in the same tab sees no A data and A\'s scope stays byte-identical', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    const aScope = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    blobs.length = 0
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await screen.findByRole('heading', APP_HEADING)
    fireEvent.click(exportButton('Export complete backup'))
    fireEvent.click(exportButton('Export practice CSV'))
    expect(blobs).toHaveLength(2)
    await expectNoForeignData('B')
    for (const [key, value] of base.keysWithPrefix(accountPrefix(ACCOUNT_B))) {
      if (key.includes(SAFETY_COPY_PREFIX)) for (const leak of foreignSentinels('B')) expect(value).not.toContain(leak)
    }
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(aScope)
    expectLegacyIntact()
  })

  it('V01: a fresh tab for B (remount) shows only B', async () => {
    setup({ cloud: { [ACCOUNT_B]: populatedSnapshot('B') } })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    armSpies()
    const aScope = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    await signedIn(ACCOUNT_B)
    await screen.findByRole('heading', APP_HEADING)
    await expectNoForeignData('B')
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(aScope)
  })

  it('V02/D3: B with an empty cloud sees the neutral legacy line, no adoption offer and no upload', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    armSpies()
    await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: 'Create a new Music Tree' })
    expect(screen.getByText('No cloud Music Tree exists yet for this account.')).toBeTruthy()
    expect(screen.getByText('Earlier Music Tree data on this browser is kept unchanged. It is not attached to any account automatically.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: "Use this device's existing Music Tree" })).toBeNull()
    expect(screen.queryByText(/open that device first/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Export previous local copy' })).toBeNull()
    expect(memoryCloud.cloud.createMusicTreeForUser).not.toHaveBeenCalled()
    expect(memoryCloud.cloud.createCloudState).not.toHaveBeenCalled()
    expect(memoryCloud.cloud.updateCloudState).not.toHaveBeenCalled()
    await expectNoForeignData('B')
    expectLegacyIntact()
  })

  it('V02: without legacy data the neutral line is not shown', async () => {
    setup({ legacy: false })
    armSpies()
    await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: 'Create a new Music Tree' })
    expect(screen.queryByText(/Earlier Music Tree data on this browser/)).toBeNull()
  })

  it('V03: exports in empty, migration, error, conflict and ready phases contain only the current scope', async () => {
    // empty: fresh scope only.
    setup()
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    armSpies()
    let view = await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: 'Create a new Music Tree' })
    fireEvent.click(exportButton('Export local backup'))
    await expectNoForeignData('B')
    expect((await downloadsText())[0]).toContain('"version": 1')
    view.unmount(); blobs.length = 0
    // migration: B's own scope holds B's tree and the cloud is empty.
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
    view = await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: "Use this device's existing Music Tree" })
    fireEvent.click(exportButton('Export local backup'))
    fireEvent.click(exportButton('Export previous local copy'))
    expect(blobs).toHaveLength(2)
    for (const text of await downloadsText()) expect(text).toContain(sentinel('B', 'child'))
    await expectNoForeignData('B')
    view.unmount(); blobs.length = 0
    // error
    memoryCloud.cloud.findMusicTreeForUser.mockRejectedValueOnce(new Error('Network unavailable'))
    view = await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: 'Retry cloud load' })
    fireEvent.click(exportButton('Export local backup'))
    expect((await downloadsText())[0]).toContain(sentinel('B', 'child'))
    await expectNoForeignData('B')
    view.unmount(); blobs.length = 0
    // conflict and ready
    memoryCloud = createMemoryCloud({ [ACCOUNT_B]: populatedSnapshot('B') })
    env.cloud = memoryCloud.cloud
    memoryCloud.cloud.updateCloudState.mockRejectedValueOnce(new CloudConflictError())
    await signedIn(ACCOUNT_B)
    await screen.findByRole('button', { name: 'Reload latest version' })
    fireEvent.click(exportButton('Export local backup'))
    await expectNoForeignData('B')
    fireEvent.click(screen.getByRole('button', { name: 'Reload latest version' }))
    await screen.findByRole('heading', APP_HEADING)
    fireEvent.click(exportButton('Export complete backup'))
    fireEvent.click(exportButton('Export practice CSV'))
    const texts = await downloadsText()
    expect(texts.at(-2)).toContain(sentinel('B', 'reward'))
    expect(texts.at(-1)).toContain(sentinel('B', 'note'))
    await expectNoForeignData('B')
    expectLegacyIntact()
  })

  it('V06: stale legacy markers (L-stale, L-F3) grant nothing; an interrupted hydration recovers to the account\'s own cloud data', async () => {
    for (const variant of ['L-stale', 'L-F3'] as const) {
      setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') }, legacy: false })
      seedLegacy(base, variant)
      armSpies()
      for (const [userId, label] of [[ACCOUNT_A, 'A'], [ACCOUNT_B, 'B']] as const) {
        const view = await signedIn(userId)
        await screen.findByRole('heading', APP_HEADING)
        await expectNoForeignData(label)
        view.unmount()
      }
      expectLegacyIntact()
      cleanup()
    }
    // Quota failure between loadSnapshot and the marker write, then restart.
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    base.failWritesWhen((key) => key === markerKey(ACCOUNT_A))
    const view = await signedIn(ACCOUNT_A)
    // The DOMException surfaces through the existing generic cloud-failure copy.
    expect((await screen.findByRole('alert')).textContent).toMatch(/Cloud access failed|storage/i)
    expect(screen.getByRole('button', { name: 'Retry cloud load' })).toBeTruthy()
    expect(base.values.get(markerKey(ACCOUNT_A))).toBeUndefined()
    view.unmount()
    base.failWritesWhen(null)
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    expect(base.values.get(markerKey(ACCOUNT_A))).toBe(ACCOUNT_A)
    for (const value of base.keysWithPrefix(accountPrefix(ACCOUNT_A)).values()) for (const leak of foreignSentinels('A')) expect(value).not.toContain(leak)
    expectLegacyIntact()
  })

  it('V08: A\'s late bootstrap after a switch to B is discarded and never touches B', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    armSpies()
    const realFind = memoryCloud.cloud.findMusicTreeForUser.getMockImplementation()!
    let finishFind: (() => void) | undefined
    memoryCloud.cloud.findMusicTreeForUser.mockImplementation(async (userId: string) => {
      if (userId === ACCOUNT_A) await new Promise<void>((resolve) => { finishFind = resolve })
      return realFind(userId)
    })
    await signedIn(ACCOUNT_A)
    await waitFor(() => expect(finishFind).toBeTypeOf('function'))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    const snapshotBefore = base.snapshot()
    const loads = memoryCloud.cloud.loadCloudState.mock.calls.length
    await act(async () => { finishFind!() })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    // A's stopped controller drops the late result: no install and no write.
    // (The production adapter aborts on unmount; this double lets the read
    // finish, and it may only touch A's own tree.)
    expect(memoryCloud.cloud.loadCloudState.mock.calls.slice(loads).every(([treeId]) => treeId === `tree-${ACCOUNT_A}`)).toBe(true)
    expect(memoryCloud.cloud.createCloudState).not.toHaveBeenCalled()
    expect(base.snapshot()).toEqual(snapshotBefore)
    await expectNoForeignData('B')
  })

  it('V08: A\'s late save and leaf-lifecycle focus after a switch to B never touch B', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    armSpies()
    let finishSave: (() => void) | undefined
    memoryCloud.cloud.updateCloudState.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => { finishSave = resolve })
      throw new Error('late')
    })
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(finishSave).toBeTypeOf('function'))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    const bScope = base.keysWithPrefix(accountPrefix(ACCOUNT_B))
    const aScope = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    const bUpdates = memoryCloud.cloud.updateCloudState.mock.calls.filter(([treeId]) => treeId === `tree-${ACCOUNT_B}`).length
    await act(async () => { finishSave!() })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    // B's own lifecycle may reconcile B on focus; A's stopped lifecycle must not run.
    const bBeforeFocus = base.keysWithPrefix(accountPrefix(ACCOUNT_B))
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(bBeforeFocus).toEqual(bScope)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(aScope)
    expect(memoryCloud.cloud.updateCloudState.mock.calls.filter(([treeId]) => treeId === `tree-${ACCOUNT_B}`).length).toBe(bUpdates)
    expect(memoryCloud.cloud.updateCloudState.mock.calls.every(([treeId, state]) => treeId === `tree-${ACCOUNT_A}` ? !JSON.stringify(state).includes('SENTINEL-B') : !JSON.stringify(state).includes('SENTINEL-A'))).toBe(true)
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()
    await expectNoForeignData('B')
  })

  it('V09/V10: only this scope\'s keys or a full clear pause the tab; other scopes, guest and legacy writes are ignored', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    const view = await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    // A baseline-version tab writes legacy data; another scope and guest change.
    base.values.set(STORAGE_KEY, withState('L', (state) => { state.childProfile.displayName = 'SENTINEL-L-child' }))
    legacyBefore = base.legacyKeys()
    for (const key of [STORAGE_KEY, CLOUD_CACHE_OWNER_KEY, CREATURE_POSITIONS_STORAGE_KEY, `${accountPrefix(ACCOUNT_B)}${STORAGE_KEY}`, `${guestPrefix()}${STORAGE_KEY}`]) {
      await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key })) })
    }
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()
    await expectNoForeignData('A')
    // A position write in this scope pauses with a safety copy inside A's scope only.
    const keysBefore = new Set(base.values.keys())
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: accountPrefix(ACCOUNT_A) + CREATURE_POSITIONS_STORAGE_KEY })) })
    expect(screen.getByRole('alert').textContent).toContain('changed in another tab')
    const added = [...base.values.keys()].filter((key) => !keysBefore.has(key))
    expect(added.length).toBeGreaterThan(0)
    expect(added.every((key) => key.startsWith(accountPrefix(ACCOUNT_A)))).toBe(true)
    view.unmount()
    // A null-key clear also pauses.
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: null })) })
    expect(screen.getByRole('alert').textContent).toContain('changed in another tab')
    expectLegacyIntact()
  })

  it('V11 (D5): unsynced logout asks first; cancel keeps the session; confirm keeps edits in A\'s scope only', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    armSpies()
    memoryCloud.cloud.updateCloudState.mockRejectedValue(new Error('offline'))
    await signedIn(ACCOUNT_A)
    await screen.findByRole('button', { name: 'Retry cloud save' })
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(window.confirm).toHaveBeenCalledWith(UNSYNCED_LOGOUT_MESSAGE)
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', APP_HEADING)).toBeTruthy()
    const unsynced = base.values.get(snapshotKey(ACCOUNT_A))!
    expect(JSON.parse(unsynced)).not.toEqual(memoryCloud.stateFor(ACCOUNT_A))
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(base.values.get(snapshotKey(ACCOUNT_A))).toBe(unsynced)
    // B never sees A's unsynced edits.
    memoryCloud.cloud.updateCloudState.mockReset()
    memoryCloud.cloud.updateCloudState.mockImplementation(async (treeId, state, expected) => ({ music_tree_id: treeId, schema_version: 1, state, updated_at: new Date(Date.parse(expected) + 1000).toISOString() }))
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await screen.findByRole('heading', APP_HEADING)
    await expectNoForeignData('B')
    // A's next sign-in runs the existing cloud-authoritative path; the edits stay in A's scope.
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await screen.findByRole('heading', APP_HEADING)
    const aValues = [...base.keysWithPrefix(accountPrefix(ACCOUNT_A)).values()]
    expect(aValues).toContain(unsynced)
    for (const value of base.keysWithPrefix(accountPrefix(ACCOUNT_B)).values()) expect(value).not.toBe(unsynced)
    expectLegacyIntact()
  })

  it('V11: a saved account logs out without a prompt', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    expect(window.confirm).not.toHaveBeenCalled()
  })

  async function savedSession() {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    seedContext(base, 'G', { kind: 'guest' })
    // A different earlier local state becomes a safety copy; positions exist only here.
    base.values.set(snapshotKey(ACCOUNT_A), withState('A', (state) => { state.childProfile.displayName = 'EARLIER-LOCAL' }))
    base.values.set(accountPrefix(ACCOUNT_A) + CREATURE_POSITIONS_STORAGE_KEY, '{}')
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    expect(base.values.has(snapshotKey(ACCOUNT_A))).toBe(true)
    base.removeItem.mockClear()
    return new Map(base.values)
  }

  it('logout removes only the confirmed copy; safety copies, positions, marker and other scopes stay; the next sign-in restores the tree', async () => {
    const before = await savedSession()
    const cloudState = memoryCloud.stateFor(ACCOUNT_A)
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    await waitFor(() => expect(base.values.has(snapshotKey(ACCOUNT_A))).toBe(false))
    expect(base.removeItem.mock.calls).toEqual([[snapshotKey(ACCOUNT_A)]])
    before.delete(snapshotKey(ACCOUNT_A))
    expect(new Map(base.values)).toEqual(before)
    expect([...before.keys()].some((key) => key.startsWith(accountPrefix(ACCOUNT_A) + SAFETY_COPY_PREFIX))).toBe(true)
    expect(before.has(markerKey(ACCOUNT_A))).toBe(true)
    const copies = [...before.keys()].filter((key) => key.includes(SAFETY_COPY_PREFIX)).length
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await screen.findByRole('heading', APP_HEADING)
    expect(document.body.innerHTML).toContain(sentinel('A', 'child'))
    expect(memoryCloud.stateFor(ACCOUNT_A)).toEqual(cloudState)
    expect([...base.values.keys()].filter((key) => key.includes(SAFETY_COPY_PREFIX))).toHaveLength(copies)
    expectLegacyIntact()
  })

  it('a failed logout removes nothing', async () => {
    const before = await savedSession()
    auth.signOut.mockResolvedValueOnce({ error: { message: 'network error' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Could not log out')
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(new Map(base.values)).toEqual(before)
  })

  it.each([
    ['before the logout (another tab, event not delivered yet)', false],
    ['while the logout is running', true],
  ])('a copy changed %s is kept', async (_name, during) => {
    await savedSession()
    const newer = withState('A', (state) => { state.childProfile.displayName = 'UNSAVED-EDIT' })
    const change = () => base.values.set(snapshotKey(ACCOUNT_A), newer)
    if (!during) change()
    auth.signOut.mockImplementationOnce(async () => { if (during) change(); for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    expect(base.values.get(snapshotKey(ACCOUNT_A))).toBe(newer)
    expect(base.removeItem).not.toHaveBeenCalled()
  })

  it.each([
    ['names another account before the logout', false, 'other'],
    ['names another account while the logout is running', true, 'other'],
    ['cannot be read before the logout', false, 'unreadable'],
    ['cannot be read while the logout is running', true, 'unreadable'],
  ])('an owner marker that %s: logout works and nothing is changed or deleted', async (_name, during, kind) => {
    const before = await savedSession()
    const read = base.getItem.getMockImplementation()!
    const breakMarker = () => {
      if (kind === 'other') { base.values.set(markerKey(ACCOUNT_A), ACCOUNT_B); before.set(markerKey(ACCOUNT_A), ACCOUNT_B) }
      else base.getItem.mockImplementation((key: string) => { if (key === markerKey(ACCOUNT_A)) throw new Error('unreadable'); return read(key) })
    }
    if (!during) breakMarker()
    base.setItem.mockClear()
    auth.signOut.mockImplementationOnce(async () => { if (during) breakMarker(); for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(new Map(base.values)).toEqual(before)
  })

  it('a session that ends without a logout keeps the copy', async () => {
    const before = await savedSession()
    await emit('SIGNED_OUT', null)
    await screen.findByLabelText('Email')
    expect(new Map(base.values)).toEqual(before)
  })

  it('a storage error while removing the copy does not fail the logout', async () => {
    await savedSession()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    base.removeItem.mockImplementationOnce(() => { throw new Error('blocked') })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    await waitFor(() => expect(warn).toHaveBeenCalledWith('The saved local copy could not be removed.', expect.any(Error)))
    expect(screen.queryByText(/Could not log out/)).toBeNull()
    warn.mockRestore()
  })

  it('V12: offline, retry, then a stale-device conflict keeps archives in A\'s scope only', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    memoryCloud.cloud.updateCloudState.mockRejectedValueOnce(new Error('offline'))
    await signedIn(ACCOUNT_A)
    const retry = await screen.findByRole('button', { name: 'Retry cloud save' })
    memoryCloud.cloud.updateCloudState.mockRejectedValueOnce(new CloudConflictError())
    const keysBefore = new Set(base.values.keys())
    fireEvent.click(retry)
    fireEvent.click(await screen.findByRole('button', { name: 'Reload latest version' }))
    await screen.findByRole('heading', APP_HEADING)
    const added = [...base.values.keys()].filter((key) => !keysBefore.has(key))
    expect(added.some((key) => key.startsWith(accountPrefix(ACCOUNT_A) + SAFETY_COPY_PREFIX))).toBe(true)
    expect(added.every((key) => key.startsWith(accountPrefix(ACCOUNT_A)))).toBe(true)
    expectLegacyIntact()
  })

  it('V13: import validates and confirms; cancel changes nothing; accept replaces only A\'s scope and saves conditionally', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    // A backup A exported earlier from its own tree (same punishment activation).
    fireEvent.click(exportButton('Export complete backup'))
    const backup = JSON.parse((await downloadsText())[0]) as PersistedState
    backup.parentRewards[0].title = `${sentinel('A', 'reward')} RESTORED`
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    const others = base.keysWithPrefix(accountPrefix(ACCOUNT_B))
    const aBefore = base.values.get(snapshotKey(ACCOUNT_A))
    const updates = memoryCloud.cloud.updateCloudState.mock.calls.length
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }) })
    expect(await screen.findByText('Import cancelled. Current data was not changed.')).toBeTruthy()
    expect(base.values.get(snapshotKey(ACCOUNT_A))).toBe(aBefore)
    expect(memoryCloud.cloud.updateCloudState.mock.calls.length).toBe(updates)
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }) })
    expect(await screen.findByText('Backup restored successfully.')).toBeTruthy()
    await waitFor(() => expect(memoryCloud.stateFor(ACCOUNT_A)!.parentRewards[0].title).toContain('RESTORED'))
    expect(memoryCloud.stateFor(ACCOUNT_A)!.practiceRecords.map((record) => record.id)).toEqual(backup.practiceRecords.map((record) => record.id))
    expect(base.values.get(snapshotKey(ACCOUNT_A))).toContain('RESTORED')
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_B))).toEqual(others)
    expectLegacyIntact()
  })

  // §3.3a end to end: after "Create a new Music Tree" the existing App lifecycle
  // auto-activates an empty ledger; the unused-tree exemption lets the explicit,
  // confirmed import replace it with the backup's own activation and history.
  it('V13 (§3.3a): empty cloud -> Create a new Music Tree -> import a baseline backup restores IDs and history and saves conditionally', async () => {
    setup()
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
    armSpies()
    const others = base.keysWithPrefix(accountPrefix(ACCOUNT_B))
    // A baseline-format file exported before rollout (snapshot version 1).
    const original = JSON.parse(populatedSnapshot('A')) as PersistedState
    const file = new File([populatedSnapshot('A')], 'baseline-backup.json', { type: 'application/json' })
    await signedIn(ACCOUNT_A)
    fireEvent.click(await screen.findByRole('button', { name: 'Create a new Music Tree' }))
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    expect(memoryCloud.cloud.createCloudState).toHaveBeenCalledTimes(1)
    const autoLedger = memoryCloud.stateFor(ACCOUNT_A)!.leafPunishment!
    expect(autoLedger.activatedAt).not.toBe(original.leafPunishment!.activatedAt)
    const revisionBefore = memoryCloud.states.get(`tree-${ACCOUNT_A}`)!.updated_at
    const updates = memoryCloud.cloud.updateCloudState.mock.calls.length
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }) })
    expect(window.confirm).toHaveBeenCalledWith('Replace all current Music Tree data with this backup? This cannot be undone.')
    await waitFor(() => expect(document.querySelector('.data-tool-message')?.textContent).toBe('Backup restored successfully.'))
    await waitFor(() => expect(memoryCloud.states.get(`tree-${ACCOUNT_A}`)!.updated_at).not.toBe(revisionBefore))
    // Conditional cloud save: the first update after the import names the revision it replaced.
    expect(memoryCloud.cloud.updateCloudState.mock.calls[updates][2]).toBe(revisionBefore)
    const saved = memoryCloud.stateFor(ACCOUNT_A)!
    const ids = (items: { id: string }[]) => items.map((item) => item.id).sort()
    expect(ids(saved.practiceRecords)).toEqual(ids(original.practiceRecords))
    expect(ids(saved.leafGrowthEvents)).toEqual(ids(original.leafGrowthEvents))
    expect(ids(saved.parentRewards)).toEqual(ids(original.parentRewards))
    expect(ids(saved.vacationPeriods)).toEqual(ids(original.vacationPeriods))
    expect(saved.childProfile).toEqual(original.childProfile)
    expect(saved.leafPunishment!.activatedAt).toBe(original.leafPunishment!.activatedAt)
    expect(saved.leafPunishment!.startDate).toBe(original.leafPunishment!.startDate)
    for (const event of original.leafPunishment!.events) expect(saved.leafPunishment!.events.map((item) => item.id)).toContain(event.id)
    expect(base.values.get(snapshotKey(ACCOUNT_A))).toContain(sentinel('A', 'reward'))
    expect(document.body.innerHTML).toContain(sentinel('A', 'reward'))
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_B))).toEqual(others)
    await expectNoForeignData('A')
    expectLegacyIntact()
  })

  it('V13 negative: a tree with history still refuses a backup from another lineage, changing nothing', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    armSpies()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
    const cloudBefore = JSON.stringify(memoryCloud.stateFor(ACCOUNT_A))
    const scopeBefore = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    // Fixtures A and B share one activation instant; build a genuinely different lineage.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-08-01T12:00:00Z'))
    const otherTree = createLocalRepository(createMemoryStorage(), 'UTC')
    otherTree.updateChildProfile({ displayName: sentinel('B', 'child'), avatarId: 'ice_princess' })
    otherTree.grantParentReward(sentinel('B', 'reward'), 'apple')
    otherTree.activateLeafPunishment()
    vi.useRealTimers()
    expect(otherTree.getLeafPunishmentLedger()!.activatedAt).not.toBe(memoryCloud.stateFor(ACCOUNT_A)!.leafPunishment!.activatedAt)
    const file = new File([otherTree.exportBackupJson()], 'other-lineage.json', { type: 'application/json' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }) })
    await waitFor(() => expect(document.querySelector('.data-tool-message')?.textContent).toContain('would replace the existing leaf punishment activation'))
    expect(JSON.stringify(memoryCloud.stateFor(ACCOUNT_A))).toBe(cloudBefore)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(scopeBefore)
    expect(document.body.innerHTML).not.toContain(sentinel('B', 'reward'))
  })

  it('V14: a quota failure during first hydration shows the error phase; retry succeeds once space is available', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
    armSpies()
    const others = base.keysWithPrefix(accountPrefix(ACCOUNT_B))
    base.failWritesWhen((key) => key.startsWith(accountPrefix(ACCOUNT_A)))
    await signedIn(ACCOUNT_A)
    expect((await screen.findByRole('alert')).textContent).toContain('Browser storage is unavailable')
    await expectNoForeignData('A')
    base.failWritesWhen(null)
    fireEvent.click(screen.getByRole('button', { name: 'Retry cloud load' }))
    await screen.findByRole('heading', APP_HEADING)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_B))).toEqual(others)
    await expectNoForeignData('A')
    expectLegacyIntact()
  })
})

describe('V15 safe hold and V17 recovery precedence', () => {
  it('V15: with the hold on only the static notice renders, with no repository and zero app storage mutations', async () => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') } })
    const unsyncedA = withState('A', (state) => { state.parentRewards[0].title = `${sentinel('A', 'reward')} UNSYNCED` })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    base.values.set(snapshotKey(ACCOUNT_A), unsyncedA)
    seedContext(base, 'B', { kind: 'account', userId: ACCOUNT_B })
    env.flags.safeHold = true
    const before = base.snapshot()
    armSpies()
    await signedIn(ACCOUNT_A)
    expect((await screen.findByRole('alert')).textContent).toContain('temporarily unavailable')
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Log out'])
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByLabelText('Email')
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await screen.findByText(/temporarily unavailable/)
    expect(createLocalRepository).not.toHaveBeenCalled()
    expect(createCloudSync).not.toHaveBeenCalled()
    expect(createCloudMusicTreeRepository).not.toHaveBeenCalled()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(base.removeItem).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    expect(base.snapshot()).toEqual(before)
    cleanup()
    // Roll-forward: a corrected build reads each account's retained scope again.
    env.flags.safeHold = false
    await signedIn(ACCOUNT_A)
    await screen.findByRole('heading', APP_HEADING)
    await expectNoForeignData('A')
    expect([...base.keysWithPrefix(accountPrefix(ACCOUNT_A)).values()]).toContain(unsyncedA)
    cleanup()
    await signedIn(ACCOUNT_B)
    await screen.findByRole('heading', APP_HEADING)
    await expectNoForeignData('B')
    for (const value of base.keysWithPrefix(accountPrefix(ACCOUNT_B)).values()) expect(value).not.toContain('UNSYNCED')
    expectLegacyIntact()
  })

  it.each([false, true])('V17: a recovery callback shows the recovery UI first with no data mount (hold %s)', async (hold) => {
    setup({ cloud: { [ACCOUNT_A]: populatedSnapshot('A') } })
    seedContext(base, 'A', { kind: 'account', userId: ACCOUNT_A })
    env.flags.safeHold = hold
    const before = base.snapshot()
    armSpies()
    window.history.replaceState(null, '', '/?auth=recovery')
    await signedIn(ACCOUNT_A)
    await emit('PASSWORD_RECOVERY', sessionFor(ACCOUNT_A))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(createLocalRepository).not.toHaveBeenCalled()
    expect(createCloudSync).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', APP_HEADING)).toBeNull()
    expect(document.body.innerHTML).not.toMatch(/SENTINEL-/)
    expect(base.snapshot()).toEqual(before)
  })
})
