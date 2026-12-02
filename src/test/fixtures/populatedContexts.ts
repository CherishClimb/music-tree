// Synthetic, test-only fixtures for the M1.1 isolation matrix (plan §7.1).
// No real user data. Every context embeds unique sentinels in the child name,
// a parent note and a reward title so leaks can be detected in the DOM,
// downloads and safety copies.
import { vi } from 'vitest'
import { CloudConflictError, type CloudMusicTree, type CloudMusicTreeRepository, type CloudState } from '../../data/cloudMusicTreeRepository'
import { CLOUD_CACHE_OWNER_KEY, LAST_SAFETY_COPY_KEY, SAFETY_COPY_PREFIX } from '../../data/cloudLocalCache'
import { CREATURE_POSITIONS_STORAGE_KEY, createLocalRepository, STORAGE_KEY, type PersistedState } from '../../data/localRepository'
import { createMemoryStorage, createScopedStorage, scopePrefix, type StorageLike } from '../../storage/scopedStorage'

export const ACCOUNT_A = 'a0a0a0a0-0000-4000-8000-00000000000a'
export const ACCOUNT_B = 'b0b0b0b0-0000-4000-8000-00000000000b'
export const ACCOUNT_V = 'c0c0c0c0-0000-4000-8000-00000000000c'

export type Label = 'A' | 'B' | 'G' | 'L'
export const sentinel = (label: Label, field: 'child' | 'note' | 'reward') => `SENTINEL-${label}-${field}`
export const sentinelsOf = (label: Label) => [sentinel(label, 'child'), sentinel(label, 'note'), sentinel(label, 'reward')]
export const foreignSentinels = (own: Label | null) => (['A', 'B', 'G', 'L'] as const).filter((label) => label !== own).flatMap(sentinelsOf)

const POSITION_X: Record<Label, number> = { A: 0.21, B: 0.42, G: 0.63, L: 0.84 }
export const positionsJson = (label: Label) => JSON.stringify({ 'bellwing-bird': { x: POSITION_X[label], y: 0.5 } })

const snapshots = new Map<Label, string>()
/**
 * A populated snapshot: five practice dates, leaf events, an activated leaf
 * punishment ledger with an applied loss, a vacation, a reward and owned
 * creatures. Built once per label with only Date faked; timers stay real.
 * Do not call while a test has fake timers installed.
 */
export function populatedSnapshot(label: Label): string {
  const cached = snapshots.get(label)
  if (cached) return cached
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(new Date('2026-09-19T12:00:00Z'))
    const repository = createLocalRepository(createMemoryStorage(), 'UTC', () => 0)
    repository.updateChildProfile({ displayName: sentinel(label, 'child'), avatarId: 'ice_princess' })
    for (const day of ['14', '15', '16', '17', '18']) {
      repository.savePracticeRecord({ date: `2026-09-${day}`, minutes: 20, quality: 'focused', achievements: ['assigned_section'],
        customAchievement: '', improvement: 'clear', parentNote: `${sentinel(label, 'note')} ${day}` })
    }
    repository.activateLeafPunishment()
    vi.setSystemTime(new Date('2026-09-25T12:00:00Z'))
    repository.reconcileLeafPunishment()
    repository.addVacationPeriod({ startDate: '2026-12-20', endDate: '2026-12-27', note: 'Winter break' })
    repository.grantParentReward(sentinel(label, 'reward'), 'apple')
    const json = repository.exportBackupJson()
    const state = JSON.parse(json) as PersistedState
    if (state.leafGrowthEvents.length === 0 || !state.leafPunishment || state.leafPunishment.events.length === 0) {
      throw new Error('Fixture invariant failed: expected leaf events and an applied punishment loss.')
    }
    snapshots.set(label, json)
    return json
  } finally {
    vi.useRealTimers()
  }
}

/** Seeds one scope (or legacy when context is null) with every logical key. */
export function seedContext(base: StorageLike, label: Label, context: { kind: 'account'; userId: string } | { kind: 'guest' } | null, marker?: string | null) {
  const target: StorageLike = context ? createScopedStorage(base, context) : base
  const snapshot = populatedSnapshot(label)
  target.setItem(STORAGE_KEY, snapshot)
  target.setItem(CREATURE_POSITIONS_STORAGE_KEY, positionsJson(label))
  const safetyKey = `${SAFETY_COPY_PREFIX}00000000-0000-4000-8000-0000000000${label === 'A' ? '01' : label === 'B' ? '02' : label === 'G' ? '03' : '04'}`
  target.setItem(safetyKey, snapshot)
  target.setItem(LAST_SAFETY_COPY_KEY, safetyKey)
  target.setItem(`${STORAGE_KEY}:invalid:1760000000000`, `{"invalid":"${sentinel(label, 'note')}"`)
  const owner = marker === undefined ? (context?.kind === 'account' ? context.userId : null) : marker
  if (owner) target.setItem(CLOUD_CACHE_OWNER_KEY, owner)
}

