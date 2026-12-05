// @vitest-environment jsdom
// MT-E0 static scene: authentic presentation against the live ChildPage,
// repository-free reopening, per-instance SVG namespaces and static output.
// jsdom does not resolve CSS paint, so painted appearance needs browser evidence.
import { act, cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createLocalRepository, STORAGE_KEY, type LocalRepository } from '../data/localRepository'
import { createMemoryStorage } from '../storage/scopedStorage'
import { populatedSnapshot } from '../test/fixtures/populatedContexts'
import { ChildPage } from '../pages/ChildPage'
import { SnapshotScene } from './SnapshotScene'
import { ARRIVAL_HALO, SNAPSHOT_LAYOUT_WIDTH } from './snapshotImage'
import { SCENE_FIXTURES, SNAPSHOT_SENTINELS, syntheticRepository, validSnapshot, type SyntheticTree } from './testing/snapshotFixtures'
import { captureTreeSnapshot, type TreeSnapshotContext } from './treeSnapshot'

const GUEST: TreeSnapshotContext = { kind: 'guest', status: 'ready' }
const NOW = new Date('2026-12-01T09:30:00.000Z')

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

// Vitest serves CSS imports empty, so the live stylesheets are read as files (as treeIdPrefix.test does).
const readSource = async (path: string) => {
  const fs: { readFileSync: (path: URL, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
  return fs.readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
}

/** Visual structure of a tree: interaction-only markup (handlers' roles, tab stops, hit targets, labels) and the namespace are ignored. */
function visualSignature(svg: Element, prefix: string) {
  const lines: string[] = []
  const visit = (element: Element, depth: number) => {
    const classes = (element.getAttribute('class') ?? '').split(/\s+/).filter((name) => name && name !== 'interactive-tree-item')
    if (classes.includes('fruit-hit-target') || classes.includes('leaf-hit-target')) return
    const attributes = Array.from(element.attributes)
      .filter((attribute) => !['class', 'role', 'tabindex', 'aria-label', 'style'].includes(attribute.name))
      .map((attribute) => `${attribute.name}=${prefix ? attribute.value.split(prefix).join('') : attribute.value}`).sort()
    lines.push(`${depth}:${element.localName}[${classes.join(' ')}]{${attributes.join(',')}}`)
    for (const child of Array.from(element.children)) visit(child, depth + 1)
  }
  visit(svg, 0)
  return lines
}
const visitorSignature = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>('.music-friends-world > .creature-visitor'), (element) => ({
  className: element.className, id: element.dataset.creatureId, positioned: element.dataset.positioned,
  x: element.style.getPropertyValue('--creature-x'), y: element.style.getPropertyValue('--creature-y'),
  image: element.querySelector('img')?.getAttribute('src'), alt: element.querySelector('img')?.getAttribute('alt'),
}))

/** The live child scene and the scene rendered from its capture, at the same instant. */
function liveAndCaptured(tree: SyntheticTree | (() => LocalRepository), now = NOW) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  const repository = typeof tree === 'function' ? tree() : syntheticRepository(tree, Intl.DateTimeFormat().resolvedOptions().timeZone).repository
  const snapshot = captureTreeSnapshot(GUEST, repository, { now })
  const live = render(<RepositoryProvider repository={repository}><ChildPage /></RepositoryProvider>)
  const captured = render(<SnapshotScene snapshot={snapshot} idPrefix="tree-snapshot-test-" />)
  return {
    snapshot,
    liveTree: live.container.querySelector('.child-tree-scene svg.music-tree')!,
    capturedTree: captured.container.querySelector('.tree-snapshot-world svg.music-tree')!,
    live: live.container, captured: captured.container,
  }
}

