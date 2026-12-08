// @vitest-environment jsdom
// MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001: interaction, touch target and SVG namespaces of
// scaled leaves. Markup and DOM events only; real touch feel needs a browser/device.
import { cleanup, fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMusicFruitRenderPlan } from '../../domain/fruitRendering'
import { createLeafRenderPlan } from '../../domain/leafRendering'
import { createInitialTreeState } from '../../domain/treeGrowthEngine'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import { MusicLeaf } from './MusicLeaf'
import { MusicTree } from './MusicTree'
import { TreeLeaves } from './TreeLeaves'

// Several jsdom trees per case; loaded machines exceed the 5 s default. Timing only.
vi.setConfig({ testTimeout: 60_000 })
afterEach(cleanup)

const STAGES = [1, 2, 3, 4, 5] as const
const LEAF_HIT_RADIUS = 13.5
const capacityOf = (stage: TreeStage) => createLeafRenderPlan(stage, 0)
const leafLayer = (stage: TreeStage, leafCount: number, onLeafSelect?: (slotId: string) => void) => render(<svg><TreeLeaves stage={stage} leafCount={leafCount} onLeafSelect={onLeafSelect} /></svg>).container
const tree = (stage: TreeStage, leafCount: number) => ({ ...createInitialTreeState(), stage, leafCount, fruitCount: 1_000 })

describe('newest-leaf interaction', () => {
  it.each(STAGES)('Stage %i: only the newest drawn leaf is selectable while N <= V, with an in-group target only when scaled', (stage) => {
    const { fixedSlotCapacity: capacity, visualCapacity: visual } = capacityOf(stage)
    for (const count of [1, capacity, capacity + 1, visual]) {
      const onSelect = vi.fn()
      const container = leafLayer(stage, count, onSelect)
      const plan = createLeafRenderPlan(stage, count)
      const newest = plan.leaves.at(-1)!
      const buttons = container.querySelectorAll('[role="button"]')
      expect(buttons).toHaveLength(1)
      expect(container.querySelectorAll('[tabindex]')).toHaveLength(1)
      const button = buttons[0] as SVGGElement
      expect(button.closest('[data-slot]')!.getAttribute('data-slot')).toBe(newest.id)
      expect(button.getAttribute('tabindex')).toBe('0')
      const targets = container.querySelectorAll('.leaf-hit-target')
      if (plan.leafScale < 1) {
        expect(targets).toHaveLength(1)
        // The target is part of the interactive group, scaled back to a 13.5-unit drawn radius.
        expect(targets[0].parentElement).toBe(button)
        expect(targets[0].getAttribute('aria-hidden')).toBe('true')
        expect(Number(targets[0].getAttribute('r')) * plan.leafScale).toBeCloseTo(LEAF_HIT_RADIUS, 2)
        fireEvent.click(targets[0])
      } else {
        expect(targets).toHaveLength(0)
        fireEvent.click(button)
      }
      fireEvent.keyDown(button, { key: 'Enter' })
      fireEvent.keyDown(button, { key: ' ' })
      fireEvent.keyDown(button, { key: 'a' })
      expect(onSelect.mock.calls).toEqual([[newest.id], [newest.id], [newest.id]])
      cleanup()
    }
  })

  it.each(STAGES)('Stage %i: a final canopy has no selectable leaf and no touch target', (stage) => {
    const { visualCapacity: visual } = capacityOf(stage)
    for (const count of [visual + 1, 1_000]) {
      const onSelect = vi.fn()
      const container = leafLayer(stage, count, onSelect)
      expect(container.querySelectorAll('[role="button"], [tabindex], .leaf-hit-target')).toHaveLength(0)
      for (const leaf of container.querySelectorAll('.crystal-leaf')) fireEvent.click(leaf)
      expect(onSelect).not.toHaveBeenCalled()
      cleanup()
    }
  })
})

