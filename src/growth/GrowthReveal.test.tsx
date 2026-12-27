// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createLocalRepository } from '../data/localRepository'
import { createMemoryStorage } from '../storage/scopedStorage'
import { createLeafRenderPlan } from '../domain/leafRendering'
import { GrowthReveal } from './GrowthReveal'
import { createGrowthMemory, type GrowthSnapshot } from './growthMemory'
let reduced = false
const animations: { element: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> }[] = []
const snap = (n: number): GrowthSnapshot => ({ childId: 'child_001', stage: 1, visible: n, events: Array.from({ length: n - 2 }, (_, i) => `event-${i}`), slots: createLeafRenderPlan(1, n).leaves.map(s => s.id) })
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))
function mount(n = 3, storage = createMemoryStorage()) {
  const memory = createGrowthMemory(storage, snap(2))
  const current = snap(n)
  const view = render(<div className="music-friends-world">
    <svg className="music-tree"><g className="tree-branches">{[...new Set(createLeafRenderPlan(1, n).leaves.map(s => s.branchId))].map(id => <g data-branch={id} key={id}><path /></g>)}</g><g className="tree-leaves">{createLeafRenderPlan(1, n).leaves.map(s => <g data-slot={s.id} data-branch={s.branchId} key={s.id}><path className="leaf-twig" /><circle className="leaf-attachment" /><g className="crystal-leaf"><path className="leaf-silhouette" /><path className="leaf-vein" /><path className="leaf-facet" /></g></g>)}</g></svg>
    <GrowthReveal memory={memory} snapshot={current} locale="en" />
  </div>)
  return { memory, current, storage, ...view }
}
beforeEach(() => {
  vi.useFakeTimers(); reduced = false; animations.length = 0
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  if (typeof Element.prototype.animate !== 'function') Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: vi.fn() })
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, frames, options) {
    const animation = { element: this, frames: frames as Keyframe[], options: options as KeyframeAnimationOptions, cancel: vi.fn() }
    animations.push(animation)
    return animation as unknown as Animation
  })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('waits for discovery, unfurls a real leaf, glows exactly two seconds, then remains still', () => {
  const { memory, current } = mount()
  const leaf = document.querySelector<SVGElement>(`[data-slot="${current.slots[2]}"]`)!
  expect(leaf.style.visibility).toBe('hidden')
  const note = screen.getByRole('button', { name: 'Discover a new leaf' })
  fireEvent.click(note); fireEvent.click(note)
  expect(document.querySelector('.growth-layer')?.getAttribute('data-phase')).toBe('answering')
  tick(200)
  expect(document.querySelector('.growth-sand')).not.toBeNull()
  expect(document.querySelector('.growth-trail')).toBeNull()
  expect(document.querySelector('animateMotion')).toBeNull()
  tick(450)
  expect(leaf.style.visibility).toBe('hidden')
  expect(document.querySelector('[data-moment="bud"]')).not.toBeNull()
  tick(300)
  expect(leaf.style.visibility).toBe('')
  expect(document.querySelector('.growth-layer')?.getAttribute('data-phase')).toBe('opening')
  tick(2400)
  expect(document.querySelector('.growth-layer')?.getAttribute('data-phase')).toBe('glowing')
  expect(animations.some(a => a.options.duration === 2000)).toBe(true)
  tick(1999)
  expect(document.querySelector('.growth-layer')?.getAttribute('data-phase')).toBe('glowing')
  tick(1)
  expect(animations.filter(a => a.element.matches('.tree-leaves [data-slot], .tree-branches > [data-branch]'))).toHaveLength(0)
  expect(memory.pending(current)).toEqual([])
  expect(document.querySelector('.growth-layer')).toBeNull()
})
it('reveals long absences progressively in short batches of at most three', () => {
  const { memory, current } = mount(15)
  expect(screen.getAllByRole('button', { name: /Discover/ })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Discover your new leaves (3)' }))
  tick(650)
  expect(document.querySelectorAll('[data-moment="bud"]')).toHaveLength(1)
  tick(2700)
  expect(document.querySelectorAll('[data-moment="glowing"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-moment="bud"]')).toHaveLength(0)
  tick(200)
  expect(document.querySelectorAll('[data-moment="bud"]')).toHaveLength(1)
  tick(1800)
  expect(memory.pending(current)).toHaveLength(12)
  tick(5800)
  expect(memory.pending(current)).toHaveLength(10)
  expect((screen.getByRole('button', { name: 'Discover your new leaves (3)' }) as HTMLButtonElement).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
  expect(memory.pending(current)).toEqual([])
})
it('allows separate discoveries for a few new leaves', () => {
  const { memory, current } = mount(4)
  expect(screen.getAllByRole('button', { name: 'Discover a new leaf' })).toHaveLength(2)
  fireEvent.click(screen.getAllByRole('button', { name: 'Discover a new leaf' })[0])
  tick(5350)
  expect(screen.getAllByRole('button', { name: 'Discover a new leaf' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(5350)
  expect(memory.pending(current)).toEqual([])
})
it('skips safely and immediately restores the real tree', () => {
  const { memory, current } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
  expect(memory.pending(current)).toEqual([])
  expect(document.querySelector('[data-slot][style*="hidden"]')).toBeNull()
  tick(10000)
  expect(document.querySelector('.growth-layer')).toBeNull()
})
it('uses an immediate reveal with reduced motion and no animation', () => {
  reduced = true
  const { memory, current } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  expect(memory.pending(current)).toEqual([])
  expect(animations).toHaveLength(0)
})
it('cancels on unmount and offers unfinished growth again on re-entry', () => {
  const { memory, current, unmount } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(1300)
  unmount(); tick(10000)
  expect(memory.pending(current)).toHaveLength(1)
  expect(animations.every(a => a.cancel.mock.calls.length > 0)).toBe(true)
})
it('restores leaves and cancels outstanding work when the window is interrupted', () => {
  const { memory, current } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(100)
  act(() => window.dispatchEvent(new Event('blur')))
  tick(10000)
  expect(memory.pending(current)).toHaveLength(1)
  expect(document.querySelector('[data-slot][style*="hidden"]')).toBeNull()
  expect(document.querySelector('.growth-layer')?.getAttribute('data-phase')).toBe('waiting')
})
it('does not change practice or rewards on discovery, repeated taps, skip or reload', () => {
  const storage = createMemoryStorage()
  const repository = createLocalRepository(storage)
  const first = render(<RepositoryProvider repository={repository}><App familyLocale="en" growthStorage={storage} /></RepositoryProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Save & Show Tree' }))
  const saved = repository.exportBackupJson()
  expect(repository.getPracticeRecords()).toHaveLength(1)
  const note = screen.getByRole('button', { name: 'Discover a new leaf' })
  fireEvent.click(note); fireEvent.click(note)
  fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
  expect(repository.exportBackupJson()).toBe(saved)
  first.unmount()
  const reopened = createLocalRepository(storage)
  render(<RepositoryProvider repository={reopened}><App familyLocale="en" growthStorage={storage} /></RepositoryProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Show tree' }))
  expect(screen.queryByRole('button', { name: 'Discover a new leaf' })).toBeNull()
  expect(reopened.exportBackupJson()).toBe(saved)
})


it('plays an optional tone only after a discovery tap and closes audio on skip', () => {
  const oscillator = { frequency: { value: 0 }, type: '', connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null }
  const gain = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }
  const close = vi.fn(async () => {})
  const context = { currentTime: 0, destination: {}, resume: vi.fn(async () => {}), close, createOscillator: vi.fn(() => ({ ...oscillator, frequency: { value: 0 } })), createGain: vi.fn(() => gain) }
  const Constructor = vi.fn(function () { return context })
  vi.stubGlobal('AudioContext', Constructor)
  mount()
  expect(Constructor).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Piano sound' }))
  expect(Constructor).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  expect(context.createOscillator).toHaveBeenCalledTimes(3)
  fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
  expect(close).toHaveBeenCalledOnce()
})

it('does not reoffer a completed leaf when a later note is interrupted', () => {
  const { memory, current } = mount(4)
  fireEvent.click(screen.getAllByRole('button', { name: 'Discover a new leaf' })[0])
  tick(5350)
  expect(memory.pending(current)).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(100)
  act(() => window.dispatchEvent(new Event('blur')))
  expect(screen.getAllByRole('button', { name: 'Discover a new leaf' })).toHaveLength(1)
})


it('aligns the flight and note plane with the actual centered SVG at responsive widths', () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('music-tree')) return { left: 110, top: 20, width: 430, height: 494.5 } as DOMRect
    return { left: 0, top: 20, width: 650, height: 494.5 } as DOMRect
  })
  mount()
  const plane = document.querySelector<HTMLElement>('.growth-layer')!
  expect(plane.style.left).toBe('110px')
  expect(plane.style.width).toBe('430px')
  expect(plane.style.height).toBe('494.5px')
  expect(document.querySelector('.growth-tools')!.closest('.music-friends-world')).toBeNull()
})

it('remembers each finished leaf inside a batch when the next leaf is interrupted', () => {
  const { memory, current } = mount(7)
  fireEvent.click(screen.getByRole('button', { name: 'Discover your new leaves (3)' }))
  tick(5349)
  expect(memory.pending(current)).toHaveLength(5)
  tick(1)
  expect(memory.pending(current)).toHaveLength(4)
  act(() => window.dispatchEvent(new Event('blur')))
  tick(10000)
  expect(memory.pending(current)).toHaveLength(4)
  expect(document.querySelectorAll('[data-growth-leaf]')).toHaveLength(0)
})

it('unfolds artwork layers without scaling the adaptive outer leaf group', () => {
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(950)
  const unfolding = animations.filter(a => a.options.duration === 2400)
  expect(unfolding.length).toBeGreaterThanOrEqual(3)
  expect(unfolding[0].frames).toHaveLength(4)
  expect(unfolding[0].frames[0].transform).toContain('scale(0.04,0.12)')
  expect(unfolding[0].frames.at(-1)?.transform).toBe('none')
  expect(animations.some(a => a.options.duration === 450 && a.frames[0].strokeDashoffset !== undefined)).toBe(true)
})

it('starts a fresh grain wisp after a long wait, without a flight path', () => {
  const { memory, current } = mount()
  tick(60000)
  expect(memory.pending(current)).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(200)
  expect(document.querySelectorAll('.growth-sand circle')).toHaveLength(14)
  expect(document.querySelector('.growth-sand animate')).toBeNull()
  tick(450)
  expect(document.querySelector('.growth-sand')).toBeNull()
  expect(document.querySelector('[data-moment="bud"]')).not.toBeNull()
})

it('cancels a partly unfolded leaf when skipped and never replays it after reload', () => {
  const { memory, current, storage } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(1200)
  fireEvent.click(screen.getByRole('button', { name: 'Show my tree' }))
  expect(animations.every(animation => animation.cancel.mock.calls.length > 0)).toBe(true)
  expect(document.querySelector('[data-slot][style*="hidden"]')).toBeNull()
  expect(memory.pending(current)).toEqual([])
  expect(createGrowthMemory(storage, current).pending(current)).toEqual([])
})

it('immediately completes safely if reduced motion is enabled during unfurling', () => {
  const changed: (() => void)[] = []
  vi.stubGlobal('matchMedia', () => ({ get matches() { return reduced }, addEventListener: (_name: string, handler: () => void) => changed.push(handler), removeEventListener: vi.fn() }))
  const { memory, current } = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Discover a new leaf' }))
  tick(1200)
  act(() => { reduced = true; changed.forEach(handler => handler()) })
  expect(memory.pending(current)).toEqual([])
  expect(document.querySelector('.growth-layer')).toBeNull()
  expect(animations.every(animation => animation.cancel.mock.calls.length > 0)).toBe(true)
})
