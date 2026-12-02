import './cloud.css'

export type BlockedReason = 'hold' | 'ownership' | 'storage'

const MESSAGES: Record<BlockedReason, string> = {
  hold: 'Music Tree is temporarily unavailable. Your data is kept on this device and in your account.',
  ownership: 'Music Tree data for this account on this browser looks inconsistent, so it is not shown. Nothing was changed or deleted.',
  storage: 'This browser is not allowing Music Tree to use its storage.',
}

// Static by design: no repository, storage, sync, export, import, retry,
// reload or hydration. Logout stays available through AuthGate.
export function BlockedScreen({ reason }: { reason: BlockedReason }) {
  return <main className="cloud-loading">
    <section className="cloud-setup" aria-labelledby="blocked-title">
      <h1 id="blocked-title">Your Music Tree</h1>
      <p role="alert" data-blocked-reason={reason}>{MESSAGES[reason]}</p>
    </section>
  </main>
}
