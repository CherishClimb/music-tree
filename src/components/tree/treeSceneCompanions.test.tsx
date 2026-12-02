// TREE-RENDER-FIX-001 (D1): the decorative guardian-cat is gone at every stage;
// the other companions and the leaf-nibbler's own rendering are unchanged.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MusicTree } from './MusicTree'
import { createInitialTreeState } from '../../domain/treeGrowthEngine'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import type { TreeState } from '../../domain/types'

const render = (stage: TreeStage, creatureState: TreeState['creatureState'] = 'hidden') =>
  renderToStaticMarkup(<MusicTree treeState={{ ...createInitialTreeState(), stage, leafCount: 40, fruitCount: 15, creatureState }} />)

describe('tree scene companions', () => {
  it.each([1, 2, 3, 4, 5] as const)('renders no guardian-cat markup at Stage %i', (stage) => {
    for (const creatureState of ['hidden', 'watching', 'nibbling', 'recovering'] as const) {
      const markup = render(stage, creatureState)
      expect(markup).not.toContain('guardian-cat')
      expect(markup).not.toContain('cat-tail')
      expect(markup).not.toContain('cat-smile')
      expect(markup).not.toContain('cat-star')
    }
  })

  it.each([1, 2, 3, 4, 5] as const)('keeps Lucy, the snow buddy, the melody trail and the treble ornament at Stage %i', (stage) => {
    const markup = render(stage)
    expect(markup).toContain('class="scene-lucy" transform="translate(255 394)"')
    expect(markup.includes('class="snow-buddy" transform="translate(307 390)"')).toBe(stage >= 2)
    expect(markup.includes('class="melody-trail"')).toBe(stage >= 2)
    expect(markup.includes('class="treble-ornament" transform="translate(237 300)"')).toBe(stage >= 2)
  })

  it('draws the nibbler only for watching or nibbling', () => {
    expect(render(3, 'hidden')).not.toContain('leaf-nibbler')
    expect(render(3, 'recovering')).not.toContain('leaf-nibbler')
    expect(render(3, 'watching')).toContain('class="leaf-nibbler watching" transform="translate(349 398)"')
    expect(render(3, 'nibbling')).toContain('class="leaf-nibbler nibbling" transform="translate(349 398)"')
  })
})
