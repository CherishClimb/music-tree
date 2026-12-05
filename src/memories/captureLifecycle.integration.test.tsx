// @vitest-environment jsdom
// MT-E0 capture lifetime through the real keyed entry chains:
// AuthenticatedApp -> AuthGate -> CloudApp -> RepositoryProvider -> CloudGate -> App, and
// AuthenticatedApp -> AuthGate -> GuestEntry -> GuestApp -> RepositoryProvider -> App.
// Only Supabase Auth, the cloud table adapter, browser storage and the App body
// are synthetic: App is replaced by a capture probe that calls the production
// hook. Layout and rasterization are doubles (jsdom has neither). No network,
// account or real data is used.
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { useState } from 'react'
import type { CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { CLOUD_CACHE_OWNER_KEY } from '../data/cloudLocalCache'
import { createLocalRepository, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { AuthenticatedApp } from '../auth/AuthenticatedApp'
import { createMemoryStorage } from '../storage/scopedStorage'
import {
  ACCOUNT_A, ACCOUNT_B, accountPrefix, createMemoryCloud, createRecordingStorage, foreignSentinels, guestPrefix,
  populatedSnapshot, seedContext, seedLegacy, sentinelsOf, type RecordingStorage,
} from '../test/fixtures/populatedContexts'
import { TreeSnapshotCancelledError, type SnapshotImageEnvironment, type TemporaryUrls } from './snapshotImage'
import { SNAPSHOT_LAYOUT_WIDTH } from './snapshotImage'
import { useTreeMemoryCapture, type TreeMemoryCapture } from './treeMemoryCapture'
import { TreeSnapshotContextError, type TreeSnapshotContext } from './treeSnapshot'

type Outcome = { ok: true; value: TreeMemoryCapture } | { ok: false; error: unknown }
const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }))
const env = vi.hoisted(() => ({ base: null as unknown, cloud: null as unknown, flags: { safeHold: false, guestMode: true, tutorial: false } }))
const probe = vi.hoisted(() => ({
  context: null as unknown,
  image: {} as Record<string, unknown>,
  outcomes: [] as Promise<unknown>[],
  repositories: [] as unknown[],
}))
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))
vi.mock('../featureFlags', () => ({ FEATURES: env.flags }))
vi.mock('../storage/scopedStorage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../storage/scopedStorage')>()
  return { ...original, getBrowserStorage: vi.fn(() => env.base) }
})
vi.mock('../data/cloudMusicTreeRepository', async (importOriginal) => {
  const original = await importOriginal<typeof import('../data/cloudMusicTreeRepository')>()
  return { ...original, createCloudMusicTreeRepository: vi.fn(() => env.cloud as CloudMusicTreeRepository) }
})
// The App body is replaced by a probe that uses the production capture hook
// inside the real provider; every entry component above it is unchanged.
vi.mock('../App', async () => {
  const { useTreeMemoryCapture: useCapture } = await import('./treeMemoryCapture')
  const { useRepository } = await import('../data/RepositoryProvider')
  function CaptureProbe() {
    const capture = useCapture(probe.context as TreeSnapshotContext, { imageEnvironment: probe.image as Partial<SnapshotImageEnvironment> })
    probe.repositories.push(useRepository())
    return <main><h1>Capture probe</h1><button type="button" onClick={() => {
      probe.outcomes.push(capture().then((value) => ({ ok: true, value }), (error: unknown) => ({ ok: false, error })))
    }}>Capture tree</button></main>
  }
  return { default: CaptureProbe }
})

configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const ASSET = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='
const sessionFor = (id: string): Session => ({
  access_token: `token-${id}`, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
  user: { id, email: `${id.slice(0, 2)}@example.test`, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
})
let listeners: ((event: AuthChangeEvent, session: Session | null) => void)[] = []
const emit = async (event: AuthChangeEvent, session: Session | null) => { await act(async () => { for (const notify of listeners) notify(event, session) }) }
const PROBE = { name: 'Capture probe' }
const A_CONTEXT: TreeSnapshotContext = { kind: 'account', userId: ACCOUNT_A, status: 'ready' }
const B_CONTEXT: TreeSnapshotContext = { kind: 'account', userId: ACCOUNT_B, status: 'ready' }
const GUEST_CONTEXT: TreeSnapshotContext = { kind: 'guest', status: 'ready' }

let base: RecordingStorage
let memoryCloud: ReturnType<typeof createMemoryCloud>
let pendingRaster: { resolve: (blob: Blob) => void }[]
let holdRaster: boolean

/** A browser with populated A, B, guest and legacy contexts (each with its practice backups). */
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
/** Storage bytes, write/remove calls and cloud writes, for comparing a window of activity. */
const activity = () => ({ bytes: base.snapshot(), writes: base.setItem.mock.calls.length, removes: base.removeItem.mock.calls.length, cloud: cloudWrites() })
const scopes = () => ({ a: base.keysWithPrefix(accountPrefix(ACCOUNT_A)), b: base.keysWithPrefix(accountPrefix(ACCOUNT_B)), guest: base.keysWithPrefix(guestPrefix()), legacy: base.legacyKeys() })
/** Starts one capture through the probe's button; the returned promise settles with its outcome. */
const capture = () => {
  const count = probe.outcomes.length
  fireEvent.click(screen.getByRole('button', { name: 'Capture tree' }))
  expect(probe.outcomes).toHaveLength(count + 1)
  return { outcome: probe.outcomes.at(-1) as Promise<Outcome> }
}
const signedIn = async (userId: string | null) => { auth.getSession.mockResolvedValue({ data: { session: userId ? sessionFor(userId) : null }, error: null }); return render(<AuthenticatedApp />) }
const steadyAccount = async () => {
  await screen.findByRole('heading', PROBE)
  await waitFor(() => expect(screen.queryByText('Saving to cloud...')).toBeNull())
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
}

beforeEach(() => {
  for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label)
  vi.clearAllMocks()
  listeners = []
  env.flags.safeHold = false
  probe.context = null
  probe.outcomes = []
  probe.repositories = []
  pendingRaster = []
  holdRaster = false
  probe.image = {
    loadAsset: async () => ASSET,
    rasterize: (markup: string, _w: number, _h: number, _s: AbortSignal | undefined, urls: TemporaryUrls) => {
      urls.create(new Blob([markup], { type: 'image/svg+xml' }))
      const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })
      if (!holdRaster) return Promise.resolve(png)
      return new Promise<Blob>((resolve) => { pendingRaster.push({ resolve: () => resolve(png) }) })
    },
  }
  window.history.replaceState(null, '', '/')
  auth.onAuthStateChange.mockImplementation((notify) => {
    listeners.push(notify)
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((item) => item !== notify) } } } }
  })
  auth.signOut.mockImplementation(async () => { for (const notify of listeners) notify('SIGNED_OUT', null); return { error: null } })
  let serial = 0
  URL.createObjectURL = vi.fn(() => `blob:e0-${++serial}`)
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-snapshot-scene') || this.matches('svg.music-tree, [data-snapshot-layer="backdrop"]')) return DOMRect.fromRect({ x: 0, y: 0, width: SNAPSHOT_LAYOUT_WIDTH, height: SNAPSHOT_LAYOUT_WIDTH * 460 / 400 })
    return DOMRect.fromRect({ x: 10, y: 10, width: 80, height: 80 })
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/') })

const expectCancelled = (outcome: Outcome) => {
  expect(outcome.ok).toBe(false)
  expect((outcome as { error: unknown }).error).toBeInstanceOf(TreeSnapshotCancelledError)
}
const urlsBalanced = () => expect(vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url).sort()).toEqual(vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value).sort())

