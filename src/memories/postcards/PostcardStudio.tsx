// The Postcard Studio: a temporary, memory-only card editor.
//
// Opening the studio captures the child's actual Music Tree once through the
// accepted E0 hook. That frozen capture is the card's only source: editing and
// exporting never read the repository again, so later practice cannot change
// an open card. The design lives in this component's state and is discarded
// when it unmounts. The live card is the preview: after every change the same
// card is composed as a PNG in the background, so one tap shares or downloads
// exactly what is shown (postcardExport.ts). Music Tree keeps no copy.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { formatMessage, LANG_ATTRIBUTE, MESSAGES, type Locale, type Messages } from '../../i18n/messages'
import { TreeSnapshotCancelledError } from '../snapshotImage'
import { useTreeMemoryCapture } from '../treeMemoryCapture'
import { assertSnapshotContextEligible, describeTreeSnapshot, type TreeSnapshot, type TreeSnapshotContext } from '../treeSnapshot'
import { composePostcardPng, treeFor, type PostcardTree } from './composePostcard'
import { DecorationIcon, MESSAGE_SELECTION, PostcardCard, PostcardFrame } from './PostcardCard'
import { browserSavePlatform, detectSaveRoute, downloadPostcard, openSystemMenu, postcardFile, postcardFileName } from './postcardExport'
import {
  CARD_HEIGHT, CARD_WIDTH, DECORATION_KINDS, designReducer, displayMessage, FRAMES, INITIAL_DESIGN, isDesignChanged, MAX_DECORATIONS,
  MOVE_STEP, MOVE_STEP_LARGE, SCENE_COLLECTIONS, SCENE_PAINT, SCENES, signatureVisible, type DecorationKind, type FrameId, type PostcardDesign, type SceneCollectionId, type SceneId,
} from './postcardDesign'
import { usePostcardEnvironment } from './postcardEnvironment'
import { SCENE_IMAGES } from './postcardScenes'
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

type Source = { snapshot: TreeSnapshot; tree: PostcardTree; urls: { plain: string; winter: string } }
/** The exported picture of one exact design. After a change it is simply not the current one any more. */
type Exported = { design: PostcardDesign; attempt: number; result: { png: Blob; url: string } | null }
type Notice = { text: string; alert?: boolean }
const TABS = ['scene', 'frame', 'decor', 'text'] as const
type Tab = typeof TABS[number]

/** The card is composed once it has been left unchanged for this long. */
export const COMPOSE_DELAY_MS = 300
/** How much of the next thumbnail stays visible beside a scene scrolled into view (px). */
const SCENE_PEEK = 24
/** A second Download click within this time is ignored (accidental double click). */
export const DOWNLOAD_GUARD_MS = 1500
const NOTICE_MS = 3500
const ALERT_MS = 9000
/** With the message field focused, less visible height than this means an on-screen keyboard. */
const KEYBOARD_HEIGHT = 520

const decorationName = (t: Messages, kind: DecorationKind) => ({
  star: t.postcardDecorationStar, note: t.postcardDecorationNote, notes: t.postcardDecorationNotes, ribbon: t.postcardDecorationRibbon,
  snowflake: t.postcardDecorationSnowflake, heart: t.postcardDecorationHeart, smiley: t.postcardDecorationSmiley,
  diamond: t.postcardDecorationDiamond, flower: t.postcardDecorationFlower,
})[kind]
// Language-neutral formats, so they are not locale messages.
const decorationLabel = (t: Messages, kind: DecorationKind, index: number) => `${decorationName(t, kind)} ${index + 1}`
const sceneName = (t: Messages, scene: SceneId) => ({
  spring: t.postcardSceneSpring, summer: t.postcardSceneSummer, autumn: t.postcardSceneAutumn, winter: t.postcardSceneWinter,
  night: t.postcardSceneNight, christmas: t.postcardSceneChristmas, ice: t.postcardSceneIce, garden: t.postcardSceneGarden,
  lavender: t.postcardSceneLavender, enchanted: t.postcardSceneEnchanted, sunset: t.postcardSceneSunset, celestial: t.postcardSceneCelestial,
})[scene]
const collectionName = (t: Messages, collection: SceneCollectionId) => ({ natural: t.postcardCollectionNatural, magical: t.postcardCollectionMagical })[collection]
const frameName = (t: Messages, frame: FrameId) => ({ leaves: t.postcardFrameLeaves, line: t.postcardFrameLine, blossoms: t.postcardFrameBlossoms, none: t.postcardFrameNone })[frame]
const tabName = (t: Messages, tab: Tab) => ({ scene: t.postcardTabScene, frame: t.postcardTabFrame, decor: t.postcardTabDecor, text: t.postcardTabText })[tab]

