import { createFreshState, STORAGE_KEY, type LocalRepository } from './localRepository'
import { canonicalJson, isMeaningfulLocalState, validateCloudState } from './cloudState'
import { bootstrapCloudForAuthenticatedUser, CloudConflictError, type CloudMusicTreeRepository, type CloudState } from './cloudMusicTreeRepository'
import { CLOUD_CACHE_OWNER_KEY, latestSafetyCopy, localCacheOwner, preserveLocalCopy, type CacheStorage } from './cloudLocalCache'
import { hasOwnerContradiction } from '../storage/scopedStorage'

export type CloudSyncView = {
  phase: 'loading' | 'migration' | 'empty' | 'ready' | 'error' | 'conflict'
  saveStatus: 'saved' | 'saving' | 'offline'
  message: string
  localOwner: string | null
  safetyCopy: string | null
}
export const initialCloudSyncView: CloudSyncView = {
  phase: 'loading', saveStatus: 'saved', message: '', localOwner: null, safetyCopy: null,
}

export function createCloudSync({
  cloud, repository, storage, userId, onChange, onOwnershipContradiction,
}: {
  cloud: CloudMusicTreeRepository
  repository: LocalRepository
  storage: CacheStorage
  userId: string
  onChange: (view: CloudSyncView) => void
  // Called once when this account's scoped owner marker names another account.
  onOwnershipContradiction: () => void
}) {
  let active = true
  let generation = 0
  let view = { ...initialCloudSyncView }
  let unsubscribe: (() => void) | undefined
  let treeId: string | null = null
  let revision: string | null = null
  let pending: string | null = null
  let flushing = false
  // Set once this tab has archived its copy for an external change.
  let pausedForExternalChange = false

  const publish = (patch: Partial<CloudSyncView>) => {
    if (!active) return
    view = { ...view, ...patch }
    onChange(view)
  }
  function stop() {
    active = false
    ++generation
    unsubscribe?.()
    unsubscribe = undefined
    pending = null
    treeId = null
    revision = null
  }
  // Marker-only check, run before any load, install or archive. On a
  // contradiction stop all work, publish nothing and write nothing.
  const ownershipContradicted = () => {
    if (!hasOwnerContradiction(storage, userId)) return false
    const wasActive = active
    stop()
    if (wasActive) onOwnershipContradiction()
    return true
  }
  const currentLocalState = () => validateCloudState(JSON.parse(repository.exportBackupJson()))
  const fail = (caught: unknown) => publish({
    phase: caught instanceof CloudConflictError ? 'conflict' : 'error',
    message: caught instanceof Error ? caught.message : 'Cloud access failed. Your local copy has been kept. Please retry.',
  })

  async function flush() {
    if (!active || flushing || view.phase !== 'ready' || !pending || !treeId || !revision) return
    flushing = true
    const ticket = generation
    try {
      while (pending && active && ticket === generation) {
        const json = pending
        pending = null
        publish({ saveStatus: 'saving', message: '' })
        try {
          const saved = await cloud.updateCloudState(treeId, validateCloudState(JSON.parse(json)), revision)
          if (!active || ticket !== generation) return
          revision = saved.updated_at
          publish({ saveStatus: pending ? 'saving' : 'saved' })
        } catch (caught) {
          if (!active || ticket !== generation) return
          pending = pending ?? json
          if (caught instanceof CloudConflictError) {
            unsubscribe?.()
            unsubscribe = undefined
            publish({ phase: 'conflict', message: caught.message })
          } else {
            publish({ saveStatus: 'offline', message: 'Changes are saved on this device. Cloud saving is unavailable. Check your connection and retry.' })
          }
          return
        }
      }
    } finally {
      flushing = false
      if (active && ticket !== generation && view.phase === 'ready' && pending) void flush()
    }
  }

  function installCloud(snapshot: CloudState, message = '', keepLocal = false) {
    if (ownershipContradicted()) return
    pausedForExternalChange = false
    const state = validateCloudState(snapshot.state)
    const json = JSON.stringify(state)
    let safetyCopy = latestSafetyCopy(storage)
    if (!keepLocal) {
      const previousCopy = preserveLocalCopy(storage, json)
      safetyCopy = previousCopy ?? safetyCopy
      repository.loadSnapshot(json)
    }
    storage.setItem(CLOUD_CACHE_OWNER_KEY, userId)
    treeId = snapshot.music_tree_id
    revision = snapshot.updated_at
    pending = null
    unsubscribe?.()
    unsubscribe = repository.subscribeToPersistence((localJson) => {
      if (!active || view.phase !== 'ready') return
      pending = localJson
      void flush()
    })
    publish({ phase: 'ready', saveStatus: 'saved', message, localOwner: userId, safetyCopy })
  }

  async function load() {
    if (!active || ownershipContradicted()) return
    const ticket = ++generation
    pausedForExternalChange = false
    unsubscribe?.()
    unsubscribe = undefined
    publish({ phase: 'loading', message: '' })
    try {
      const resolution = await bootstrapCloudForAuthenticatedUser(cloud, userId, currentLocalState())
      if (!active || ticket !== generation) return
      if (resolution.kind === 'cloud') installCloud(resolution.snapshot)
      else publish({
        phase: resolution.kind, localOwner: localCacheOwner(storage),
        safetyCopy: latestSafetyCopy(storage), saveStatus: 'saved',
      })
    } catch (caught) {
      if (active && ticket === generation) fail(caught)
    }
  }

  async function initialize(choice: 'local' | 'new') {
    if (!active || (view.phase !== 'migration' && view.phase !== 'empty')) return
    if (ownershipContradicted()) return
    const ticket = ++generation
    publish({ phase: 'loading', message: '' })
    try {
      const localState = currentLocalState()
      // Re-read cloud at confirmation time. Never trust the earlier empty result.
      const resolution = await bootstrapCloudForAuthenticatedUser(cloud, userId, localState)
      if (!active || ticket !== generation) return
      if (resolution.kind === 'cloud') {
        installCloud(resolution.snapshot, 'An existing cloud Music Tree was found and loaded.')
        return
      }
      if (choice === 'local' && !isMeaningfulLocalState(localState)) throw new Error('This device has no existing Music Tree to migrate. Check the cloud again.')
      if (choice === 'new' && isMeaningfulLocalState(localState)) throw new Error('This device now has existing data. Check the cloud again before choosing what to migrate.')
      const tree = resolution.tree ?? await cloud.createMusicTreeForUser(userId)
      if (!active || ticket !== generation) return
      const snapshot = await cloud.createCloudState(tree.id, choice === 'local' ? localState : createFreshState())
      if (!active || ticket !== generation) return
      installCloud(snapshot, choice === 'local' ? 'This device\'s Music Tree is now saved to your cloud account.' : 'Your new Music Tree is saved to your cloud account.', choice === 'local')
    } catch (caught) {
      if (active && ticket === generation) fail(caught)
    }
  }

  return {
    start: load,
    useLocal: () => initialize('local'),
    createNew: () => initialize('new'),
    retry: () => ownershipContradicted() ? Promise.resolve() : view.phase === 'ready' ? flush() : load(),
    reloadLatest: load,
    getView: () => view,
    exportLocal: () => repository.exportBackupJson(),
    /** The stored copy if the cloud has confirmed all of it, else null. Reads only. */
    confirmedLocalCopy: (): string | null => {
      if (!active || view.phase !== 'ready' || view.saveStatus !== 'saved' || pending || flushing || hasOwnerContradiction(storage, userId)) return null
      try {
        // Another tab may have written since; then the stored copy is not ours.
        const stored = storage.getItem(STORAGE_KEY)
        return stored && canonicalJson(JSON.parse(stored)) === canonicalJson(JSON.parse(repository.exportBackupJson())) ? stored : null
      } catch { return null }
    },
    pauseForExternalChange: ({ storageCleared = false }: { storageCleared?: boolean } = {}) => {
      if (!active || ownershipContradicted()) return
      // While paused the editing UI is unmounted, so this tab's in-memory copy
      // cannot change: one archive per pause is enough. Archive again only
      // after a full clear, which may have removed the earlier copy.
      if (pausedForExternalChange && !storageCleared) return
      pausedForExternalChange = true
      ++generation
      unsubscribe?.()
      unsubscribe = undefined
      // Another tab may already have replaced the shared snapshot key.
      // Preserve this tab's in-memory edits independently before reloading.
      let safetyCopy = view.safetyCopy
      try { safetyCopy = preserveLocalCopy(storage, undefined, repository.exportBackupJson()) ?? safetyCopy }
      catch { /* The in-memory copy remains available through Export local backup. */ }
      publish({ phase: 'conflict', safetyCopy, message: 'Music Tree changed in another tab. Reload the latest version before continuing.' })
    },
    stop,
  }
}