describe('touch target and fruit controls', () => {
  it.each([3, 4, 5] as const)('Stage %i: the scaled leaf target never reaches a Music Fruit target and fruit controls are unchanged', (stage) => {
    const { fixedSlotCapacity: capacity, visualCapacity: visual } = capacityOf(stage)
    const fruit = createMusicFruitRenderPlan(stage, 1_000).fruits
    expect(fruit.length).toBeGreaterThan(0)
    for (let count = capacity + 1; count <= visual; count += 1) {
      const plan = createLeafRenderPlan(stage, count)
      const newest = plan.leaves.at(-1)!
      // Both layers share the crown transform, so these are the same coordinates.
      const centre = { x: newest.attachmentX + (newest.x - newest.attachmentX) * plan.leafScale, y: newest.attachmentY + (newest.y - newest.attachmentY) * plan.leafScale }
      for (const slot of fruit) expect(Math.hypot(centre.x - slot.x, centre.y - slot.y), `${count} ${slot.id}`).toBeGreaterThanOrEqual(LEAF_HIT_RADIUS + 22)
    }
    const onFruitSelect = vi.fn()
    const onLeafSelect = vi.fn()
    const { container } = render(<MusicTree treeState={tree(stage, visual)} stage={stage} onFruitSelect={onFruitSelect} onLeafSelect={onLeafSelect} />)
    expect(container.querySelectorAll('circle.fruit-hit-target:not(.leaf-hit-target)')).toHaveLength(fruit.length)
    expect(container.querySelectorAll('.leaf-hit-target')).toHaveLength(1)
    // Music Fruit stays a separate control.
    fireEvent.click(container.querySelector('.crystal-fruit[role="button"]')!)
    expect(onFruitSelect).toHaveBeenCalledTimes(1)
    expect(onLeafSelect).not.toHaveBeenCalled()
  })
})

describe('MusicLeaf hit scale', () => {
  const props = { id: 'leaf_slot_01', slotId: 'leaf_slot_01', branchId: 'branch_left_main', variant: 'blue' as const, season: 'winter' as const, size: 'medium' as const, rotation: 10, x: 120, y: 140, attachmentX: 130, attachmentY: 156 }
  it('keeps existing markup when not scaled or not interactive', () => {
    const onSelect = () => {}
    const plain = renderToStaticMarkup(<svg><MusicLeaf {...props} onSelect={onSelect} /></svg>)
    expect(renderToStaticMarkup(<svg><MusicLeaf {...props} onSelect={onSelect} hitScale={1} /></svg>)).toBe(plain)
    expect(renderToStaticMarkup(<svg><MusicLeaf {...props} hitScale={0.8} /></svg>)).toBe(renderToStaticMarkup(<svg><MusicLeaf {...props} /></svg>))
    expect(plain).not.toContain('hit-target')
    expect(renderToStaticMarkup(<svg><MusicLeaf {...props} onSelect={onSelect} hitScale={0.8} /></svg>)).toContain('<circle class="leaf-hit-target fruit-hit-target" r="16.875" aria-hidden="true">')
  })
})

describe('SVG namespaces with scaled leaves', () => {
  it('live, Welcome and two tutorial trees in one document keep unique, local IDs', () => {
    render(<>
      <MusicTree treeState={tree(3, 54)} stage={3} />
      <MusicTree treeState={tree(2, 22)} stage={2} idPrefix="welcome-scene-" />
      <MusicTree treeState={tree(1, 30)} stage={1} idPrefix="growth-story-a-" />
      <MusicTree treeState={tree(5, 123)} stage={5} idPrefix="growth-story-b-" />
    </>)
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
    const svgs = Array.from(document.querySelectorAll('svg'))
    expect(svgs).toHaveLength(4)
    for (const svg of svgs) {
      const local = new Set(Array.from(svg.querySelectorAll('[id]'), (element) => element.id))
      for (const element of svg.querySelectorAll('*')) for (const attribute of Array.from(element.attributes)) {
        if (attribute.name === 'style') continue
        for (const match of attribute.value.matchAll(/url\(#([^)]+)\)/g)) expect(local.has(match[1]), match[1]).toBe(true)
      }
    }
    // Scaled stages draw wrappers; the Welcome tree (22 <= 24) draws none.
    expect(svgs[0].querySelectorAll('.tree-leaves > g[transform^="matrix("]')).toHaveLength(54)
    expect(svgs[1].querySelectorAll('.tree-leaves > g[transform]')).toHaveLength(0)
    expect(svgs[2].querySelectorAll('.leaf-silhouette')).toHaveLength(28)
    expect(svgs[3].querySelectorAll('.leaf-silhouette')).toHaveLength(87)
  })
})
