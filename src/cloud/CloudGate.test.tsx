// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { AuthGate } from '../auth/AuthGate'
import { createDemoState, createFreshState, createLocalRepository, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import { CloudConflictError, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createScopedStorage, scopePrefix, type ScopedStorage } from '../storage/scopedStorage'
import { CloudGate } from './CloudGate'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }))
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))
const OWNER_A = '00000000-0000-4000-8000-00000000000a'
const OWNER_B = '00000000-0000-4000-8000-00000000000b'
const session: Session = {
  access_token: 'test', refresh_token: 'test', token_type: 'bearer', expires_in: 3600,
  user: { id: OWNER_A, email: 'a@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-07' },
}
let notify: (event: AuthChangeEvent, session: Session | null) => void

function setup(meaningful = false) {
  const values = new Map([[scopePrefix({ kind: 'account', userId: OWNER_A }) + STORAGE_KEY, JSON.stringify(meaningful ? createDemoState() : createFreshState())]])
  const base = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: vi.fn((key: string) => { values.delete(key) }),
  }
  // One scope and repository per account, as CloudApp creates per keyed mount.
  const contexts = new Map<string, { scope: ScopedStorage; repository: LocalRepository }>()
  const contextFor = (userId: string) => {
    if (!contexts.has(userId)) {
      const scope = createScopedStorage(base, { kind: 'account', userId })
      contexts.set(userId, { scope, repository: createLocalRepository(scope) })
    }
    return contexts.get(userId)!
  }
  const { scope: storage, repository } = contextFor(OWNER_A)
  const tree = { id: 'tree-a', owner_user_id: OWNER_A, name: 'Music Tree' }
  const remote = { music_tree_id: tree.id, schema_version: 1 as const, state: createFreshState(), updated_at: '2026-10-07T10:00:00Z' }
  const cloud = {
    findMusicTreeForUser: vi.fn().mockResolvedValue(null),
    createMusicTreeForUser: vi.fn().mockResolvedValue(tree),
    loadCloudState: vi.fn().mockResolvedValue(remote),
    createCloudState: vi.fn().mockResolvedValue(remote),
    updateCloudState: vi.fn().mockResolvedValue({ ...remote, updated_at: '2026-10-07T10:00:01Z' }),
  } satisfies CloudMusicTreeRepository
  const onOwnershipContradiction = vi.fn()
  const view = render(<AuthGate>{(user) => {
    const context = contextFor(user.id)
    return <RepositoryProvider key={user.id} repository={context.repository}>
      <CloudGate userId={user.id} scope={context.scope} cloud={cloud} onOwnershipContradiction={onOwnershipContradiction}>
        <button type="button" onClick={() => context.repository.updateChildProfile({ displayName: 'Edited', avatarId: 'ice_princess' })}>Edit Music Tree</button>
      </CloudGate>
    </RepositoryProvider>
  }}</AuthGate>)
  return { cloud, storage: { getItem: storage.getItem, removeItem: base.removeItem }, base, values, repository, tree, remote, view, onOwnershipContradiction }
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  auth.onAuthStateChange.mockImplementation((callback) => {
    notify = callback
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  auth.signOut.mockImplementation(async () => {
    notify('SIGNED_OUT', null)
    return { error: null }
  })
})
afterEach(cleanup)