type PostcardStudioProps = PostcardAccess & { onClose: () => void }

export function PostcardStudio({ context, locale, onClose }: PostcardStudioProps) {
  const t = MESSAGES[locale]
  const environment = usePostcardEnvironment()
  const capture = useTreeMemoryCapture(context, { imageEnvironment: environment.captureImage, subject: true })
  const idBase = useId().replace(/[^a-zA-Z0-9-]/g, '')
  const titleId = `${idBase}-postcard-title`
  const [source, setSource] = useState<Source | null>(null)
  const [captureFailed, setCaptureFailed] = useState(false)
  const [captureAttempt, setCaptureAttempt] = useState(0)
  const [design, dispatch] = useReducer(designReducer, INITIAL_DESIGN)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('scene')
  const [exported, setExported] = useState<Exported | null>(null)
  const [exportAttempt, setExportAttempt] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloadGuard, setDownloadGuard] = useState(false)
  const platform = useMemo(() => (environment.savePlatform ?? browserSavePlatform)(), [environment])
  const [route, setRoute] = useState(() => detectSaveRoute(platform))
  const dialogRef = useRef<HTMLDialogElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const scenesRef = useRef<HTMLDivElement>(null)
  const addButtonRefs = useRef<Partial<Record<DecorationKind, HTMLButtonElement | null>>>({})
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})
  const mounted = useRef(true)
  /** The dragged decoration, or the message with the grab point's offset from its centre. */
  const drag = useRef<{ id: string; pointerId: number; offsetX: number; offsetY: number } | null>(null)
  const focusAfterRender = useRef<string | null>(null)

  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // One capture per opening (and per deliberate retry). The E0 hook cancels it
  // when the context or provider goes away; a late result is ignored here.
  useEffect(() => {
    let live = true
    capture().then(({ snapshot, png, winterPng = png }) => {
      if (!live) return
      setSource({ snapshot, tree: { plain: png, winter: winterPng }, urls: { plain: URL.createObjectURL(png), winter: URL.createObjectURL(winterPng) } })
    }, (error: unknown) => {
      if (!live || error instanceof TreeSnapshotCancelledError) return
      setCaptureFailed(true)
    })
    return () => { live = false }
  }, [capture, captureAttempt])
  useEffect(() => {
    if (!source) return
    // The other scenes appear at once when they are chosen.
    for (const scene of SCENES) new Image().src = SCENE_IMAGES[scene].full
    return () => { URL.revokeObjectURL(source.urls.plain); URL.revokeObjectURL(source.urls.winter) }
  }, [source])

  // The export follows the live card: composed in the background shortly after
  // each change, so sharing starts directly from the tap (browsers require it).
  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      composePostcardPng(design, source.tree, { signal: controller.signal, environment }).then((png) => {
        if (!controller.signal.aborted) setExported({ design, attempt: exportAttempt, result: { png, url: URL.createObjectURL(png) } })
      }, () => {
        if (!controller.signal.aborted) setExported({ design, attempt: exportAttempt, result: null })
      })
    }, COMPOSE_DELAY_MS)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [source, design, environment, exportAttempt])
  useEffect(() => {
    const url = exported?.result?.url
    if (url) return () => URL.revokeObjectURL(url)
  }, [exported])
  const current = exported?.design === design && exported.attempt === exportAttempt ? exported : null
  const ready = current?.result ?? null
  const exportFailed = current !== null && ready === null

  // On phones the scenes are one row to swipe, on low screens one row per collection: keep the chosen one in view.
  const loaded = source !== null
  useLayoutEffect(() => {
    const chosen = scenesRef.current?.querySelector('input:checked')?.parentElement
    for (const row of chosen ? [chosen.parentElement, scenesRef.current] : []) {
      if (!row || row.scrollWidth <= row.clientWidth) continue
      const view = row.getBoundingClientRect()
      const item = chosen!.getBoundingClientRect()
      if (item.left < view.left) row.scrollLeft -= view.left - item.left + SCENE_PEEK
      else if (item.right > view.right) row.scrollLeft += item.right - view.right + SCENE_PEEK
    }
  }, [tab, design.scene, loaded])

  // Short notices leave by themselves; nothing stays on the card.
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), notice.alert ? ALERT_MS : NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!downloadGuard) return
    const timer = window.setTimeout(() => setDownloadGuard(false), DOWNLOAD_GUARD_MS)
    return () => window.clearTimeout(timer)
  }, [downloadGuard])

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
        .filter((element) => element.tabIndex >= 0 && !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked))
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

  // Keeps the studio inside the visible part of the screen: an on-screen
  // keyboard shrinks the visual viewport (and iOS also scrolls it), not the page.
  useEffect(() => {
    const dialog = dialogRef.current
    const viewport = window.visualViewport
    if (!dialog || !viewport) return
    const update = () => {
      // While the page is pinch-zoomed, the viewport is a detail of it: keep the normal size.
      const zoomed = viewport.scale > 1.01
      const height = zoomed ? window.innerHeight : viewport.height
      dialog.style.setProperty('--studio-height', `${Math.round(height)}px`)
      dialog.style.setProperty('--studio-top', `${Math.round(zoomed ? 0 : viewport.offsetTop)}px`)
      const typing = document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'text'
      if (typing && height < KEYBOARD_HEIGHT) dialog.dataset.keyboard = 'open'
      else delete dialog.dataset.keyboard
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])

  // Focus a decoration (or the first Add button) after one was removed.
  useEffect(() => {
    const target = focusAfterRender.current
    if (target === null) return
    focusAfterRender.current = null
    const decoration = target ? svgRef.current?.querySelector<SVGGElement>(`[data-decoration-id="${target}"]`) : null
    ;(decoration ?? addButtonRefs.current[DECORATION_KINDS[0]])?.focus()
  })

  const shareOrDownload = () => {
    if (menuOpen || downloadGuard) return
    if (exportFailed) { setExportAttempt((value) => value + 1); return }
    const panel = panelRef.current
    if (!ready || !panel) return
    const fileName = postcardFileName()
    if (route === 'download') {
      try { downloadPostcard(ready.url, fileName, panel) } catch { setNotice({ text: t.postcardDownloadFailed, alert: true }); return }
      setDownloadGuard(true)
      setNotice({ text: t.postcardDownloadStarted })
      return
    }
    setNotice(null)
    setMenuOpen(true)
    // Requested synchronously inside this tap (the system needs the gesture).
    // A closed menu says nothing about what was chosen, so nothing is claimed.
    openSystemMenu(postcardFile(ready.png, fileName), platform).then(() => {
      if (mounted.current) setMenuOpen(false)
    }, () => {
      if (!mounted.current) return
      setMenuOpen(false)
      setRoute('download')
      setNotice({ text: t.postcardShareFailed, alert: true })
    })
  }

  /** Picking something on the card also opens its controls. */
  const select = (id: string) => { setSelectedId(id); setTab(id === MESSAGE_SELECTION ? 'text' : 'decor') }
  const openTab = (next: Tab) => {
    setTab(next)
    // A selection belongs to its own tab, so a tap on the card moves nothing unexpectedly.
    if (next !== (selectedId === MESSAGE_SELECTION ? 'text' : 'decor')) setSelectedId(null)
  }
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.indexOf(tab)
    const targets: Record<string, Tab> = { ArrowRight: TABS[(index + 1) % TABS.length], ArrowLeft: TABS[(index + TABS.length - 1) % TABS.length], Home: TABS[0], End: TABS[TABS.length - 1] }
    const next = targets[event.key]
    if (!next) return
    event.preventDefault()
    openTab(next)
    tabRefs.current[next]?.focus()
  }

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
      select(id)
      event.currentTarget.focus()
      drag.current = { id, pointerId: event.pointerId, offsetX: 0, offsetY: 0 }
      svgRef.current?.setPointerCapture?.(event.pointerId)
    },
    onDecorationKeyDown: (id: string, event: KeyboardEvent<SVGGElement>) => {
      const step = event.shiftKey ? MOVE_STEP_LARGE : MOVE_STEP
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (moves[event.key]) {
        event.preventDefault()
        select(id)
        dispatch({ type: 'nudge', id, dx: moves[event.key][0], dy: moves[event.key][1] })
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        remove(id)
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        select(id)
      }
    },
    onDecorationFocus: (id: string) => select(id),
    onMessagePointerDown: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      event.preventDefault()
      select(MESSAGE_SELECTION)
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
        select(MESSAGE_SELECTION)
        dispatch({ type: 'messageNudge', dx: moves[event.key][0], dy: moves[event.key][1] })
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        select(MESSAGE_SELECTION)
      }
    },
    onMessageFocus: () => select(MESSAGE_SELECTION),
  }

  const selected = design.decorations.find((item) => item.id === selectedId) ?? null
  const full = design.decorations.length >= MAX_DECORATIONS
  const paint = SCENE_PAINT[design.scene]
  const busy = !ready && !exportFailed
  const tabId = (name: Tab) => `${idBase}-tab-${name}`
  const panelId = `${idBase}-tabpanel`
  const hintId = `${idBase}-share-hint`

  let controls: ReactNode
  if (tab === 'scene') {
    controls = <div ref={scenesRef} className="postcard-collections" role="radiogroup" aria-label={t.postcardTabScene}>
      {(Object.keys(SCENE_COLLECTIONS) as SceneCollectionId[]).map((collection) => <div key={collection} className="postcard-collection" role="group" aria-labelledby={`${idBase}-${collection}`}>
        <h3 id={`${idBase}-${collection}`}>{collectionName(t, collection)}</h3>
        <div className="postcard-scenes">
          {SCENE_COLLECTIONS[collection].map((scene) => <label key={scene} className="postcard-choice">
            <input type="radio" name={`${idBase}-scene`} value={scene} checked={design.scene === scene} onChange={() => dispatch({ type: 'scene', scene })} />
            <span className="postcard-thumb"><img src={SCENE_IMAGES[scene].thumb} alt="" width="168" height="168" draggable={false} /></span>
            <span>{sceneName(t, scene)}</span>
          </label>)}
        </div>
      </div>)}
    </div>
  } else if (tab === 'frame') {
    controls = <div className="postcard-choices" role="radiogroup" aria-label={t.postcardTabFrame}>
      {FRAMES.map((frame) => <label key={frame} className="postcard-choice">
        <input type="radio" name={`${idBase}-frame`} value={frame} checked={design.frame === frame} onChange={() => dispatch({ type: 'frame', frame })} />
        {/* The top-left part of the real frame, large enough to recognize. */}
        <span className="postcard-thumb"><svg viewBox="0 0 250 350" aria-hidden="true" focusable="false" style={{ background: paint.paper }}><PostcardFrame frame={frame} color={paint.signature} /></svg></span>
        <span>{frameName(t, frame)}</span>
      </label>)}
    </div>
  } else if (tab === 'decor') {
    controls = <div className="postcard-palette">
      {/* Icons only; the name stays as the accessible name and the tooltip. */}
      {DECORATION_KINDS.map((kind) => <button key={kind} ref={(element) => { addButtonRefs.current[kind] = element }} type="button" className="postcard-icon-button"
        aria-disabled={full || undefined} onClick={() => add(kind)} aria-label={formatMessage(t.postcardAdd, { name: decorationName(t, kind) })}
        title={formatMessage(t.postcardAdd, { name: decorationName(t, kind) })} data-kind={kind}>
        <DecorationIcon kind={kind} />
      </button>)}
      <button type="button" className="postcard-icon-button" disabled={!selected} onClick={() => selected && remove(selected.id)} title={t.postcardRemoveSelected}
        aria-label={selected ? formatMessage(t.postcardRemove, { name: decorationLabel(t, selected.kind, design.decorations.indexOf(selected)) }) : t.postcardRemoveSelected}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5" /></svg>
      </button>
    </div>
  } else {
    controls = <div className="postcard-text">
      <input type="text" value={design.message} autoComplete="off" spellCheck enterKeyHint="done" aria-label={t.postcardMessage} placeholder={t.postcardMessage}
        onChange={(event) => changeMessage(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
      <label className="postcard-signature">
        <input type="checkbox" checked={design.signature} onChange={(event) => dispatch({ type: 'signature', show: event.target.checked })} />
        <span>{design.signature && !signatureVisible(design) ? t.postcardSignatureCovered : t.postcardSignatureShow}</span>
      </label>
    </div>
  }

  return (
    <dialog ref={dialogRef} className="postcard-studio" aria-modal="true" aria-labelledby={titleId} lang={LANG_ATTRIBUTE[locale]}
      onCancel={(event) => event.preventDefault()}>
      <div className="postcard-studio-panel" ref={panelRef}>
        <header className="postcard-studio-header">
          <button type="button" className="postcard-icon-button" onClick={requestClose} aria-label={t.postcardClose} title={t.postcardClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <h2 id={titleId} ref={headingRef} tabIndex={-1}>{t.postcardTitle}</h2>
          {source && <>
            <button type="button" className="postcard-icon-button" onClick={startOver} disabled={!isDesignChanged(design)} aria-label={t.postcardStartOver} title={t.postcardStartOver}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5v5h5M5.6 10A7.5 7.5 0 1 1 4.8 14" /></svg>
            </button>
            <button type="button" className="postcard-primary" aria-disabled={busy || menuOpen || downloadGuard || undefined} aria-busy={busy || undefined}
              aria-describedby={route === 'share' ? hintId : undefined} onClick={shareOrDownload}>{route === 'share' ? t.postcardShareSave : t.postcardDownload}</button>
            {route === 'share' && <span id={hintId} hidden>{t.postcardShareHint}</span>}
          </>}
        </header>
        {source
          ? <>
            <div className="postcard-stage">
              <PostcardCard design={design} pictures={{ background: SCENE_IMAGES[design.scene].full, subject: treeFor(design, source.urls) }} idPrefix={`${idBase}-postcard-`}
                label={`${t.postcardCardLabel}: ${sceneName(t, design.scene)}. ${describeTreeSnapshot(source.snapshot)}`} editor={editor} />
            </div>
            <div className="postcard-tabs" role="tablist" aria-label={t.postcardTabs}>
              {TABS.map((name) => <button key={name} ref={(element) => { tabRefs.current[name] = element }} type="button" role="tab" id={tabId(name)} aria-controls={panelId}
                aria-selected={tab === name} tabIndex={tab === name ? 0 : -1} onClick={() => openTab(name)} onKeyDown={onTabKeyDown}>{tabName(t, name)}</button>)}
            </div>
            <div className="postcard-controls" role="tabpanel" id={panelId} aria-labelledby={tabId(tab)}>{controls}</div>
          </>
          : captureFailed
            ? <div className="postcard-state"><p role="alert">{t.postcardCaptureFailed}</p><button type="button" className="postcard-primary"
              onClick={() => { setCaptureFailed(false); setCaptureAttempt((value) => value + 1) }}>{t.postcardRetry}</button></div>
            : <div className="postcard-state"><p role="status">{t.postcardCapturing}</p></div>}
        {exportFailed
          ? <p className="postcard-notice" role="alert">{t.postcardRenderFailed}</p>
          : notice && <p className="postcard-notice" role={notice.alert ? 'alert' : 'status'}>{notice.text}</p>}
        <p className="postcard-live" role="status" aria-live="polite">{announcement}</p>
      </div>
    </dialog>
  )
}