describe('authentic presentation (same resolution as ChildPage)', () => {
  it.each(Object.keys(SCENE_FIXTURES))('%s: tree, leaves, fruits, rewards, nibbler and visiting friends match the live scene', (name) => {
    const { liveTree, capturedTree, live, captured, snapshot } = liveAndCaptured(SCENE_FIXTURES[name])
    expect(visualSignature(capturedTree, 'tree-snapshot-test-')).toEqual(visualSignature(liveTree, ''))
    expect(visitorSignature(captured)).toEqual(visitorSignature(live))
    expect(visitorSignature(captured)).toHaveLength(snapshot.creatures.visitors.length)
    expect(capturedTree.querySelectorAll('.tree-leaves .crystal-leaf')).toHaveLength(snapshot.leaves.drawn)
    expect(capturedTree.querySelectorAll('.parent-reward-fruit')).toHaveLength(snapshot.rewardFruits.length)
  })

  it('a populated tree with an applied leaf loss and an imminent loss shows the same remaining leaves and the watching nibbler', () => {
    // Built first: the shared fixture installs and then removes its own fake clock.
    const json = populatedSnapshot('A')
    const populated = () => { const storage = createMemoryStorage(); storage.setItem(STORAGE_KEY, json); return createLocalRepository(storage) }
    const dates = [...Array(10).keys()].map((offset) => new Date(Date.parse('2026-09-20T12:00:00.000Z') + offset * 86_400_000))
    let watching = 0
    for (const now of dates) {
      const { liveTree, capturedTree, snapshot } = liveAndCaptured(populated, now)
      expect(visualSignature(capturedTree, 'tree-snapshot-test-')).toEqual(visualSignature(liveTree, ''))
      expect(snapshot.leaves.visible).toBeLessThanOrEqual(snapshot.leaves.earned)
      if (snapshot.tree.nibbler === 'watching') { watching += 1; expect(capturedTree.querySelector('.leaf-nibbler.watching')).not.toBeNull() }
      cleanup()
    }
    expect(watching).toBeGreaterThan(0)
  })

  it.each<[string, SyntheticTree, Date]>([
    ['a vacation day', { stage: 2, earnedLeaves: 22, glowLevel: 4, practiceDates: ['2026-11-20'], vacation: { startDate: '2026-11-28', endDate: '2026-12-04' } }, NOW],
    ['long inactivity', { stage: 3, earnedLeaves: 40, glowLevel: 4, practiceDates: ['2026-11-18'] }, NOW],
    ['a pending arrival', { stage: 2, earnedLeaves: 31, practiceDates: ['2026-11-30'], creatures: [{ creatureId: 'humming-bunny', slot: 'left', newlyUnlocked: true }] }, NOW],
  ])('%s matches the live scene', (_label, tree, now) => {
    const { liveTree, capturedTree, live, captured } = liveAndCaptured(tree, now)
    expect(visualSignature(capturedTree, 'tree-snapshot-test-')).toEqual(visualSignature(liveTree, ''))
    expect(visitorSignature(captured)).toEqual(visitorSignature(live))
  })

  it('shows the avatar and no display name, notes or reward text', () => {
    const { captured, snapshot } = liveAndCaptured(SCENE_FIXTURES['stage-5-exceptional'])
    expect(snapshot.avatar.avatarId).toBe('warm_winter_princess')
    expect(captured.querySelector('[data-snapshot-layer="avatar"] svg')!.getAttribute('aria-label')).toBe('Warm Winter Princess avatar')
    for (const value of Object.values(SNAPSHOT_SENTINELS)) expect(captured.innerHTML).not.toContain(value)
    expect(captured.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Music Tree stage 5, 240 leaves, 9 completed-piece fruits, 4 reward fruits, 6 visiting music friends — 2026-12-01')
  })
})

describe('repository-free, static historical scene', () => {
  it('renders outside any RepositoryProvider, with no control, tab stop or handler', () => {
    const { container } = render(<SnapshotScene snapshot={validSnapshot()} />)
    expect(container.querySelector('svg.music-tree')).not.toBeNull()
    expect(container.querySelectorAll('button, [tabindex], [role="button"], input, a').length).toBe(0)
    expect(container.querySelectorAll('.interactive-tree-item, .fruit-hit-target, .leaf-hit-target').length).toBe(0)
    expect(container.querySelector('.creature-welcome, .music-friends-toggle, .creature-home')).toBeNull()
  })

  it('reopening later performs no time-based recalculation', () => {
    const snapshot = validSnapshot()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'))
    const early = renderToStaticMarkup(<SnapshotScene snapshot={snapshot} idPrefix="tree-snapshot-a-" />)
    vi.setSystemTime(new Date('2031-06-15T10:00:00.000Z'))
    const late = renderToStaticMarkup(<SnapshotScene snapshot={snapshot} idPrefix="tree-snapshot-a-" />)
    expect(late).toBe(early)
  })

  it('is static by default and only the preview allows idle motion (reduced motion still applies)', async () => {
    const creaturesCss = await readSource('../components/creatures/creatures.css')
    const { container, rerender } = render(<SnapshotScene snapshot={validSnapshot()} />)
    expect(container.querySelector('.tree-snapshot-scene')!.getAttribute('data-motion')).toBe('static')
    expect(container.querySelectorAll('.creature-idle').length).toBe(0)
    rerender(<SnapshotScene snapshot={validSnapshot()} motion="preview" />)
    expect(container.querySelectorAll('.creature-idle').length).toBe(2)
    expect(creaturesCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.creature-idle \{ animation: none; \} \}/)
  })

  it('marks the arriving friend with the live arrival class, without acknowledging it', () => {
    const { container } = render(<SnapshotScene snapshot={validSnapshot()} />)
    const arriving = container.querySelector('[data-creature-id="tempo-squirrel"]')!
    expect(arriving.className).toBe('creature-visitor creature-slot-right creature-arrival')
    expect(arriving.getAttribute('data-positioned')).toBe('true')
    expect((arriving as HTMLElement).style.getPropertyValue('--creature-x')).toBe('80%')
  })
})

