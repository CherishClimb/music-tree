import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRepository } from '../data/RepositoryProvider'
import { createCloudSync, initialCloudSyncView } from '../data/cloudSync'
import { isRelevantExternalChange, removeConfirmedCopy } from '../data/cloudLocalCache'
import { createCloudMusicTreeRepository, type CloudMusicTreeRepository } from '../data/cloudMusicTreeRepository'
import { supabase } from '../lib/supabase'
import type { ScopedStorage } from '../storage/scopedStorage'
import { LogoutGuardContext } from '../auth/AuthGate'
import './cloud.css'

function downloadBackup(json: string, name: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name + '.json'
  link.click()
  URL.revokeObjectURL(url)
}

export function CloudGate({
  userId, children, cloud, scope, legacyPresent = false, onOwnershipContradiction,
}: {
  userId: string
  children: ReactNode
  cloud?: CloudMusicTreeRepository
  // This account's scoped storage: cache, safety copies and owner marker.
  scope: ScopedStorage
  // Unprefixed pre-M1.1 data exists on this browser. Presence only; never read.
  legacyPresent?: boolean
  onOwnershipContradiction: () => void
}) {
  const repository = useRepository()
  const logoutGuard = useContext(LogoutGuardContext)
  const [view, setView] = useState(initialCloudSyncView)
  const controller = useRef<ReturnType<typeof createCloudSync> | null>(null)
  const contradiction = useRef(onOwnershipContradiction)
  useEffect(() => { contradiction.current = onOwnershipContradiction }, [onOwnershipContradiction])

  useEffect(() => logoutGuard?.register(() => {
    const current = controller.current?.getView()
    return Boolean(current && ((current.phase === 'ready' && current.saveStatus !== 'saved') || current.phase === 'conflict'))
  }, () => {
    const confirmed = controller.current?.confirmedLocalCopy()
    return confirmed ? () => removeConfirmedCopy(scope, userId, confirmed) : null
  }), [logoutGuard, scope, userId])

  useEffect(() => {
    const abort = new AbortController()
    const sync = createCloudSync({
      userId, repository, storage: scope,
      cloud: cloud ?? createCloudMusicTreeRepository(supabase!, abort.signal),
      onChange: setView,
      onOwnershipContradiction: () => contradiction.current(),
    })
    controller.current = sync
    void sync.start()
    const onStorage = (event: StorageEvent) => {
      // Only this account's data (snapshot, positions, marker, ...) or a full
      // clear. Other scopes, legacy keys and safety-copy bookkeeping are ignored.
      if (isRelevantExternalChange(scope, event.key)) sync.pauseForExternalChange({ storageCleared: event.key === null })
    }
    const onOnline = () => {
      if (sync.getView().phase === 'ready' && sync.getView().saveStatus === 'offline') void sync.retry()
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const current = sync.getView()
      if (current.phase === 'ready' && current.saveStatus !== 'saved') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('online', onOnline)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      sync.stop()
      abort.abort()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('beforeunload', onBeforeUnload)
      controller.current = null
    }
  }, [cloud, repository, scope, userId])

  const exportLocal = () => {
    const json = controller.current?.exportLocal()
    if (json) downloadBackup(json, 'music-tree-local-backup')
  }
  const safetyBackup = view.safetyCopy && <button type="button" onClick={() => downloadBackup(view.safetyCopy!, 'music-tree-previous-local-backup')}>Export previous local copy</button>

  if (view.phase === 'loading') return <main className="cloud-loading"><p role="status">Loading your cloud Music Tree...</p></main>
  if (view.phase === 'ready') return <>
    {view.saveStatus !== 'saved' && <section className="cloud-status" aria-label="Cloud saving">
      <p role={view.saveStatus === 'offline' ? 'alert' : 'status'}>{view.saveStatus === 'saving' ? 'Saving to cloud...' : view.message}</p>
      {view.saveStatus === 'offline' && <button type="button" onClick={() => void controller.current?.retry()}>Retry cloud save</button>}
    </section>}
    {children}
  </>

  return <main className="cloud-loading">
    <section className="cloud-setup" aria-labelledby="cloud-title">
      <h1 id="cloud-title">Your Music Tree</h1>
      {view.phase === 'migration' ? <>
        <p>No cloud Music Tree exists yet. This device has an existing Music Tree.</p>
        <p>Only continue if this is the tree you want to use with the signed-in account. Local data may belong to another or an unknown account.</p>
        <button className="cloud-primary" type="button" onClick={() => void controller.current?.useLocal()}>Use this device's existing Music Tree</button>
      </> : view.phase === 'empty' ? <>
        <p>No cloud Music Tree exists yet for this account.</p>
        {legacyPresent && <p>Earlier Music Tree data on this browser is kept unchanged. It is not attached to any account automatically.</p>}
        <button type="button" onClick={() => void controller.current?.createNew()}>Create a new Music Tree</button>
      </> : <p role="alert">{view.message}</p>}
      {(view.phase === 'migration' || view.phase === 'empty') &&
        <button type="button" onClick={() => void controller.current?.reloadLatest()}>Check cloud again</button>}
      {view.phase === 'error' && <button type="button" onClick={() => void controller.current?.retry()}>Retry cloud load</button>}
      {view.phase === 'conflict' && <>
        <p>Your local copy is still available to export. Reloading keeps a safety copy before loading the cloud version.</p>
        <button type="button" onClick={() => void controller.current?.reloadLatest()}>Reload latest version</button>
      </>}
      <button type="button" onClick={exportLocal}>Export local backup</button>
      {safetyBackup}
    </section>
  </main>
}