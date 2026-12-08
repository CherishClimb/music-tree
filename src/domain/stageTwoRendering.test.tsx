import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MusicTree } from '../components/tree/MusicTree'
import { createInitialTreeState } from './treeGrowthEngine'
import { createMusicFruitRenderPlan } from './fruitRendering'
import { createLeafRenderPlan } from './leafRendering'
import { TREE_STAGE_BLUEPRINTS, type TreeStage } from './treeStageBlueprints'
import { createDemoState, createLocalRepository, derivePracticeStats, STORAGE_KEY } from '../data/localRepository'
import { withOriginalLeafColors } from '../test/fixtures/originalLeafColors'

const svgDigest = async (markup: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(markup)))].map((byte) => byte.toString(16).padStart(2, '0')).join('')

const treeState = { ...createInitialTreeState(), leafCount: 29, flowerCount: 12, glowLevel: 5, fruitCount: 5 }
// Seasonal leaf colours are put back to the original ones, so the digests below do not depend on today's date.
const render = (stage: TreeStage, fruitCount = 5) => withOriginalLeafColors(renderToStaticMarkup(<MusicTree treeState={{ ...treeState, stage, fruitCount }} leafSeason="winter" />), 'winter')

// Removes each balanced <g class="name" ...>...</g> element from static markup.
const withoutGroups = (markup: string, classNames: string[]) => {
  let result = markup
  for (const name of classNames) {
    for (let start = result.search(new RegExp(`<g class="${name}"[ >]`)); start >= 0; start = result.search(new RegExp(`<g class="${name}"[ >]`))) {
      const tags = /<g[ >]|<\/g>/g
      tags.lastIndex = start
      let depth = 0
      let end = -1
      for (let match = tags.exec(result); match && end < 0; match = tags.exec(result)) {
        depth += match[0] === '</g>' ? -1 : 1
        if (depth === 0) end = match.index + match[0].length
      }
      if (end < 0) throw new Error(`Unbalanced ${name} group`)
      result = result.slice(0, start) + result.slice(end)
    }
  }
  return result
}
const CHANGED_GROUPS = ['tree-leaves', 'tree-fruits', 'guardian-cat']

// TREE-RENDER-FIX-001: captured from the pre-change source (C0 baseline manifest).
// The approved fingerprint updates may only come from the leaf, fruit and
// guardian-cat groups; everything else in every stage must stay byte-identical.
const C0_RESIDUAL_DIGESTS: Record<TreeStage, { residual: string; heavyWatching: string }> = {
  1: { residual: '7fcd3ade6d4a78986e3b06878b2a6d5822391d221cedb1b627713edfd8f97b43', heavyWatching: 'bc3e8c9a3277d4576c467439cc729bcd2a605d8a73eca69e76a69d9a48c370c0' },
  2: { residual: 'ced9b2bede847ec94c05e93ea1b11be31102b60bbce43647148a101167dd881e', heavyWatching: '32fb8d8e360f410d3f6dcc4ad28f00fa94a7b7cc1d6614f781a4a43b24a9e3a8' },
  3: { residual: '92e1d2ed0f304bbf7d7fa1b8cdb13bb0f4990bea98889fd5ddb01f0824cf98c6', heavyWatching: 'f3aa37c924a2003a380c872f931b855fb4edc53a1dd96a4edbf62e79d6b47ed5' },
  4: { residual: '7eb0526662a3392da4af92fc64ffc26f56b88d852de01a4527cf9e4c056c060d', heavyWatching: '5e411b7c7a36ae17c2cde3bc0527913afd427b2904848e966366aa2d47a7e480' },
  5: { residual: 'c5734850baf92f9fd9f3fb368088c40d899cdcf436b00840438f87e92702e482', heavyWatching: '300d4e838263ce050004a478f22d1bfa62256546b26b09e4d695c3ef78a35782' },
}

describe('tree rendering correction scope (TREE-RENDER-FIX-001)', () => {
  it.each([1, 2, 3, 4, 5] as const)('keeps Stage %i byte-identical outside the leaf, fruit and guardian-cat groups', async (stage) => {
    const heavy = renderToStaticMarkup(<MusicTree treeState={{ ...treeState, stage, leafCount: 1000, fruitCount: 30, creatureState: 'watching' }} />)
    expect(await svgDigest(withoutGroups(render(stage), CHANGED_GROUPS))).toBe(C0_RESIDUAL_DIGESTS[stage].residual)
    expect(await svgDigest(withoutGroups(heavy, CHANGED_GROUPS))).toBe(C0_RESIDUAL_DIGESTS[stage].heavyWatching)
  })
})

