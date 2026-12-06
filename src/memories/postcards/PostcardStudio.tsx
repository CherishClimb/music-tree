// MT-E1.1 Postcard Studio: a temporary, memory-only card editor.
//
// Opening the studio captures the child's actual Music Tree once through the
// accepted E0 hook. That frozen capture is the card's only source: editing,
// previewing and retrying never read the repository again, so later practice
// cannot change an open card. The design lives in this component's state and
// is discarded when it unmounts. Nothing is stored or sent. MT-E1.2: on the
// finished-card preview the user can deliberately save that exact composed PNG
// as a local picture (postcardExport.ts); Music Tree keeps no copy.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatMessage, LANG_ATTRIBUTE, MESSAGES, type Locale, type Messages } from '../../i18n/messages'
import { TreeSnapshotCancelledError } from '../snapshotImage'
import { useTreeMemoryCapture, type TreeMemoryCapture } from '../treeMemoryCapture'
import { assertSnapshotContextEligible, describeTreeSnapshot, type TreeSnapshotContext } from '../treeSnapshot'
import { composePostcardPng } from './composePostcard'
import { DecorationIcon, MESSAGE_SELECTION, PostcardCard } from './PostcardCard'
import { browserSavePlatform, detectSaveRoutes, downloadPostcard, openSystemSaveMenu, postcardFile, postcardFileName, type SaveRoutes } from './postcardExport'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_KINDS, designReducer, displayMessage, INITIAL_DESIGN, isDesignChanged, MAX_DECORATIONS,
  MESSAGE_MAX_LENGTH, MOVE_STEP, MOVE_STEP_LARGE, TREATMENT_PAINT, TREATMENTS, type DecorationKind, type TreatmentId,
} from './postcardDesign'
import { usePostcardEnvironment } from './postcardEnvironment'
import './postcardStudio.css'

/** Supplied by trusted entry code (CloudApp or GuestApp), never derived from profile data. */
export type PostcardAccess = { context: TreeSnapshotContext; locale: Locale }

const isEligible = (context: TreeSnapshotContext) => {
  try { assertSnapshotContextEligible(context); return true } catch { return false }
}

/**
 * The child view's "Create a postcard" entry. It renders nothing for an
 * ineligible context (Welcome sample, tutorial, developer preview, any
 * not-ready state), and an open studio closes as soon as the context stops
 * being eligible.
 */
export function PostcardEntry({ context, locale }: PostcardAccess) {
  const t = MESSAGES[locale]
  const eligible = isEligible(context)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const closedByUser = useRef(false)
  const close = useCallback(() => { closedByUser.current = true; setOpen(false) }, [])
  // A lost context closes the studio for good: it never reopens on its own.
  if (!eligible && open) setOpen(false)
  // Focus returns to the entry only after the child closed the studio.
  useEffect(() => {
    if (open || !closedByUser.current) return
    closedByUser.current = false
    if (buttonRef.current?.isConnected) buttonRef.current.focus()
  }, [open])
  if (!eligible) return null
  return <>
    <button ref={buttonRef} type="button" className="postcard-entry-button" lang={LANG_ATTRIBUTE[locale]} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <span aria-hidden="true">✉ </span>{t.postcardCreate}
    </button>
    {open && <PostcardStudio context={context} locale={locale} onClose={close} />}
  </>
}

type Source = { capture: TreeMemoryCapture; url: string }
type Preview = { status: 'rendering' } | { status: 'ready'; url: string; png: Blob } | { status: 'failed' }
/** What the save row truthfully knows; never "saved to Photos". */
type SaveState =
  | { status: 'idle' } | { status: 'menu-open' } | { status: 'menu-closed' } | { status: 'cancelled' } | { status: 'failed' }
  | { status: 'download-started'; fileName: string }
const SAVE_IDLE: SaveState = { status: 'idle' }
/** A second Download click within this time is ignored (accidental double click). */
export const DOWNLOAD_GUARD_MS = 1500