describe('per-instance SVG namespaces', () => {
  it('a live tree and two captured trees coexist without duplicate IDs; every reference stays inside its own SVG', () => {
    const { repository } = syntheticRepository(SCENE_FIXTURES['stage-4-high'], 'UTC')
    render(<>
      <RepositoryProvider repository={repository}><ChildPage /></RepositoryProvider>
      <SnapshotScene snapshot={validSnapshot()} />
      <SnapshotScene snapshot={captureTreeSnapshot(GUEST, repository, { now: NOW, timeZone: 'UTC' })} />
    </>)
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id)
    expect(ids.length).toBeGreaterThan(40)
    expect(new Set(ids).size).toBe(ids.length)
    const svgs = Array.from(document.querySelectorAll('svg')).filter((svg) => !svg.parentElement?.closest('svg'))
    for (const svg of svgs) {
      const own = new Set(Array.from(svg.querySelectorAll('[id]'), (element) => element.id))
      for (const element of [svg, ...Array.from(svg.querySelectorAll('*'))]) {
        for (const attribute of Array.from(element.attributes)) {
          for (const match of attribute.value.matchAll(/url\(#([^)]+)\)/g)) expect(own.has(match[1]), `${match[1]} in ${attribute.name}`).toBe(true)
        }
      }
    }
    const captured = document.querySelectorAll('.tree-snapshot-world svg.music-tree')
    expect(captured.length).toBe(2)
    const prefixes = Array.from(captured, (svg) => (svg as SVGSVGElement).style.getPropertyValue('--mt-trunk-fill'))
    expect(prefixes[0]).not.toBe(prefixes[1])
    for (const value of prefixes) expect(value).toMatch(/^url\(#tree-snapshot-[a-z0-9-]+-trunkCrystal\)$/)
    // The live tree keeps its default, unprefixed markup.
    const liveTree = document.querySelector('.child-tree-scene svg.music-tree')!
    expect(liveTree.getAttribute('style')).toBeNull()
    expect(liveTree.querySelector('#trunkCrystal')).not.toBeNull()
  })

  it('rejects an unsafe explicit prefix through the shared renderer', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => act(() => { render(<SnapshotScene snapshot={validSnapshot()} idPrefix="bad prefix" />) })).toThrow(/Invalid MusicTree idPrefix/)
  })
})

describe('backdrop and halo constants follow the live styles', () => {
  it('match index.css and creatures.css', async () => {
    const indexCss = await readSource('../index.css')
    const creaturesCss = await readSource('../components/creatures/creatures.css')
    for (const text of [
      'background: linear-gradient(180deg, #dfeeff 0%, #b8d4ff 30%, #f5f0ff 100%);',
      'radial-gradient(circle at 68% 34%, rgba(231, 249, 255, 0.86), transparent 34%),',
      'linear-gradient(155deg, rgba(200, 228, 251, 0.7), rgba(222, 211, 250, 0.56));',
      'inset: 11% 8% 16%;',
      'background: radial-gradient(circle, rgba(255, 255, 255, 0.62), rgba(149, 210, 244, 0.12) 65%, transparent 73%);',
      `width: min(100%, ${SNAPSHOT_LAYOUT_WIDTH}px);`,
    ]) expect(indexCss).toContain(text)
    expect(creaturesCss).toContain('.creature-arrival::before { content: \'\'; position: absolute; inset: 3% -3% 18%; z-index: -1; border-radius: 50%; background: radial-gradient(circle, #fffaf6c9, #dce9fc61 55%, transparent 72%); }')
    expect(ARRIVAL_HALO.inset).toEqual({ top: 0.03, right: -0.03, bottom: 0.18, left: -0.03 })
    expect(ARRIVAL_HALO.stops.map((stop) => [stop.offset, stop.color, Math.round(stop.opacity * 255)])).toEqual([[0, '#fffaf6', 0xc9], [0.55, '#dce9fc', 0x61], [0.72, '#dce9fc', 0]])
  })
})