describe('account captures (real AuthGate -> CloudApp -> RepositoryProvider -> CloudGate chain)', () => {
  it('delivers A\'s own snapshot and PNG with zero storage or cloud writes; every scope and backup stays byte-identical', async () => {
    setup()
    probe.context = A_CONTEXT
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const before = activity()
    const scopesBefore = scopes()
    const outcome = await capture().outcome
    expect(outcome.ok).toBe(true)
    const { snapshot, png } = (outcome as { value: TreeMemoryCapture }).value
    expect(png.type).toBe('image/png')
    expect(Object.isFrozen(snapshot)).toBe(true)
    const repository = probe.repositories.at(-1) as LocalRepository
    expect(snapshot.leaves.visible).toBe(repository.getLeafState(snapshot.localDate).visibleLeafCount)
    const json = JSON.stringify(snapshot)
    for (const value of [...sentinelsOf('A'), ...foreignSentinels('A'), ACCOUNT_A, ACCOUNT_B]) expect(json).not.toContain(value)
    expect(activity()).toEqual(before)
    expect(scopes()).toEqual(scopesBefore)
    urlsBalanced()
  })

  it('control: the same idle window without a capture also changes nothing (background work is not attributed to capture)', async () => {
    setup()
    probe.context = A_CONTEXT
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const before = activity()
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    expect(activity()).toEqual(before)
  })

  it('logout during rendering cancels the capture and delivers nothing', async () => {
    setup()
    probe.context = A_CONTEXT
    holdRaster = true
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    const before = activity()
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ })
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    expect(activity().cloud).toBe(before.cloud)
    urlsBalanced()
  })

  it('an account switch A -> B discards A\'s late result; B captures only B', async () => {
    setup()
    probe.context = A_CONTEXT
    holdRaster = true
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const aScopeBefore = base.keysWithPrefix(accountPrefix(ACCOUNT_A))
    const lateA = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    const aRepository = probe.repositories.at(-1)
    probe.context = B_CONTEXT
    await emit('SIGNED_IN', sessionFor(ACCOUNT_B))
    await steadyAccount()
    expect(probe.repositories.at(-1)).not.toBe(aRepository)
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await lateA)
    holdRaster = false
    const outcome = await capture().outcome
    expect(outcome.ok).toBe(true)
    const json = JSON.stringify((outcome as { value: TreeMemoryCapture }).value.snapshot)
    for (const value of [...foreignSentinels('B'), ...sentinelsOf('B'), ACCOUNT_A, ACCOUNT_B]) expect(json).not.toContain(value)
    expect(base.keysWithPrefix(accountPrefix(ACCOUNT_A))).toEqual(aScopeBefore)
    urlsBalanced()
  })

  it('an ownership block mid-session unmounts the provider and cancels the capture', async () => {
    setup()
    probe.context = A_CONTEXT
    holdRaster = true
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    const markerKey = accountPrefix(ACCOUNT_A) + CLOUD_CACHE_OWNER_KEY
    base.values.set(markerKey, ACCOUNT_B)
    const corrupted = base.snapshot()
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: markerKey })) })
    expect((await screen.findByRole('alert')).textContent).toContain('looks inconsistent')
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    expect(base.snapshot()).toEqual(corrupted)
    urlsBalanced()
  })

  it('unmounting the whole entry cancels an in-flight capture', async () => {
    setup()
    probe.context = A_CONTEXT
    holdRaster = true
    await signedIn(ACCOUNT_A)
    await steadyAccount()
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    cleanup()
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    urlsBalanced()
  })

  it('the safe hold mounts no provider, so there is nothing to capture', async () => {
    setup()
    env.flags.safeHold = true
    probe.context = A_CONTEXT
    const before = base.snapshot()
    await signedIn(ACCOUNT_A)
    await screen.findByRole('alert')
    expect(screen.queryByRole('heading', PROBE)).toBeNull()
    expect(probe.repositories).toHaveLength(0)
    expect(base.snapshot()).toEqual(before)
  })
})

