import { createPortal } from 'react-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createLeafRenderPlan } from '../domain/leafRendering'
import { TREE_STAGE_BLUEPRINTS } from '../domain/treeStageBlueprints'
import { SEASONAL_LEAF_PALETTE } from '../domain/season'
import { useSeason } from '../components/tree/useSeason'
import type { Locale } from '../i18n/messages'
import type { GrowthMemory, GrowthSnapshot } from './growthMemory'
import { growthText, useReducedGrowthMotion } from './growthText'
import { reactToGrowth } from './growthReactions'
import { discoveryPositions, GROWTH_BATCH_SIZE, GROWTH_TIMING as T } from './growthPresentation'
import { glowLeaf, unfurlLeaf } from './leafEmergence'
import { GrowthMagic, type LeafMoment, type SandMoment } from './GrowthMagic'
import './growth.css'

type Phase = 'waiting' | 'answering' | 'sand' | 'bud' | 'opening' | 'glowing' | 'done'
export function GrowthReveal({ memory, snapshot, locale }: { memory: GrowthMemory; snapshot: GrowthSnapshot; locale: Locale }) {
  const [initial] = useState(snapshot)
  const [controlsHost] = useState(() => { const host = document.createElement('div'); host.className = 'growth-controls'; return host })
  const [pending] = useState(() => memory.pending(initial))
  const [remaining, setRemaining] = useState(pending)
  const [phase, setPhase] = useState<Phase>('waiting')
  const [selected, setSelected] = useState<string[]>([])
  const [sand, setSand] = useState<SandMoment | null>(null)
  const [moments, setMoments] = useState<LeafMoment[]>([])
  const [sound, setSound] = useState(false)
  const reduced = useReducedGrowthMotion()
  const season = useSeason()
  const layer = useRef<HTMLDivElement>(null)
  const timers = useRef(new Set<number>())
  const animations = useRef<Animation[]>([])
  const restore = useRef(new Map<SVGElement, string>())
  const reactions = useRef<(() => void)[]>([])
  const audio = useRef<AudioContext | null>(null)
  const playing = useRef(false)
  const t = growthText[locale]
  const plan = createLeafRenderPlan(initial.stage, initial.visible)
  const crown = TREE_STAGE_BLUEPRINTS[initial.stage].crownScale
  const animate = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    if (typeof element.animate === 'function') animations.current.push(element.animate(frames, options))
  }
  const stopEffects = useCallback(() => {
    timers.current.forEach(id => window.clearTimeout(id)); timers.current = new Set()
    animations.current.forEach(animation => animation.cancel()); animations.current = []
    reactions.current.forEach(cleanup => cleanup()); reactions.current = []
    if (audio.current) { void audio.current.close().catch(() => {}); audio.current = null }
    playing.current = false
  }, [])
  const restoreLeaves = useCallback(() => {
    restore.current.forEach((visibility, leaf) => { leaf.style.visibility = visibility }); restore.current = new Map()
  }, [])
  const cancel = useCallback(() => { stopEffects(); restoreLeaves() }, [stopEffects, restoreLeaves])
  const finish = useCallback(() => {
    cancel(); memory.acknowledge(initial)
    setRemaining([]); setMoments([]); setSand(null); setSelected([]); setPhase('done')
  }, [cancel, initial, memory])
  useLayoutEffect(() => {
    const world = layer.current?.closest<HTMLElement>('.music-friends-world')
    const previousHeadroom = world?.style.getPropertyValue('--growth-headroom') ?? ''
    // Controls stay outside the actual illustration plane and visiting spirits.
    if (world) world.parentElement?.insertBefore(controlsHost, world.nextSibling)
    const tree = world?.querySelector('.music-tree')
    const align = () => {
      if (!tree || !world || !layer.current) return
      const bounds = tree.getBoundingClientRect(), outer = world.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      const noteY = discoveryPositions(initial.stage, initial.visible, 1)[0].y
      world.style.setProperty('--growth-headroom', `${Math.max(0, 37 - noteY * bounds.width / 400)}px`)
      Object.assign(layer.current.style, { left: `${bounds.left - outer.left}px`, top: `${bounds.top - outer.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`, right: 'auto', bottom: 'auto' })
    }
    align()
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(align) : null
    if (tree && world) { resize?.observe(tree); resize?.observe(world) }
    for (const id of pending) {
      const leaf = world?.querySelector<SVGElement>(`.tree-leaves [data-slot="${id}"]`)
      if (leaf) { restore.current.set(leaf, leaf.style.visibility); leaf.style.visibility = 'hidden' }
    }
    return () => { resize?.disconnect(); cancel(); controlsHost.remove(); if (world) { if (previousHeadroom) world.style.setProperty('--growth-headroom', previousHeadroom); else world.style.removeProperty('--growth-headroom') } }
  }, [cancel, controlsHost, initial, pending])
  useEffect(() => {
    const interrupted = () => {
      if (!playing.current) return
      cancel(); setRemaining(memory.pending(initial)); setMoments([]); setSand(null); setSelected([]); setPhase('waiting')
    }
    // An interrupted session shows the ordinary tree; unfinished discoveries remain available.
    const hidden = () => { if (document.visibilityState === 'hidden') interrupted() }
    const preference = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    const motionChanged = () => { if (preference?.matches && playing.current) finish() }
    window.addEventListener('blur', interrupted)
    document.addEventListener('visibilitychange', hidden)
    preference?.addEventListener?.('change', motionChanged)
    return () => {
      window.removeEventListener('blur', interrupted)
      document.removeEventListener('visibilitychange', hidden)
      preference?.removeEventListener?.('change', motionChanged)
    }
  }, [cancel, finish, initial, memory])
  const later = (callback: () => void, delay: number) => {
    const id = window.setTimeout(() => { timers.current.delete(id); if (playing.current) callback() }, delay)
    timers.current.add(id)
  }
  const piano = (index: number) => {
    if (!sound || typeof AudioContext === 'undefined') return
    try {
      const context = audio.current ?? new AudioContext()
      audio.current = context
      void context.resume().catch(() => {})
      const note = [261.63, 329.63, 392][index % 3]
      for (const [multiple, volume] of [[1, .045], [2, .012], [3, .005]]) {
        const oscillator = context.createOscillator(), gain = context.createGain()
        oscillator.type = 'sine'; oscillator.frequency.value = note * multiple
        gain.gain.setValueAtTime(0, context.currentTime)
        gain.gain.linearRampToValueAtTime(volume, context.currentTime + .012)
        gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + 1.25)
        oscillator.connect(gain); gain.connect(context.destination)
        oscillator.start(); oscillator.stop(context.currentTime + 1.3)
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
      }
    } catch { /* Optional sound never prevents discovery. */ }
  }
  const groups = remaining.length > GROWTH_BATCH_SIZE ? [remaining.slice(0, GROWTH_BATCH_SIZE)] : remaining.map(id => [id])
  const positions = discoveryPositions(initial.stage, initial.visible, groups.length)
  const start = (ids: string[], index: number) => {
    if (playing.current) return
    if (reduced || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) { finish(); return }
    const world = layer.current?.closest('.music-friends-world')
    if (!world) { finish(); return }
    const slots = ids.map(id => plan.leaves.find(slot => slot.id === id)).filter(slot => slot !== undefined)
    if (!slots.length) { finish(); return }
    // A resumed discovery may follow a blur which restored the ordinary artwork.
    for (const id of remaining) {
      const leaf = world.querySelector<SVGElement>(`.tree-leaves [data-slot="${id}"]`)
      if (leaf) { if (!restore.current.has(leaf)) restore.current.set(leaf, leaf.style.visibility); leaf.style.visibility = 'hidden' }
    }
    playing.current = true; piano(index); setSelected(ids); setPhase('answering')
    const root = (x: number, y: number) => ({ x: 200 + (x - 200) * crown.x, y: 410 + (y - 410) * crown.y })
    const first = slots[0], target = root(first.attachmentX, first.attachmentY)
    const colors = SEASONAL_LEAF_PALETTE[season][first.color]
    later(() => { setPhase('sand'); setSand({ from: positions[index], to: target, color: colors.mid }) }, T.answer)
    later(() => setSand(null), T.answer + T.sand)
    const update = (id: string, state: LeafMoment['state']) => setMoments(previous => previous.map(moment => moment.id === id ? { ...moment, state } : moment))
    slots.forEach((slot, order) => {
      const at = T.answer + T.sand + order * (T.bud + T.unfurl + T.gap)
      const colors = SEASONAL_LEAF_PALETTE[season][slot.color]
      const anchor = root(slot.attachmentX, slot.attachmentY)
      const blade = root(slot.attachmentX + (slot.x - slot.attachmentX) * plan.leafScale, slot.attachmentY + (slot.y - slot.attachmentY) * plan.leafScale)
      later(() => {
        setPhase('bud')
        setMoments(previous => [...previous, { id: slot.id, state: 'bud', anchor, blade, color: colors.mid, light: colors.light }])
      }, at)
      later(() => {
        setPhase('opening'); update(slot.id, 'opening')
        const leaf = world.querySelector<SVGElement>(`.tree-leaves [data-slot="${slot.id}"]`)
        if (leaf) leaf.style.visibility = restore.current.get(leaf) ?? ''
        unfurlLeaf(world, slot, colors, animate)
      }, at + T.bud)
      later(() => {
        setPhase('glowing'); update(slot.id, 'glowing'); glowLeaf(world, slot.id, colors, animate)
        if (order === slots.length - 1) reactions.current.push(reactToGrowth(world, anchor.x, anchor.y, animate))
      }, at + T.bud + T.unfurl)
      later(() => {
        // Presentation completion only; never save practice or award leaves here.
        memory.acknowledgePartial(initial, [slot.id]); update(slot.id, 'complete')
      }, at + T.bud + T.unfurl + T.glow)
    })
    const end = T.answer + T.sand + (slots.length - 1) * (T.bud + T.unfurl + T.gap) + T.bud + T.unfurl + T.glow
    later(() => {
      stopEffects()
      const next = memory.pending(initial)
      if (!next.length) restoreLeaves()
      setRemaining(next); setMoments([]); setSelected([]); setPhase(next.length ? 'waiting' : 'done')
    }, end)
  }
  if (!remaining.length && !memory.failed) return null
  return <><div ref={layer} className="growth-layer" data-phase={phase}>
    <GrowthMagic sand={sand} moments={moments} />
    {groups.map((ids, index) => {
      const active = selected.includes(ids[0])
      if (active && phase !== 'answering' && phase !== 'sand') return null
      const slot = plan.leaves.find(s => s.id === ids[0])!
      return <button key={ids[0]} type="button" className={`growth-note${active ? ' growth-note-chosen' : ''}`} disabled={phase !== 'waiting'} aria-label={ids.length > 1 ? `${t.group} (${ids.length})` : t.note}
        style={{ left: `${positions[index].x / 4}%`, top: `${positions[index].y / 4.6}%`, '--note-color': SEASONAL_LEAF_PALETTE[season][slot.color].mid, '--note-ink': SEASONAL_LEAF_PALETTE[season][slot.color].deep, '--note-delay': `${index * -.8}s` } as CSSProperties}
        onClick={() => start(ids, index)}><span aria-hidden="true">{['♪', '♫', '♩'][index % 3]}<i>✧</i><i>·</i><i>✦</i></span></button>
    })}
  </div>{createPortal(<div className="growth-tools">
      {remaining.length > 0 && <><label><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} />{t.sound}</label><button type="button" onClick={finish}>{t.skip}</button></>}
      <span className="growth-announcement" role="status">{memory.failed ? t.memory : phase === 'done' ? t.done : t.ready}</span>
    </div>, controlsHost)}</>
}