describe('cloud setup UI after authentication', () => {
  it('holds the editable UI behind loading until cloud resolution completes', async () => {
    const h = setup()
    h.cloud.findMusicTreeForUser.mockReturnValue(new Promise(() => {}))
    expect((await screen.findByRole('status')).textContent).toContain('Loading')
    expect(screen.queryByRole('button', { name: 'Edit Music Tree' })).toBeNull()
    await screen.findByRole('button', { name: 'Log out' })
    expect(screen.queryByRole('button', { name: 'Create a new Music Tree' })).toBeNull()
  })
  it('shows the corrected empty copy and creates a fresh tree only after a click', async () => {
    const h = setup()
    const create = await screen.findByRole('button', { name: 'Create a new Music Tree' })
    expect(screen.getByText('No cloud Music Tree exists yet for this account.')).toBeTruthy()
    expect(screen.queryByText(/open that device first/)).toBeNull()
    expect(h.cloud.createCloudState).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Edit Music Tree' })).toBeNull()
    await userEvent.click(create)
    expect(await screen.findByRole('button', { name: 'Edit Music Tree' })).toBeTruthy()
    expect(h.cloud.createCloudState).toHaveBeenCalledTimes(1)
  })
  it('requires explicit confirmation to upload existing phone data and keeps logout available', async () => {
    const h = setup(true)
    const before = h.storage.getItem(STORAGE_KEY)
    const migrate = await screen.findByRole('button', { name: "Use this device's existing Music Tree" })
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
    expect(h.cloud.createCloudState).not.toHaveBeenCalled()
    await userEvent.click(migrate)
    expect(await screen.findByRole('button', { name: 'Edit Music Tree' })).toBeTruthy()
    expect(h.storage.getItem(STORAGE_KEY)).toBe(before)
  })
  it('blocks editing after a cloud conflict and exposes backup and reload actions', async () => {
    const h = setup()
    h.cloud.findMusicTreeForUser.mockResolvedValue(h.tree)
    h.cloud.updateCloudState.mockRejectedValue(new CloudConflictError())
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Music Tree' }))
    expect((await screen.findByRole('alert')).textContent).toContain('another device')
    expect(screen.queryByRole('button', { name: 'Edit Music Tree' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Export local backup' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Reload latest version' }))
    expect(await screen.findByRole('button', { name: 'Edit Music Tree' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Cloud saving' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Export previous local copy' })).toBeNull()
  })
  it('keeps valid local data and offers retry when the cloud load fails', async () => {
    const h = setup(true)
    const before = h.storage.getItem(STORAGE_KEY)
    h.cloud.findMusicTreeForUser.mockRejectedValue(new Error('Network unavailable'))
    expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable')
    expect(screen.getByRole('button', { name: 'Retry cloud load' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit Music Tree' })).toBeNull()
    expect(h.storage.getItem(STORAGE_KEY)).toBe(before)
  })
  it('logout removes only the copy the cloud has confirmed, and a different authenticated account starts in its own empty scope', async () => {
    const h = setup(true)
    h.cloud.findMusicTreeForUser.mockResolvedValue(h.tree)
    await screen.findByRole('button', { name: 'Edit Music Tree' })
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(h.storage.getItem(STORAGE_KEY)).toBeNull()
    expect(vi.mocked(h.storage.removeItem).mock.calls).toEqual([[scopePrefix({ kind: 'account', userId: OWNER_A }) + STORAGE_KEY]])
    // The new user has no cloud data and must not receive automatic uploads.
    h.repository.updateChildProfile({ displayName: 'Previous user data', avatarId: 'ice_princess' })
    h.cloud.findMusicTreeForUser.mockResolvedValue(null)
    const aScope = new Map([...h.values].filter(([key]) => key.startsWith(scopePrefix({ kind: 'account', userId: OWNER_A }))))
    await act(async () => { notify('SIGNED_IN', { ...session, user: { ...session.user, id: OWNER_B, email: 'b@example.com' } }) })
    await screen.findByRole('button', { name: 'Create a new Music Tree' })
    expect(screen.queryByRole('button', { name: "Use this device's existing Music Tree" })).toBeNull()
    expect(screen.queryByText(/different account/)).toBeNull()
    expect(screen.queryByText(/Previous user data/)).toBeNull()
    expect(h.onOwnershipContradiction).not.toHaveBeenCalled()
    expect(h.cloud.createCloudState).not.toHaveBeenCalled()
    expect(h.cloud.updateCloudState).not.toHaveBeenCalled()
    await waitFor(() => expect(h.cloud.findMusicTreeForUser).toHaveBeenLastCalledWith(OWNER_B))
    for (const [key, value] of aScope) expect(h.values.get(key)).toBe(value)
  })
})