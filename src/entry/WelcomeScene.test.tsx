// @vitest-environment jsdom
// M1.2-R1 Welcome illustration: original runtime renderers with explicit
// sample props, non-interactive and namespaced. No visual evidence here.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WelcomeScene from './WelcomeScene'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const LABEL = 'A Music Tree with music friends in a snowy garden'

describe('WelcomeScene', () => {
  it('is one labelled image of the original tree and four decorative music friends', () => {
    render(<WelcomeScene label={LABEL} />)
    const scene = screen.getByRole('img', { name: LABEL })
    expect(screen.getAllByRole('img')).toEqual([scene])
    const tree = scene.querySelector('svg.music-tree')!
    expect(tree.getAttribute('aria-label')).toBe('Music tree stage 2')
    expect(tree.closest('[aria-hidden="true"]')).not.toBeNull()
    const friends = Array.from(scene.querySelectorAll('img.creature-illustration'))
    expect(friends.map((image) => image.className)).toEqual([
      'creature-illustration creature-bellwing-bird creature-idle',
      'creature-illustration creature-rhythm-sprite creature-idle',
      'creature-illustration creature-chordling creature-idle',
      'creature-illustration creature-melody-moth creature-idle',
    ])
    for (const image of friends) expect(image.getAttribute('alt')).toBe('')
  })

  it('is non-interactive, uses sample data only and namespaces every SVG ID', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<WelcomeScene label={LABEL} />)
    const scene = screen.getByRole('img', { name: LABEL })
    expect(scene.querySelector('button, a, input, select, [tabindex], [role="button"]')).toBeNull()
    const ids = Array.from(scene.querySelectorAll('[id]'), (element) => element.id)
    expect(ids.length).toBeGreaterThan(4)
    for (const id of ids) expect(id.startsWith('welcome-scene-'), id).toBe(true)
    expect(scene.querySelectorAll('.crystal-leaf')).toHaveLength(22)
    expect(scene.querySelector('.leaf-overflow-cluster')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Lucy|SENTINEL/)
    expect(getItem).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
  })
})