const decorationName = (t: Messages, kind: DecorationKind) => ({
  star: t.postcardDecorationStar, note: t.postcardDecorationNote, notes: t.postcardDecorationNotes, ribbon: t.postcardDecorationRibbon,
  snowflake: t.postcardDecorationSnowflake, heart: t.postcardDecorationHeart, smiley: t.postcardDecorationSmiley,
  diamond: t.postcardDecorationDiamond, flower: t.postcardDecorationFlower,
})[kind]
// Language-neutral formats, so they are not locale messages.
const decorationLabel = (t: Messages, kind: DecorationKind, index: number) => `${decorationName(t, kind)} ${index + 1}`
const treatmentName = (t: Messages, treatment: TreatmentId) => ({
  frost: t.postcardTreatmentFrost, night: t.postcardTreatmentNight, cabin: t.postcardTreatmentCabin,
  christmas: t.postcardTreatmentChristmas, ice: t.postcardTreatmentIce, garden: t.postcardTreatmentGarden,
})[treatment]

const saveMessage = (t: Messages, save: SaveState, routes: SaveRoutes) => {
  switch (save.status) {
    case 'download-started': return formatMessage(routes.touch ? t.postcardSaveDownloadedTouch : t.postcardSaveDownloaded, { file: save.fileName })
    case 'menu-open': return t.postcardSaveMenuOpen
    case 'menu-closed': return t.postcardSaveMenuClosed
    case 'cancelled': return t.postcardSaveCancelled
    default: return ''
  }
}

type PostcardStudioProps = PostcardAccess & { onClose: () => void }