describe('guest captures (real AuthGate -> GuestEntry -> GuestApp -> RepositoryProvider chain)', () => {
  const openGuest = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Grow my Music Tree|Continue my tree/ }))
    await screen.findByRole('heading', PROBE)
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  }

  it('delivers the guest tree only, with no cloud call and every scope byte-identical', async () => {
    setup()
    probe.context = GUEST_CONTEXT
    await signedIn(null)
    await openGuest()
    const before = activity()
    const scopesBefore = scopes()
    const outcome = await capture().outcome
    expect(outcome.ok).toBe(true)
    const json = JSON.stringify((outcome as { value: TreeMemoryCapture }).value.snapshot)
    for (const value of [...sentinelsOf('G'), ...foreignSentinels('G')]) expect(json).not.toContain(value)
    expect(activity()).toEqual(before)
    expect(scopes()).toEqual(scopesBefore)
    expect(memoryCloud.cloud.findMusicTreeForUser).not.toHaveBeenCalled()
    urlsBalanced()
  })

  it('a cross-tab change that pauses the guest session cancels the capture', async () => {
    setup()
    probe.context = GUEST_CONTEXT
    holdRaster = true
    await signedIn(null)
    await openGuest()
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: guestPrefix() + STORAGE_KEY })) })
    expect(screen.queryByRole('heading', PROBE)).toBeNull()
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    urlsBalanced()
  })

  it('signing in from the guest session discards the guest capture and the account starts clean', async () => {
    setup()
    probe.context = GUEST_CONTEXT
    holdRaster = true
    await signedIn(null)
    await openGuest()
    const guestBefore = base.keysWithPrefix(guestPrefix())
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    probe.context = A_CONTEXT
    await emit('SIGNED_IN', sessionFor(ACCOUNT_A))
    await steadyAccount()
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    expect(base.keysWithPrefix(guestPrefix())).toEqual(guestBefore)
    urlsBalanced()
  })
})

describe('context binding inside one provider', () => {
  function Harness({ repository, initial }: { repository: LocalRepository; initial: TreeSnapshotContext }) {
    const [context, setContext] = useState(initial)
    return <RepositoryProvider repository={repository}><Inner context={context} onPause={() => setContext({ kind: 'guest', status: 'paused' })} /></RepositoryProvider>
  }
  function Inner({ context, onPause }: { context: TreeSnapshotContext; onPause: () => void }) {
    const run = useTreeMemoryCapture(context, { imageEnvironment: probe.image as Partial<SnapshotImageEnvironment> })
    return <><button type="button" onClick={() => { probe.outcomes.push(run().then((value) => ({ ok: true, value }), (error: unknown) => ({ ok: false, error }))) }}>Capture tree</button>
      <button type="button" onClick={onPause}>Pause</button></>
  }
  const memoryRepository = () => { const storage = createMemoryStorage(); storage.setItem(STORAGE_KEY, populatedSnapshot('G')); return createLocalRepository(storage, 'UTC') }

  it('the context becoming ineligible cancels the capture in flight and refuses new ones without reading the source', async () => {
    holdRaster = true
    const repository = memoryRepository()
    render(<Harness repository={repository} initial={GUEST_CONTEXT} />)
    const pending = capture().outcome
    await waitFor(() => expect(pendingRaster).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    pendingRaster[0].resolve(new Blob())
    expectCancelled(await pending)
    const read = vi.spyOn(repository, 'getTreeState')
    const refused = await capture().outcome
    expect(refused.ok).toBe(false)
    expect((refused as { error: unknown }).error).toBeInstanceOf(TreeSnapshotContextError)
    expect(read).not.toHaveBeenCalled()
  })

  it.each<TreeSnapshotContext>([{ kind: 'tutorial' }, { kind: 'welcome-sample' }, { kind: 'guest', status: 'ready', developerPreview: true }, { kind: 'account', userId: ACCOUNT_A, status: 'failed-load' }])(
    'an ineligible %o context never reads the source', async (context) => {
      const repository = memoryRepository()
      const reads = (['getTreeState', 'getChildProfile', 'getLeafState', 'getCreatureCollection'] as const).map((name) => vi.spyOn(repository, name))
      render(<Harness repository={repository} initial={context} />)
      const outcome = await capture().outcome
      expect((outcome as { error: unknown }).error).toBeInstanceOf(TreeSnapshotContextError)
      for (const read of reads) expect(read).not.toHaveBeenCalled()
    })
})