// Captured before the fix: protect every SVG attribute and element outside the removed fruit nodes.
// TREE-RENDER-FIX-001 intentionally updated all five fingerprints (guardian-cat removed,
// no fruit overflow, branch-attached leaves); the residual test above bounds that change.
// MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001 updated the Stage 1 and 2 digests (29 leaves is above
// their fixed capacity, so leaves are scaled and placed by the growth sequence); Stages 3-5 are unchanged.
describe('Stage 2 polygon regression', () => {
  it.each([1, 3, 4, 5] as const)('preserves the complete Stage %i SVG', async (stage) => {
    expect(await svgDigest(render(stage))).toMatchSnapshot()
  })

  it('preserves the complete Stage 2 SVG apart from the five fruit polygons', async () => {
    // Zero fruits is the previous layout without the unwanted nodes, not a change to saved progress.
    expect(await svgDigest(render(2, 0))).toMatchSnapshot()
    expect(render(2)).toBe(render(2, 0))
  })

  it.each([1, 5, 6, 100])('does not create fixed or fallback fruit nodes for Stage 2 with %i saved fruits', (fruitCount) => {
    const plan = createMusicFruitRenderPlan(2, fruitCount)
    expect(plan.fruits).toEqual([])
    expect(plan.clusters).toEqual([])
    const markup = render(2, fruitCount)
    expect(markup).not.toContain('class="crystal-fruit')
    expect(markup).not.toContain('music-fruit-cluster')
    expect(markup).not.toContain('data-fruit-count=')
    expect(markup).not.toContain('M0 -10 L10 -3 L7 10 L-7 10 L-10 -3 Z')
    expect(markup).not.toContain('M0 -12 L11 -4 L8 10 L-8 10 L-11 -4 Z')
    const leaves = createLeafRenderPlan(2, 29)
    expect(leaves.leaves).toHaveLength(29)
    expect(leaves.clusters).toHaveLength(0)
    for (const leaf of leaves.leaves) expect(markup).toContain(`data-slot="${leaf.id}"`)
    expect((markup.match(/class="leaf-silhouette"/g) ?? []).length).toBe(29)
    expect((markup.match(/class="crystal-flower"/g) ?? []).length).toBe(TREE_STAGE_BLUEPRINTS[2].availableFlowerSlotIds.length)
  })

  it.each([false, true])('preserves saved counters and completed pieces through reload (legacy baseline: %s)', (legacy) => {
    const state = createDemoState()
    state.treeState = { ...state.treeState, ...treeState, ...derivePracticeStats(state.practiceRecords), stage: 2 }
    state.completedPieces = Array.from({ length: 5 }, (_, index) => ({ ...state.completedPieces[0], id: `saved_piece_${index}` }))
    state.treeState.completedPieces = state.completedPieces.map((piece) => piece.id)
    state.migrationBaseEarnedLeafCount = 29
    const saved: Partial<typeof state> = { ...state }
    if (legacy) {
      delete saved.initialLeafBaselineVersion
      delete saved.migrationBaseEarnedLeafCount
      delete saved.rewardReminderBaselineLeafCount
      delete saved.leafGrowthEvents
    }
    const values = new Map([[STORAGE_KEY, JSON.stringify(saved)]])
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: () => { throw new Error('Progress must not be deleted') } }
    const repository = createLocalRepository(storage)
    const original = repository.exportBackupJson()
    repository.reload()
    const reopened = createLocalRepository(storage)
    for (const repo of [repository, reopened]) {
      expect(repo.getLoadWarning()).toBeNull()
      expect(repo.exportBackupJson()).toBe(original)
      expect(repo.getTreeState()).toMatchObject({ stage: 2, leafCount: 29, flowerCount: 12, glowLevel: 5, fruitCount: 5 })
      expect(repo.getCompletedPieces()).toEqual(state.completedPieces)
      expect(repo.getPracticeRecords()).toEqual(expect.arrayContaining(state.practiceRecords))
      const markup = renderToStaticMarkup(<MusicTree treeState={repo.getTreeState()} />)
      expect(markup).not.toContain('class="crystal-fruit')
      expect((markup.match(/class="leaf-silhouette"/g) ?? []).length).toBe(29)
    }
    expect([...values.keys()]).toEqual([STORAGE_KEY])
  })
})
