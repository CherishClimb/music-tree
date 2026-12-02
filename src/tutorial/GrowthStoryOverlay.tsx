// M1.3-R1 overlay (plan §7.2). The host keeps its App, provider, repository
// and every draft mounted underneath; the story renders through a portal into
// its own container on <body>, so the rest of the page can be made inert.
// Unmount cleanup never moves focus: only the host restores focus, and only
// after an explicit close (Close, Escape, Back to my tree / Back to start).
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MESSAGES, type Locale } from '../i18n/messages'
import { GrowthStory } from './GrowthStory'

// A new number per overlay mount, so a story SVG ID still in the document is
// never reused after close and reopen (plan §9.2, `growth-story-${mount}-${slot}-`).
let mountCounter = 0

export type GrowthStoryOverlayProps = {
  locale: Locale
  /** 'app': the end action is "Back to my tree"; 'welcome': "Back to start". */
  context: 'app' | 'welcome'
  onClose: () => void
}

export default function GrowthStoryOverlay({ locale, context, onClose }: GrowthStoryOverlayProps) {
  const t = MESSAGES[locale]
  const [container] = useState(() => {
    const element = document.createElement('div')
    element.className = 'growth-story-portal'
    return element
  })
  const [idPrefixBase] = useState(() => `growth-story-${(mountCounter += 1)}-`)
  const dialogRef = useRef<HTMLDialogElement>(null)
  // The latest close callback, without re-running the modal setup.
  const closeRef = useRef(onClose)
  useLayoutEffect(() => { closeRef.current = onClose }, [onClose])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    document.body.appendChild(container)
    // Inert every other <body> child that was not inert already (App, the
    // auth/cloud chrome, Welcome); only those are restored afterwards.
    const madeInert = Array.from(document.body.children).filter((element) => element !== container && !element.hasAttribute('inert'))
    for (const element of madeInert) element.setAttribute('inert', '')
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus()

    // Fallback without native modality (the MusicTreeStory pattern).
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled])'))
      if (controls.length === 0) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (typeof dialog.close === 'function' && dialog.open) dialog.close()
      else dialog.removeAttribute('open')
      document.body.style.overflow = previousOverflow
      for (const element of madeInert) element.removeAttribute('inert')
      container.remove()
    }
  }, [container])

  return createPortal(
    <dialog ref={dialogRef} className="growth-story-overlay" aria-modal="true" aria-labelledby="growth-story-title"
      onCancel={(event) => { event.preventDefault(); closeRef.current() }}>
      <GrowthStory locale={locale} idPrefixBase={idPrefixBase} onClose={onClose}
        returnLabel={context === 'welcome' ? t.growthStoryReturnWelcome : t.growthStoryReturnApp} />
    </dialog>,
    container,
  )
}
