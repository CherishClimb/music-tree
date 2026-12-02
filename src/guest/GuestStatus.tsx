import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { LANG_ATTRIBUTE, MESSAGES, type Locale } from '../i18n/messages'
import type { SaveTracker } from './saveTracker'

type GuestPanelProps = {
  tracker: SaveTracker
  locale: Locale
  reloadError: string
  onReloadLastSaved: () => void
  onExport: () => void
  onUseAccount: () => void
}

/**
 * S04 guest notice in the parent area: local-only save state from actual
 * scoped writes, the persistent "Not saved" alert with Reload/Export, and the
 * D6 "Use an account instead" warning before the existing sign-in.
 */
export function GuestPanel({ tracker, locale, reloadError, onReloadLastSaved, onExport, onUseAccount }: GuestPanelProps) {
  const t = MESSAGES[locale]
  const save = useSyncExternalStore(tracker.subscribe, tracker.get, tracker.get)
  const [confirming, setConfirming] = useState(false)
  const useAccountRef = useRef<HTMLButtonElement>(null)
  const warningRef = useRef<HTMLHeadingElement>(null)
  const wasConfirming = useRef(false)

  useEffect(() => {
    if (confirming) warningRef.current?.focus()
    else if (wasConfirming.current) useAccountRef.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  return <section className="card guest-panel" lang={LANG_ATTRIBUTE[locale]} aria-labelledby="guest-panel-title">
    <h2 id="guest-panel-title">{t.guestHeading}</h2>
    {save === 'failed'
      ? <div className="guest-not-saved" role="alert">
        <p><strong>{t.statusNotSaved}</strong></p>
        <p>{t.statusNotSavedHelp}</p>
      </div>
      : <p className="guest-saved" role="status">{save === 'saved' ? t.statusSaved : t.statusLocalOnly}</p>}
    {save === 'failed' && <div className="guest-actions">
      <button type="button" onClick={onReloadLastSaved}>{t.reloadLastSaved}</button>
      <button type="button" onClick={onExport}>{t.exportCurrent}</button>
    </div>}
    {reloadError && <p className="guest-error" role="alert">{reloadError}</p>}
    {confirming
      ? <div className="guest-account-warning" role="group" aria-labelledby="guest-account-title" aria-describedby="guest-account-body">
        <h3 id="guest-account-title" ref={warningRef} tabIndex={-1}>{t.useAccountTitle}</h3>
        <p id="guest-account-body">{t.useAccountWarning}</p>
        <div className="guest-actions">
          <button type="button" className="guest-primary" onClick={onUseAccount}>{t.continueToSignIn}</button>
          <button type="button" onClick={() => setConfirming(false)}>{t.stayGuest}</button>
        </div>
      </div>
      : <div className="guest-actions">
        <button ref={useAccountRef} type="button" onClick={() => setConfirming(true)}>{t.useAccount}</button>
      </div>}
  </section>
}