/**
 * Legacy bundle L (unprefixed keys). The variant picks the marker that a
 * baseline device could have left behind: L-A (A marker), L-V (another
 * account), L-U (no marker), L-stale (A marker on B's snapshot), L-F3 (B
 * marker on an adopted tree). L-pos uses A's positions with a B marker.
 */
export type LegacyVariant = 'L-A' | 'L-V' | 'L-U' | 'L-stale' | 'L-F3' | 'L-pos'
export function seedLegacy(base: StorageLike, variant: LegacyVariant = 'L-A') {
  seedContext(base, variant === 'L-stale' ? 'B' : 'L', null, null)
  if (variant === 'L-pos') base.setItem(CREATURE_POSITIONS_STORAGE_KEY, positionsJson('A'))
  const marker = { 'L-A': ACCOUNT_A, 'L-V': ACCOUNT_V, 'L-U': null, 'L-stale': ACCOUNT_A, 'L-F3': ACCOUNT_B, 'L-pos': ACCOUNT_B }[variant]
  if (marker) base.setItem(CLOUD_CACHE_OWNER_KEY, marker)
}

/** A browser-like storage that records every mutation and can fail on demand. */
export function createRecordingStorage() {
  const values = new Map<string, string>()
  let failWrite: ((key: string) => boolean) | null = null
  const storage = {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      if (failWrite?.(key)) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      values.set(key, String(value))
    }),
    removeItem: vi.fn((key: string) => { values.delete(key) }),
    clear: vi.fn(() => { values.clear() }),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size },
    failWritesWhen: (predicate: ((key: string) => boolean) | null) => { failWrite = predicate },
    snapshot: () => new Map(values),
    keysWithPrefix: (prefix: string) => new Map([...values].filter(([key]) => key.startsWith(prefix))),
    legacyKeys: () => new Map([...values].filter(([key]) => !key.startsWith('music-tree:v2:'))),
  }
  return storage
}
export type RecordingStorage = ReturnType<typeof createRecordingStorage>
export const accountPrefix = (userId: string) => scopePrefix({ kind: 'account', userId })
export const guestPrefix = () => scopePrefix({ kind: 'guest' })

/** In-memory cloud keyed by owner. Conditional updates reject stale revisions. */
export function createMemoryCloud(initial: Partial<Record<string, string>> = {}) {
  const trees = new Map<string, CloudMusicTree>()
  const states = new Map<string, CloudState>()
  for (const [userId, json] of Object.entries(initial)) {
    if (!json) continue
    const tree = { id: `tree-${userId}`, owner_user_id: userId, name: 'Music Tree' }
    trees.set(userId, tree)
    states.set(tree.id, { music_tree_id: tree.id, schema_version: 1, state: JSON.parse(json) as PersistedState, updated_at: '2026-10-01T10:00:00.000Z' })
  }
  const cloud = {
    findMusicTreeForUser: vi.fn(async (userId: string) => trees.get(userId) ?? null),
    createMusicTreeForUser: vi.fn(async (userId: string) => {
      const tree = { id: `tree-${userId}`, owner_user_id: userId, name: 'Music Tree' }
      trees.set(userId, tree)
      return tree
    }),
    loadCloudState: vi.fn(async (treeId: string) => states.get(treeId) ?? null),
    createCloudState: vi.fn(async (treeId: string, state: PersistedState) => {
      if (states.has(treeId)) throw new CloudConflictError()
      const row: CloudState = { music_tree_id: treeId, schema_version: 1, state: JSON.parse(JSON.stringify(state)) as PersistedState, updated_at: '2026-10-01T10:00:00.000Z' }
      states.set(treeId, row)
      return row
    }),
    updateCloudState: vi.fn(async (treeId: string, state: PersistedState, expected: string) => {
      const current = states.get(treeId)
      if (!current || current.updated_at !== expected) throw new CloudConflictError()
      const row: CloudState = { ...current, state: JSON.parse(JSON.stringify(state)) as PersistedState, updated_at: new Date(Date.parse(expected) + 1000).toISOString() }
      states.set(treeId, row)
      return row
    }),
  } satisfies CloudMusicTreeRepository
  return { cloud, states, trees, stateFor: (userId: string) => states.get(`tree-${userId}`)?.state ?? null }
}
