// @vitest-environment jsdom
// M1.2-R1 S2 (shared with M1.3-R1 T15a/T15b): the optional MusicTree idPrefix.
// Markup, reference locality and CSS text only. jsdom does not resolve paint
// servers through custom properties, so paint correctness needs browser evidence.
import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { createLeafRenderPlan } from '../../domain/leafRendering'
import { createInitialTreeState } from '../../domain/treeGrowthEngine'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import { MusicTree } from './MusicTree'

afterEach(cleanup)

const tree = (stage: TreeStage, leafCount: number) => ({ ...createInitialTreeState(), stage, leafCount, fruitCount: stage >= 4 ? 2 : 0 })
const DEFINITIONS = ['trunkCrystal', 'treeAura', 'leafGlow', 'memoryGlow']
const VARIABLES = { '--mt-trunk-fill': 'trunkCrystal', '--mt-memory-glow': 'memoryGlow', '--mt-leaf-glow': 'leafGlow' } as const
const urlTargets = (text: string) => Array.from(text.matchAll(/url\(#([^)]+)\)/g), (match) => match[1])

/** Adaptive leaf sizing: the stage's full drawn canopy, generated leaves included and scaled below 100 %. */
function scaledCount(stage: TreeStage) {
  const plan = createLeafRenderPlan(stage, createLeafRenderPlan(stage, 0).visualCapacity)
  if (plan.leafScale >= 1 || !plan.leaves.some((leaf) => leaf.generated)) throw new Error('No scaled generated leaves')
  return plan.drawnLeafCount
}

describe('MusicTree idPrefix', () => {
  it('T15a: without a prefix the markup keeps the fixed IDs and adds no style attribute', () => {
    const markup = renderToStaticMarkup(<MusicTree treeState={tree(2, 22)} stage={2} />)
    const withEmpty = renderToStaticMarkup(<MusicTree treeState={tree(2, 22)} stage={2} idPrefix="" />)
    expect(withEmpty).toBe(markup)
    for (const id of DEFINITIONS) expect(markup).toContain(`id="${id}"`)
    expect(markup).toContain('fill="url(#treeAura)"')
    expect(markup).toMatch(/^<svg viewBox="0 0 400 460" class="music-tree" role="img" aria-label="Music tree stage 2">/)
    expect(markup).not.toMatch(/--mt-/)
  })

  it.each([1, 2, 3, 4, 5] as TreeStage[])('T15b: stage %i with a prefix owns every definition, reference and custom property', (stage) => {
    const { container } = render(<MusicTree treeState={tree(stage, scaledCount(stage))} stage={stage} idPrefix="welcome-scene-" />)
    const svg = container.querySelector('svg')!
    const ids = Array.from(svg.querySelectorAll('[id]'), (element) => element.id)
    expect(ids.length).toBeGreaterThan(DEFINITIONS.length)
    for (const id of ids) expect(id.startsWith('welcome-scene-'), id).toBe(true)
    for (const id of DEFINITIONS) expect(ids).toContain(`welcome-scene-${id}`)
    // Every url(#…) attribute names an ID inside the same <svg>.
    const attributeTargets = Array.from(svg.querySelectorAll('*')).flatMap((element) =>
      Array.from(element.attributes).flatMap((attribute) => attribute.name === 'style' ? [] : urlTargets(attribute.value)))
    expect(attributeTargets.length).toBeGreaterThan(1)
    for (const target of attributeTargets) expect(ids, target).toContain(target)
    // The root custom properties name this instance's definitions.
    for (const [property, id] of Object.entries(VARIABLES)) expect(svg.style.getPropertyValue(property)).toBe(`url(#welcome-scene-${id})`)
    // Generated leaves inside the attachment-centred scale wrapper are namespaced too.
    const generated = svg.querySelectorAll('.tree-leaves > g[transform^="matrix("] [data-slot^="generated_leaf_"] linearGradient')
    expect(generated.length).toBe(createLeafRenderPlan(stage, scaledCount(stage)).drawnLeafCount - createLeafRenderPlan(stage, 0).fixedSlotCapacity)
    for (const gradient of generated) expect(gradient.id.startsWith('welcome-scene-leaf-gradient-generated_leaf_')).toBe(true)
  })

  it('a prefixed and an unprefixed tree in one document have no duplicate IDs', () => {
    render(<><MusicTree treeState={tree(3, scaledCount(3))} stage={3} /><MusicTree treeState={tree(2, 22)} stage={2} idPrefix="welcome-scene-" /></>)
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
    const [live, welcome] = Array.from(document.querySelectorAll('svg'))
    expect(live.getAttribute('style')).toBeNull()
    expect(live.querySelector('#trunkCrystal')).not.toBeNull()
    expect(welcome.querySelector('[id="trunkCrystal"]')).toBeNull()
  })

  it.each(['Welcome-', 'welcome', '1tree-', 'a b-', 'a"-', '-a-'])('rejects the unsafe prefix %j', (prefix) => {
    expect(() => renderToStaticMarkup(<MusicTree treeState={tree(2, 22)} stage={2} idPrefix={prefix} />)).toThrow(/idPrefix/)
  })

  it('T15b static: index.css has exactly 14 fallbacks, each url(#…) only inside its matching var(--mt-…)', async () => {
    // Vitest stubs CSS, so read the source file directly (Node runtime;
    // typed locally because the app tsconfig has no Node types).
    const fs: { readFileSync: (path: URL, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
    // A non-literal path, so Vite does not rewrite it into a served asset URL.
    const source = ['..', '..', 'index.css'].join('/')
    const css = fs.readFileSync(new URL(source, import.meta.url), 'utf8')
    expect(css.length).toBeGreaterThan(10_000)
    const fallbacks = Array.from(css.matchAll(/var\((--mt-[a-z-]+), url\(#(\w+)\)\)/g))
    expect(fallbacks).toHaveLength(14)
    for (const [, property, id] of fallbacks) expect(VARIABLES[property as keyof typeof VARIABLES]).toBe(id)
    expect(css.replace(/var\(--mt-[a-z-]+, url\(#\w+\)\)/g, '')).not.toMatch(/url\(#/)
    expect(css).toContain('filter: var(--mt-leaf-glow, url(#leafGlow)) drop-shadow(0 0 5px #ffffff)')
  })
})
