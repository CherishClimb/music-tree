// @vitest-environment jsdom
// M1.1 context isolation through RepositoryProvider and the scoped storage
// adapter, with populated synthetic A/B/guest/tutorial contexts and legacy
// bundle L. Guest and tutorial are synthetic contexts only (stage 1.1s): there
// is no guest or tutorial entry, UI or clock in M1.1.
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MusicTreeApp from '../App'
import { RepositoryProvider } from './RepositoryProvider'
import { createLocalRepository, CREATURE_POSITIONS_STORAGE_KEY, STORAGE_KEY, type PersistedState } from './localRepository'
import { createCloudSync } from './cloudSync'
import { CloudConflictError } from './cloudMusicTreeRepository'
import { CLOUD_CACHE_OWNER_KEY, isRelevantExternalChange, SAFETY_COPY_PREFIX } from './cloudLocalCache'
import { createMemoryStorage, createScopedStorage, type StorageLike } from '../storage/scopedStorage'
import {
  ACCOUNT_A, ACCOUNT_B, accountPrefix, createMemoryCloud, createRecordingStorage, foreignSentinels, guestPrefix,
  populatedSnapshot, positionsJson, seedContext, seedLegacy, sentinel, type Label, type RecordingStorage,
} from '../test/fixtures/populatedContexts'

const A = { kind: 'account', userId: ACCOUNT_A } as const
const B = { kind: 'account', userId: ACCOUNT_B } as const
const G = { kind: 'guest' } as const

let base: RecordingStorage
let legacy: Map<string, string>
function populatedBrowser(variant: Parameters<typeof seedLegacy>[1] = 'L-A') {
  base = createRecordingStorage()
  seedLegacy(base, variant)
  seedContext(base, 'A', A)
  seedContext(base, 'B', B)
  seedContext(base, 'G', G, null)
  legacy = base.legacyKeys()
  base.setItem.mockClear(); base.removeItem.mockClear()
  return base
}
const expectLegacyIntact = () => expect(base.legacyKeys()).toEqual(legacy)
const renderContext = (storage: StorageLike, key: string) => render(<RepositoryProvider key={key} storage={storage}><MusicTreeApp /></RepositoryProvider>)
const expectOnly = (own: Label | null) => {
  const markup = document.body.innerHTML
  for (const value of foreignSentinels(own)) expect(markup).not.toContain(value)
}

