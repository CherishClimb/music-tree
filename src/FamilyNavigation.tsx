import { useEffect, useRef } from 'react'
import type { Locale } from './i18n/messages'
import type { AppRole } from './domain/types'
import './family.css'

import { familyText } from './familyText'

function ParentReturn({ label, back }: { label: string; back: () => void }) {
  const timer = useRef<number | null>(null)
  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => {
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      cancel()
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [])
  function start() {
    if (timer.current === null) timer.current = window.setTimeout(() => {
      timer.current = null
      back()
    }, 2000)
  }
  return <button type="button" className="family-hold"
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => { if (e.button === 0 && e.isPrimary !== false) start() }}
    onPointerMove={e => {
      const box = e.currentTarget.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) cancel()
    }}
    onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
    onLostPointerCapture={cancel} onBlur={cancel}
    onKeyDown={e => {
      if (e.key === 'Escape') cancel()
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (!e.repeat) start()
      }
    }}
    onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') cancel() }}
  >{label}</button>
}

type Props = { role: AppRole; locale: Locale; change: (next: AppRole) => void }
export function FamilyNavigation({ role, locale, change }: Props) {
  const t = familyText[locale]
  if (role === 'child') return <div className="family-return"><ParentReturn label={t.hold} back={() => change('parent')} /></div>
  if (role === 'teacher') return <button type="button" className="pill" onClick={() => change('parent')}>← {t.back}</button>
  return <div className="family-links">
    <button type="button" className="family-tree" onClick={() => change('child')}><span aria-hidden="true">🌳 </span>{t.tree}</button>
    <details><summary>{t.more}</summary>
      <button type="button" className="pill" onClick={() => change('teacher')}>{t.teacher}</button>
    </details>
  </div>
}