export function PostcardStudio({ context, locale, onClose }: PostcardStudioProps) {
  const t = MESSAGES[locale]
  const environment = usePostcardEnvironment()
  const capture = useTreeMemoryCapture(context, { imageEnvironment: environment.captureImage })
  const idBase = useId().replace(/[^a-zA-Z0-9-]/g, '')
  const titleId = `${idBase}-postcard-title`
  const [source, setSource] = useState<Source | null>(null)
  const [captureFailed, setCaptureFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [design, dispatch] = useReducer(designReducer, INITIAL_DESIGN)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const previewButtonRef = useRef<HTMLButtonElement>(null)
  const backButtonRef = useRef<HTMLButtonElement>(null)
  const addButtonRefs = useRef<Partial<Record<DecorationKind, HTMLButtonElement | null>>>({})
  const previewRequest = useRef<AbortController | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [save, setSave] = useState<SaveState>(SAVE_IDLE)
  const [downloadGuard, setDownloadGuard] = useState(false)
  const saveToken = useRef(0)
  const guardTimer = useRef<number | undefined>(undefined)
  const platform = useMemo(() => (environment.savePlatform ?? browserSavePlatform)(), [environment])
  /** The dragged decoration, or the message with the grab point's offset from its centre. */
  const drag = useRef<{ id: string; pointerId: number; offsetX: number; offsetY: number } | null>(null)
  const focusAfterRender = useRef<string | null>(null)

  // One capture per opening (and per deliberate retry). The E0 hook cancels it
  // when the context or provider goes away; a late result is ignored here.
  useEffect(() => {
    let live = true
    capture().then((result) => {
      if (!live) return
      setSource({ capture: result, url: URL.createObjectURL(result.png) })
    }, (error: unknown) => {
      if (!live || error instanceof TreeSnapshotCancelledError) return
      setCaptureFailed(true)
    })
    return () => { live = false }
  }, [capture, attempt])
  useEffect(() => {
    if (!source) return
    const { url } = source
    return () => URL.revokeObjectURL(url)
  }, [source])

  // A preview URL is revoked when it is replaced, on Back to editing and on unmount.
  useEffect(() => {
    if (preview?.status !== 'ready') return
    const { url } = preview
    return () => URL.revokeObjectURL(url)
  }, [preview])
  // Unmount cancels a composition in flight; it can then deliver nothing.
  useEffect(() => () => { previewRequest.current?.abort(); previewRequest.current = null }, [])
  // Unmount also drops a pending system-menu result and the download guard timer.
  useEffect(() => () => { saveToken.current++; window.clearTimeout(guardTimer.current) }, [])
  /** Forget every save result of the previous preview. */
  const resetSave = () => {
    saveToken.current++
    window.clearTimeout(guardTimer.current)
    setDownloadGuard(false)
    setSave(SAVE_IDLE)
  }

  const latest = useRef({ design, onClose, t })
  useLayoutEffect(() => { latest.current = { design, onClose, t } })
  const requestClose = useCallback(() => {
    const current = latest.current
    if (isDesignChanged(current.design) && !window.confirm(current.t.postcardCloseConfirm)) return
    current.onClose()
  }, [])

  // Modal dialog, as in the existing story dialog: the native modal makes the
  // page inert; the fallback keeps Escape and Tab inside the studio.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousOverflow = document.body.style.overflow
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    document.body.style.overflow = 'hidden'
    headingRef.current?.focus()
    // Input modality for the card's focus ring (CSS): keyboard until a pointer is used.
    dialog.dataset.input = 'keyboard'
    const onPointerDown = () => { dialog.dataset.input = 'pointer' }
    dialog.addEventListener('pointerdown', onPointerDown, true)
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      dialog.dataset.input = 'keyboard'
      if (event.key === 'Escape') {
        event.preventDefault()
        requestClose()
        return
      }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.querySelectorAll<HTMLElement | SVGElement>('button:not([disabled]), input:not([disabled]), [tabindex="0"]'))
        .filter((element) => !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked))
      if (controls.length === 0) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      dialog.removeEventListener('pointerdown', onPointerDown, true)
      if (typeof dialog.close === 'function' && dialog.open) dialog.close()
      else dialog.removeAttribute('open')
      document.body.style.overflow = previousOverflow
    }
  }, [requestClose])

  // Focus a decoration (or the first Add button) after the list changed.
  useEffect(() => {
    const target = focusAfterRender.current
    if (target === null) return
    focusAfterRender.current = null
    const decoration = target ? svgRef.current?.querySelector<SVGGElement>(`[data-decoration-id="${target}"]`) : null
    if (decoration) { decoration.focus(); return }
    const firstAdd = DECORATION_KINDS.map((kind) => addButtonRefs.current[kind]).find((button) => button && !button.disabled)
    ;(firstAdd ?? previewButtonRef.current)?.focus()
  })

  const retryCapture = () => { setCaptureFailed(false); setAttempt((value) => value + 1) }

  const startPreview = () => {
    if (!source) return
    previewRequest.current?.abort()
    resetSave()
    const controller = new AbortController()
    previewRequest.current = controller
    setPreview({ status: 'rendering' })
    composePostcardPng(design, source.capture.png, { signal: controller.signal, environment }).then((png) => {
      if (controller.signal.aborted || previewRequest.current !== controller) return
      previewRequest.current = null
      setPreview({ status: 'ready', url: URL.createObjectURL(png), png })
    }, () => {
      if (controller.signal.aborted || previewRequest.current !== controller) return
      previewRequest.current = null
      setPreview({ status: 'failed' })
    })
  }
  const backToEditing = () => {
    previewRequest.current?.abort()
    previewRequest.current = null
    resetSave()
    setPreview(null)
  }

  // Save routes for the finished card (MT-E1.2), decided once per ready preview.
  const ready = preview?.status === 'ready' ? preview : null
  const routes = useMemo<SaveRoutes>(() => {
    if (!ready) return { photosMenu: false, touch: false }
    try { return detectSaveRoutes(postcardFile(ready.png, postcardFileName()), platform) } catch { return { photosMenu: false, touch: platform.coarsePointer } }
  }, [ready, platform])
  const menuOpen = save.status === 'menu-open'
  const downloadCard = () => {
    const panel = panelRef.current
    if (!ready || !panel || menuOpen || downloadGuard) return
    const fileName = postcardFileName()
    saveToken.current++
    try {
      downloadPostcard(ready.url, fileName, panel)
    } catch {
      setSave({ status: 'failed' })
      return
    }
    setSave({ status: 'download-started', fileName })
    setDownloadGuard(true)
    window.clearTimeout(guardTimer.current)
    guardTimer.current = window.setTimeout(() => setDownloadGuard(false), DOWNLOAD_GUARD_MS)
  }
  const saveToPhotos = () => {
    if (!ready || !routes.photosMenu || menuOpen) return
    const token = ++saveToken.current
    let file: File
    try { file = postcardFile(ready.png, postcardFileName()) } catch { setSave({ status: 'failed' }); return }
    setSave({ status: 'menu-open' })
    // Requested synchronously inside this click (the system needs the gesture).
    openSystemSaveMenu(file, platform).then((result) => {
      if (token !== saveToken.current) return
      setSave({ status: result === 'closed' ? 'menu-closed' : 'cancelled' })
    }, () => {
      if (token !== saveToken.current) return
      setSave({ status: 'failed' })
    })
  }
  const wasPreviewing = useRef(false)
  useEffect(() => {
    if (preview && !wasPreviewing.current) backButtonRef.current?.focus()
    else if (!preview && wasPreviewing.current) previewButtonRef.current?.focus()
    wasPreviewing.current = preview !== null
  }, [preview])

  const add = (kind: DecorationKind) => {
    if (design.decorations.length >= MAX_DECORATIONS) return
    const next = designReducer(design, { type: 'add', kind })
    dispatch({ type: 'add', kind })
    setSelectedId(next.decorations.at(-1)?.id ?? null)
    setAnnouncement(formatMessage(t.postcardAdded, { name: decorationName(t, kind) }))
  }
  const remove = (id: string) => {
    const index = design.decorations.findIndex((item) => item.id === id)
    if (index < 0) return
    const neighbour = design.decorations[index + 1] ?? design.decorations[index - 1]
    dispatch({ type: 'remove', id })
    setSelectedId(neighbour?.id ?? null)
    focusAfterRender.current = neighbour?.id ?? ''
    setAnnouncement(formatMessage(t.postcardRemoved, { name: decorationName(t, design.decorations[index].kind) }))
  }
  const startOver = () => {
    if (!isDesignChanged(design) || !window.confirm(t.postcardStartOverConfirm)) return
    dispatch({ type: 'reset' })
    setSelectedId(null)
    setAnnouncement('')
  }
  const changeMessage = (value: string) => {
    dispatch({ type: 'message', message: value })
    // An emptied message leaves the card, so it cannot stay selected.
    if (!displayMessage(value) && selectedId === MESSAGE_SELECTION) setSelectedId(null)
  }

  const toCard = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !(rect.width > 0 && rect.height > 0)) return null
    return { x: (clientX - rect.left) / rect.width * CARD_WIDTH, y: (clientY - rect.top) / rect.height * CARD_HEIGHT }
  }
  const editor = {
    svgRef,
    selectedId,
    labelFor: (decoration: { kind: DecorationKind }, index: number) => decorationLabel(t, decoration.kind, index),
    messageLabel: `${t.postcardMessageOnCard}: ${displayMessage(design.message)}`,
    onCardPointerDown: (event: PointerEvent<SVGSVGElement>) => {
      // Tap to place: the selected decoration or message moves to the tapped spot.
      if (!selectedId || drag.current) return
      const point = toCard(event.clientX, event.clientY)
      if (!point) return
      if (selectedId === MESSAGE_SELECTION) dispatch({ type: 'messageMove', ...point })
      else dispatch({ type: 'move', id: selectedId, ...point })
    },
    onCardPointerMove: (event: PointerEvent<SVGSVGElement>) => {
      const current = drag.current
      if (!current || current.pointerId !== event.pointerId) return
      const point = toCard(event.clientX, event.clientY)
      if (!point) return
      if (current.id === MESSAGE_SELECTION) dispatch({ type: 'messageMove', x: point.x + current.offsetX, y: point.y + current.offsetY })
      else dispatch({ type: 'move', id: current.id, ...point })
    },
    onCardPointerEnd: (event: PointerEvent<SVGSVGElement>) => {
      if (drag.current?.pointerId !== event.pointerId) return
      drag.current = null
      if (svgRef.current?.hasPointerCapture?.(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId)
    },
    onDecorationPointerDown: (id: string, event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      event.preventDefault()
      setSelectedId(id)
      event.currentTarget.focus()
      drag.current = { id, pointerId: event.pointerId, offsetX: 0, offsetY: 0 }
      svgRef.current?.setPointerCapture?.(event.pointerId)
    },
    onDecorationKeyDown: (id: string, event: KeyboardEvent<SVGGElement>) => {
      const step = event.shiftKey ? MOVE_STEP_LARGE : MOVE_STEP
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (moves[event.key]) {
        event.preventDefault()
        setSelectedId(id)
        dispatch({ type: 'nudge', id, dx: moves[event.key][0], dy: moves[event.key][1] })
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        remove(id)
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setSelectedId(id)
      }
    },
    onDecorationFocus: (id: string) => setSelectedId(id),
    onMessagePointerDown: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      event.preventDefault()
      setSelectedId(MESSAGE_SELECTION)
      event.currentTarget.focus()
      // The message keeps its offset from the finger, so it does not jump.
      const point = toCard(event.clientX, event.clientY)
      drag.current = { id: MESSAGE_SELECTION, pointerId: event.pointerId,
        offsetX: point ? design.messagePosition.x - point.x : 0, offsetY: point ? design.messagePosition.y - point.y : 0 }
      svgRef.current?.setPointerCapture?.(event.pointerId)
    },
    onMessageKeyDown: (event: KeyboardEvent<SVGGElement>) => {
      const step = event.shiftKey ? MOVE_STEP_LARGE : MOVE_STEP
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (moves[event.key]) {
        event.preventDefault()
        setSelectedId(MESSAGE_SELECTION)
        dispatch({ type: 'messageNudge', dx: moves[event.key][0], dy: moves[event.key][1] })
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setSelectedId(MESSAGE_SELECTION)
      }
    },
    onMessageFocus: () => setSelectedId(MESSAGE_SELECTION),
  }

  const selected = design.decorations.find((item) => item.id === selectedId) ?? null
  const selectedIndex = selected ? design.decorations.indexOf(selected) : -1
  const full = design.decorations.length >= MAX_DECORATIONS
  const messageLength = Array.from(design.message).length
  const cardLabel = source ? `${t.postcardCardLabel}: ${describeTreeSnapshot(source.capture.snapshot)}` : t.postcardCardLabel
  const shownMessage = displayMessage(design.message)

  let body
  if (!source) {
    body = captureFailed
      ? <div className="postcard-state"><p role="alert">{t.postcardCaptureFailed}</p><button type="button" className="postcard-primary" onClick={retryCapture}>{t.postcardRetry}</button></div>
      : <div className="postcard-state"><p role="status">{t.postcardCapturing}</p></div>
  } else if (preview) {
    body = <div className="postcard-preview">
      <div className="postcard-preview-card">
        {preview.status === 'rendering' && <p className="postcard-state" role="status">{t.postcardRendering}</p>}
        {preview.status === 'failed' && <div className="postcard-state"><p role="alert">{t.postcardRenderFailed}</p>
          <button type="button" className="postcard-primary" onClick={startPreview}>{t.postcardRetry}</button></div>}
        {preview.status === 'ready' && <img className="postcard-preview-image" src={preview.url} width={CARD_WIDTH} height={CARD_HEIGHT}
          alt={`${t.postcardPreviewAlt}. ${treatmentName(t, design.treatment)}.${shownMessage ? ` “${shownMessage}”` : ''} ${describeTreeSnapshot(source.capture.snapshot)}`} />}
      </div>
      {preview.status === 'ready' && <div className="postcard-save">
        <div className="postcard-actions">
          {routes.photosMenu && <button type="button" className="postcard-primary" aria-disabled={menuOpen || undefined} onClick={saveToPhotos}>{t.postcardSaveToPhotos}</button>}
          <button type="button" className={routes.photosMenu ? undefined : 'postcard-primary'} aria-disabled={menuOpen || downloadGuard || undefined} onClick={downloadCard}>{t.postcardDownload}</button>
        </div>
        {routes.photosMenu && <p className="postcard-help">{t.postcardSavePhotosHint}</p>}
        {routes.touch && <p className="postcard-help">{t.postcardSaveHoldHint}</p>}
        {save.status === 'failed'
          ? <p className="postcard-save-status" role="alert">{t.postcardSaveFailed}</p>
          : <p className="postcard-save-status" role="status">{saveMessage(t, save, routes)}</p>}
      </div>}
      <div className="postcard-actions"><button ref={backButtonRef} type="button" onClick={backToEditing}>{t.postcardBackToEditing}</button></div>
    </div>
  } else {
    body = <div className="postcard-editor">
      <div className="postcard-card-frame">
        <PostcardCard design={design} imageHref={source.url} idPrefix={`${idBase}-postcard-`} label={cardLabel} editor={editor} />
      </div>
      <div className="postcard-controls">
        <fieldset className="postcard-group">
          <legend>{t.postcardScenery}</legend>
          <div className="postcard-treatments">
            {TREATMENTS.map((treatment) => <label key={treatment} className="postcard-treatment" data-checked={design.treatment === treatment ? 'true' : undefined}>
              <input type="radio" name={`${idBase}-treatment`} value={treatment} checked={design.treatment === treatment} onChange={() => dispatch({ type: 'treatment', treatment })} />
              <span className="postcard-swatch" aria-hidden="true" style={{ background: `linear-gradient(160deg, ${TREATMENT_PAINT[treatment].background[0]}, ${TREATMENT_PAINT[treatment].background[1]})`, borderColor: TREATMENT_PAINT[treatment].matLine }} />
              <span>{treatmentName(t, treatment)}</span>
            </label>)}
          </div>
        </fieldset>
        <fieldset className="postcard-group">
          <legend>{t.postcardDecorations} <span className="postcard-count">{formatMessage(t.postcardDecorationsCount, { count: design.decorations.length, max: MAX_DECORATIONS })}</span></legend>
          <div className="postcard-add-buttons">
            {/* Icons only; the name stays as the accessible name and the tooltip. */}
            {DECORATION_KINDS.map((kind) => <button key={kind} ref={(element) => { addButtonRefs.current[kind] = element }} type="button" className="postcard-add-button"
              disabled={full} onClick={() => add(kind)} aria-label={formatMessage(t.postcardAdd, { name: decorationName(t, kind) })}
              title={formatMessage(t.postcardAdd, { name: decorationName(t, kind) })} data-kind={kind}>
              <DecorationIcon kind={kind} />
            </button>)}
          </div>
          {full && <p className="postcard-note">{formatMessage(t.postcardDecorationsFull, { max: MAX_DECORATIONS })}</p>}
          {design.decorations.length > 0 && <p className="postcard-help">{t.postcardDecorationHelp}</p>}
          {selected && <button type="button" className="postcard-remove-button" onClick={() => remove(selected.id)}>
            {formatMessage(t.postcardRemove, { name: decorationLabel(t, selected.kind, selectedIndex) })}
          </button>}
        </fieldset>
        <div className="postcard-group postcard-message">
          <label htmlFor={`${idBase}-message`}>{t.postcardMessage}</label>
          <input id={`${idBase}-message`} type="text" value={design.message} autoComplete="off" spellCheck
            aria-describedby={`${idBase}-message-count`} onChange={(event) => changeMessage(event.target.value)} />
          <span id={`${idBase}-message-count`} className="postcard-count">{`${messageLength}/${MESSAGE_MAX_LENGTH}`}</span>
          {shownMessage && <p className="postcard-help">{t.postcardMessageMoveHelp}</p>}
        </div>
        <div className="postcard-actions">
          <button ref={previewButtonRef} type="button" className="postcard-primary" onClick={startPreview}>{t.postcardPreview}</button>
          <button type="button" onClick={startOver} disabled={!isDesignChanged(design)}>{t.postcardStartOver}</button>
        </div>
      </div>
    </div>
  }

  return (
    <dialog ref={dialogRef} className="postcard-studio" aria-modal="true" aria-labelledby={titleId} lang={LANG_ATTRIBUTE[locale]}
      onCancel={(event) => event.preventDefault()}>
      <div className="postcard-studio-panel" ref={panelRef}>
        <header className="postcard-studio-header">
          <h2 id={titleId} ref={headingRef} tabIndex={-1}>{t.postcardTitle}</h2>
          <button type="button" className="postcard-close-button" onClick={requestClose}>{t.postcardClose}</button>
        </header>
        <p className="postcard-not-saved">{t.postcardNotSaved}</p>
        {body}
        <p className="postcard-live" role="status" aria-live="polite">{announcement}</p>
      </div>
    </dialog>
  )
}