beforeEach(() => { for (const label of ['A', 'B', 'G', 'L'] as const) populatedSnapshot(label) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('per-context repositories (M1.1 §4.3, §4.4 #2-#4)', () => {
  it('V04/D4: every account scope starts with its own positions; A and legacy positions are not read or changed', () => {
    populatedBrowser('L-pos')
    const aPositions = base.values.get(accountPrefix(ACCOUNT_A) + CREATURE_POSITIONS_STORAGE_KEY)
    const fresh = createRecordingStorage()
    fresh.values.set(CREATURE_POSITIONS_STORAGE_KEY, positionsJson('A'))
    const freshB = createLocalRepository(createScopedStorage(fresh, B))
    expect(freshB.getCreaturePositions()).toEqual({})
    const b = createLocalRepository(createScopedStorage(base, B))
    expect(b.getCreaturePositions()).toEqual(JSON.parse(positionsJson('B')))
    b.saveCreaturePosition('bellwing-bird', { x: 0.9, y: 0.1 })
    expect(base.values.get(accountPrefix(ACCOUNT_A) + CREATURE_POSITIONS_STORAGE_KEY)).toBe(aPositions)
    expect(JSON.parse(base.values.get(accountPrefix(ACCOUNT_B) + CREATURE_POSITIONS_STORAGE_KEY)!)).toEqual({ 'bellwing-bird': { x: 0.9, y: 0.1 } })
    expectLegacyIntact()
  })

  it('V05: A and B hydration, edits, import, conflict reload and logout leave every legacy key byte-identical; L-A grants A nothing', async () => {
    populatedBrowser('L-A')
    const { cloud, stateFor } = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A'), [ACCOUNT_B]: populatedSnapshot('B') })
    for (const [context, label] of [[A, 'A'], [B, 'B']] as const) {
      const scope = createScopedStorage(base, context)
      const repository = createLocalRepository(scope, 'UTC')
      const onOwnershipContradiction = vi.fn()
      const sync = createCloudSync({ cloud, repository, storage: scope, userId: context.userId, onChange: vi.fn(), onOwnershipContradiction })
      await sync.start()
      expect(sync.getView().phase).toBe('ready')
      repository.updateChildProfile({ displayName: sentinel(label, 'child'), avatarId: 'rescue_puppy' })
      repository.restoreBackupJson(repository.exportBackupJson())
      await vi.waitFor(() => expect(sync.getView().saveStatus).toBe('saved'))
      cloud.updateCloudState.mockRejectedValueOnce(new CloudConflictError())
      repository.updateChildProfile({ displayName: sentinel(label, 'child'), avatarId: 'ice_princess' })
      await vi.waitFor(() => expect(sync.getView().phase).toBe('conflict'))
      await sync.reloadLatest()
      expect(sync.getView().phase).toBe('ready')
      sync.stop()
      expect(onOwnershipContradiction).not.toHaveBeenCalled()
      const exported = repository.exportBackupJson()
      for (const leak of foreignSentinels(label)) expect(exported).not.toContain(leak)
      expect(JSON.stringify(stateFor(context.userId))).not.toContain('SENTINEL-L')
    }
    expectLegacyIntact()
    expect(base.setItem.mock.calls.every(([key]) => key.startsWith('music-tree:v2:account:'))).toBe(true)
    expect(base.removeItem).not.toHaveBeenCalled()
  })

  it('V06: a stale legacy pair (L-stale) is invisible to both accounts', () => {
    populatedBrowser('L-stale')
    for (const [context, label] of [[A, 'A'], [B, 'B']] as const) {
      const exported = createLocalRepository(createScopedStorage(base, context)).exportBackupJson()
      expect(exported).toContain(sentinel(label, 'child'))
      for (const leak of foreignSentinels(label)) expect(exported).not.toContain(leak)
    }
    expectLegacyIntact()
  })

  it('V16: synthetic guest and tutorial contexts start Fresh, write only to the guest prefix or memory, and never construct a cloud repository', () => {
    populatedBrowser()
    // Remove the seeded guest tree: a first guest visit is Fresh.
    for (const key of base.keysWithPrefix(guestPrefix()).keys()) base.values.delete(key)
    const others = new Map([...base.values].filter(([key]) => !key.startsWith(guestPrefix())))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const guestView = renderContext(createScopedStorage(base, G), 'guest')
    expectOnly(null)
    const guestState = JSON.parse(base.values.get(guestPrefix() + STORAGE_KEY)!) as PersistedState
    expect(guestState.childProfile.displayName).toBe('Lucy')
    expect(guestState.practiceRecords).toEqual([])
    expect(guestState.parentRewards).toEqual([])
    expect(base.setItem.mock.calls.length).toBeGreaterThan(0)
    expect(base.setItem.mock.calls.every(([key]) => key.startsWith(guestPrefix()))).toBe(true)
    guestView.unmount()
    // Tutorial: memory storage only, zero browser storage mutations.
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    const clear = vi.spyOn(Storage.prototype, 'clear')
    base.setItem.mockClear()
    const tutorialView = renderContext(createMemoryStorage(), 'tutorial')
    expectOnly(null)
    tutorialView.unmount()
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(clear).not.toHaveBeenCalled()
    expect(base.setItem).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(new Map([...base.values].filter(([key]) => !key.startsWith(guestPrefix())))).toEqual(others)
  })

  it('V16: an A <-> guest remount shows only the current context', () => {
    populatedBrowser()
    let view = renderContext(createScopedStorage(base, A), 'account-a')
    expect(document.body.innerHTML).toContain(sentinel('A', 'reward'))
    expectOnly('A')
    view.unmount()
    view = renderContext(createScopedStorage(base, G), 'guest')
    expect(document.body.innerHTML).toContain(sentinel('G', 'reward'))
    expectOnly('G')
    view.unmount()
    renderContext(createScopedStorage(base, A), 'account-a')
    expectOnly('A')
    expectLegacyIntact()
  })

  it('V19: snapshot version, export bytes and IDs are unchanged by scoping and hydration', async () => {
    const snapshot = populatedSnapshot('A')
    const plain = createMemoryStorage()
    plain.setItem(STORAGE_KEY, snapshot)
    const scope = createScopedStorage(createRecordingStorage(), A)
    scope.setItem(STORAGE_KEY, snapshot)
    const baselineExport = createLocalRepository(plain, 'UTC').exportBackupJson()
    const scopedRepository = createLocalRepository(scope, 'UTC')
    expect(scopedRepository.exportBackupJson()).toBe(baselineExport)
    expect((JSON.parse(baselineExport) as PersistedState).version).toBe(1)
    // A backup exported before rollout imports unchanged into a scope.
    const target = createLocalRepository(createScopedStorage(createRecordingStorage(), B), 'UTC')
    target.restoreBackupJson(snapshot)
    const original = JSON.parse(snapshot) as PersistedState
    expect(target.getPracticeRecords().map((record) => record.id).sort()).toEqual(original.practiceRecords.map((record) => record.id).sort())
    expect(target.getParentRewards().map((reward) => reward.id)).toEqual(original.parentRewards.map((reward) => reward.id))
    // Cloud hydration keeps tree, record and schema identity.
    const { cloud, states } = createMemoryCloud({ [ACCOUNT_A]: snapshot })
    const hydrateScope = createScopedStorage(createRecordingStorage(), A)
    const repository = createLocalRepository(hydrateScope, 'UTC')
    const sync = createCloudSync({ cloud, repository, storage: hydrateScope, userId: ACCOUNT_A, onChange: vi.fn(), onOwnershipContradiction: vi.fn() })
    await sync.start()
    expect(states.get(`tree-${ACCOUNT_A}`)!.schema_version).toBe(1)
    expect(states.get(`tree-${ACCOUNT_A}`)!.music_tree_id).toBe(`tree-${ACCOUNT_A}`)
    expect(repository.getPracticeRecords().map((record) => record.id).sort()).toEqual(original.practiceRecords.map((record) => record.id).sort())
    sync.stop()
  })

  it('Fresh-State safety-copy skip: the first sign-in on a device creates no pointless previous copy', async () => {
    const { cloud } = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A') })
    const browser = createRecordingStorage()
    const scope = createScopedStorage(browser, A)
    const repository = createLocalRepository(scope, 'UTC')
    const sync = createCloudSync({ cloud, repository, storage: scope, userId: ACCOUNT_A, onChange: vi.fn(), onOwnershipContradiction: vi.fn() })
    await sync.start()
    expect(sync.getView()).toMatchObject({ phase: 'ready', safetyCopy: null })
    expect([...browser.values.keys()].some((key) => key.includes('cloud-safety'))).toBe(false)
    sync.stop()
    // A meaningful differing local tree is still archived before cloud replaces it.
    const populated = createRecordingStorage()
    const ownScope = createScopedStorage(populated, A)
    ownScope.setItem(STORAGE_KEY, populatedSnapshot('A').replace(sentinel('A', 'child'), `${sentinel('A', 'child')} LOCAL`))
    const local = createLocalRepository(ownScope, 'UTC')
    const second = createCloudSync({ cloud, repository: local, storage: ownScope, userId: ACCOUNT_A, onChange: vi.fn(), onOwnershipContradiction: vi.fn() })
    await second.start()
    expect(second.getView().safetyCopy).toContain('LOCAL')
    second.stop()
  })
})

// V13 (review-1 [P1]): the unused-tree exemption applies only to an explicit
// import onto a tree with nothing to protect, from a backup with its own ledger.
describe('V13 restore guard: unused-tree exemption and retained protections', () => {
  function unusedActivatedTree(at = '2026-10-01T12:00:00Z') {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(at))
    const storage = createRecordingStorage()
    const repository = createLocalRepository(createScopedStorage(storage, A), 'UTC')
    repository.activateLeafPunishment()
    return { storage, repository }
  }
  afterEach(() => { vi.useRealTimers() })

  it('allows an explicit import with its own ledger onto an unused, freshly activated tree', () => {
    const { repository } = unusedActivatedTree()
    const original = JSON.parse(populatedSnapshot('A')) as PersistedState
    repository.restoreBackupJson(populatedSnapshot('A'))
    expect(repository.getLeafPunishmentLedger()).toEqual(original.leafPunishment)
    expect(repository.getPracticeRecords().map((record) => record.id).sort()).toEqual(original.practiceRecords.map((record) => record.id).sort())
  })

  it('refuses when the tree has any history (practice) and leaves it unchanged', () => {
    const { repository } = unusedActivatedTree()
    repository.savePracticeRecord({ date: '2026-10-01', minutes: 10, quality: 'normal', achievements: [], customAchievement: '', improvement: 'none', parentNote: '' })
    const before = repository.exportBackupJson()
    expect(() => repository.restoreBackupJson(populatedSnapshot('A'))).toThrow(/activation/)
    expect(repository.exportBackupJson()).toBe(before)
  })

  it('refuses when the current ledger has assessed punishment, even with no other history', () => {
    const { repository } = unusedActivatedTree()
    vi.setSystemTime(new Date('2026-10-08T12:00:00Z'))
    repository.reconcileLeafPunishment()
    expect(repository.getLeafPunishmentLedger()!.events.length).toBeGreaterThan(0)
    const before = repository.exportBackupJson()
    expect(() => repository.restoreBackupJson(populatedSnapshot('A'))).toThrow(/activation/)
    expect(repository.exportBackupJson()).toBe(before)
  })

  it('refuses a backup without its own ledger onto an activated tree', () => {
    const { repository } = unusedActivatedTree()
    const withoutLedger = JSON.parse(populatedSnapshot('A')) as PersistedState
    withoutLedger.leafPunishment = null
    expect(() => repository.restoreBackupJson(JSON.stringify(withoutLedger))).toThrow(/activation/)
  })

  it('keeps the full guard for cloud hydration and reload of an unused tree', () => {
    const { storage, repository } = unusedActivatedTree()
    const before = repository.exportBackupJson()
    expect(() => repository.loadSnapshot(populatedSnapshot('A'))).toThrow(/activation/)
    storage.values.set(accountPrefix(ACCOUNT_A) + STORAGE_KEY, populatedSnapshot('A'))
    expect(() => repository.reload()).toThrow(/activation/)
    expect(repository.exportBackupJson()).toBe(before)
  })
})

// V09 (review-1 [P1]): two same-account tabs sharing one browser storage. Each
// write by one tab queues a storage event for the other tab only (as browsers
// do, and only when the value changes). Delivery uses the same relevance filter
// as CloudGate. The queue must drain within a small bound.
describe('V09 two same-account tabs: bounded cross-tab preservation', () => {
  type Tab = 'one' | 'two'
  function twoTabs() {
    const values = new Map<string, string>()
    const queues: Record<Tab, (string | null)[]> = { one: [], two: [] }
    const opened = new Set<Tab>()
    let writes = 0
    const other = (tab: Tab): Tab => tab === 'one' ? 'two' : 'one'
    const notify = (tab: Tab, key: string | null) => { if (opened.has(other(tab))) queues[other(tab)].push(key) }
    const storageFor = (tab: Tab): StorageLike => ({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => { writes += 1; if (values.get(key) !== value) { values.set(key, value); notify(tab, key) } },
      removeItem: (key) => { writes += 1; if (values.delete(key)) notify(tab, key) },
    })
    const { cloud } = createMemoryCloud({ [ACCOUNT_A]: populatedSnapshot('A') })
    const tabs = {} as Record<Tab, { scope: ReturnType<typeof createScopedStorage>; repository: ReturnType<typeof createLocalRepository>; sync: ReturnType<typeof createCloudSync>; contradiction: ReturnType<typeof vi.fn> }>
    const open = async (tab: Tab) => {
      opened.add(tab)
      const scope = createScopedStorage(storageFor(tab), A)
      const repository = createLocalRepository(scope, 'UTC')
      const contradiction = vi.fn()
      const sync = createCloudSync({ cloud, repository, storage: scope, userId: ACCOUNT_A, onChange: vi.fn(), onOwnershipContradiction: contradiction })
      tabs[tab] = { scope, repository, sync, contradiction }
      await sync.start()
    }
    // Deliver queued events alternately until both queues are empty.
    const drain = (limit = 100) => {
      let delivered = 0
      while ((queues.one.length || queues.two.length) && delivered < limit) {
        for (const tab of ['one', 'two'] as const) {
          const key = queues[tab].shift()
          if (key === undefined) continue
          delivered += 1
          if (isRelevantExternalChange(tabs[tab].scope, key)) tabs[tab].sync.pauseForExternalChange({ storageCleared: key === null })
        }
      }
      return delivered
    }
    const safetyCopies = () => [...values].filter(([key]) => key.startsWith(accountPrefix(ACCOUNT_A) + SAFETY_COPY_PREFIX)).map(([, value]) => value)
    return { values, queues, tabs, open, drain, cloud, safetyCopies, writes: () => writes, clearAll: (by: Tab) => { values.clear(); notify(by, null) } }
  }
  const edit = (repository: ReturnType<typeof createLocalRepository>, note: string) =>
    repository.grantParentReward(note, 'apple')

  it('treats only this scope\'s data keys and a full clear as external changes', () => {
    const scope = createScopedStorage(createMemoryStorage(), A)
    const own = (key: string) => accountPrefix(ACCOUNT_A) + key
    for (const key of [STORAGE_KEY, CREATURE_POSITIONS_STORAGE_KEY, CLOUD_CACHE_OWNER_KEY, `${STORAGE_KEY}:invalid:1`]) expect(isRelevantExternalChange(scope, own(key)), key).toBe(true)
    expect(isRelevantExternalChange(scope, null)).toBe(true)
    for (const key of [own(`${SAFETY_COPY_PREFIX}x`), own('music-tree:cloud-safety-latest:v1'), accountPrefix(ACCOUNT_B) + STORAGE_KEY, guestPrefix() + STORAGE_KEY, STORAGE_KEY, CLOUD_CACHE_OWNER_KEY]) {
      expect(isRelevantExternalChange(scope, key), key).toBe(false)
    }
  })

  it('a ready tab is not paused by the other tab\'s safety-copy bookkeeping', async () => {
    const h = twoTabs()
    await h.open('one')
    await h.open('two')
    h.drain()
    await h.tabs.one.sync.reloadLatest()
    h.drain()
    expect(h.tabs.one.sync.getView().phase).toBe('ready')
    h.tabs.two.sync.pauseForExternalChange()
    expect(h.queues.one.length).toBeGreaterThan(0)
    h.drain()
    expect(h.tabs.one.sync.getView().phase).toBe('ready')
  })

  it('pauses each tab once, preserves each tab\'s unsynced copy and drains a finite event queue', async () => {
    const h = twoTabs()
    h.cloud.updateCloudState.mockRejectedValue(new Error('offline'))
    await h.open('one')
    edit(h.tabs.one.repository, 'UNSYNCED-TAB-ONE')
    await h.open('two')
    edit(h.tabs.two.repository, 'UNSYNCED-TAB-TWO')
    // Tab one reloads the latest version, which writes the snapshot and pauses tab two.
    const firstDelivered = h.drain()
    await h.tabs.one.sync.reloadLatest()
    const delivered = firstDelivered + h.drain()
    expect(h.queues.one).toEqual([])
    expect(h.queues.two).toEqual([])
    expect(delivered).toBeLessThan(20)
    const copies = h.safetyCopies()
    // Archive points: tab two's start (existing cloud-authoritative bootstrap),
    // tab one's pause, tab one's reload and tab two's pause. No more.
    expect(copies.some((copy) => copy.includes('UNSYNCED-TAB-ONE'))).toBe(true)
    expect(copies.some((copy) => copy.includes('UNSYNCED-TAB-TWO'))).toBe(true)
    expect(copies.length).toBeLessThanOrEqual(4)
    // Tab one is ready again after its reload: one more relevant change pauses
    // it once (its archive writes are bookkeeping and are filtered by tab two).
    const redeliver = () => { for (const tab of ['one', 'two'] as const) for (const key of [STORAGE_KEY, CREATURE_POSITIONS_STORAGE_KEY, CLOUD_CACHE_OWNER_KEY]) h.queues[tab].push(accountPrefix(ACCOUNT_A) + key) }
    redeliver()
    expect(h.drain()).toBeLessThanOrEqual(8)
    expect(h.tabs.one.sync.getView().phase).toBe('conflict')
    expect(h.tabs.two.sync.getView().phase).toBe('conflict')
    // With both tabs paused, further relevant events must not grow storage.
    const keys = h.values.size
    const writes = h.writes()
    redeliver()
    expect(h.drain()).toBe(6)
    expect(h.values.size).toBe(keys)
    expect(h.writes()).toBe(writes)
    // Each tab can still export its own in-memory copy; nothing was lost.
    expect(h.tabs.two.sync.exportLocal()).toContain('UNSYNCED-TAB-TWO')
    expect(h.tabs.one.contradiction).not.toHaveBeenCalled()
    expect(h.tabs.two.contradiction).not.toHaveBeenCalled()
  })

  it('repeated relevant events for a paused tab archive nothing more (no quota growth)', async () => {
    const h = twoTabs()
    await h.open('one')
    await h.open('two')
    h.drain()
    h.tabs.two.sync.pauseForExternalChange()
    h.drain()
    const keys = h.values.size
    const writes = h.writes()
    for (let index = 0; index < 25; index += 1) h.queues.two.push(accountPrefix(ACCOUNT_A) + STORAGE_KEY)
    h.drain()
    expect(h.values.size).toBe(keys)
    expect(h.writes()).toBe(writes)
  })

  it('a full clear while paused re-preserves this tab\'s copy once', async () => {
    const h = twoTabs()
    h.cloud.updateCloudState.mockRejectedValue(new Error('offline'))
    await h.open('one')
    await h.open('two')
    edit(h.tabs.two.repository, 'UNSYNCED-TAB-TWO')
    h.drain()
    h.tabs.two.sync.pauseForExternalChange()
    h.clearAll('one')
    h.drain()
    expect(h.safetyCopies().filter((copy) => copy.includes('UNSYNCED-TAB-TWO'))).toHaveLength(1)
    expect(h.queues.one).toEqual([])
  })

  it('keeps ownership fail-closed: a foreign marker event stops the paused tab with no writes', async () => {
    const h = twoTabs()
    await h.open('one')
    await h.open('two')
    h.drain()
    h.tabs.two.sync.pauseForExternalChange()
    h.drain()
    h.values.set(accountPrefix(ACCOUNT_A) + CLOUD_CACHE_OWNER_KEY, ACCOUNT_B)
    const before = new Map(h.values)
    const writes = h.writes()
    h.queues.two.push(accountPrefix(ACCOUNT_A) + CLOUD_CACHE_OWNER_KEY)
    h.queues.one.push(accountPrefix(ACCOUNT_A) + CLOUD_CACHE_OWNER_KEY)
    h.drain()
    expect(h.tabs.one.contradiction).toHaveBeenCalledTimes(1)
    expect(h.tabs.two.contradiction).toHaveBeenCalledTimes(1)
    expect(h.writes()).toBe(writes)
    expect(h.values).toEqual(before)
  })
})

describe('RepositoryProvider', () => {
  it('throws outside a provider instead of falling back to a shared repository', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<MusicTreeApp />)).toThrow(/outside its RepositoryProvider/)
  })

  it('creates one repository per mount and a new one after a keyed remount', () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, populatedSnapshot('A'))
    const first = renderContext(storage, 'one')
    expect(document.body.innerHTML).toContain(sentinel('A', 'reward'))
    first.unmount()
    storage.setItem(STORAGE_KEY, populatedSnapshot('B'))
    renderContext(storage, 'two')
    expectOnly('B')
  })
})
