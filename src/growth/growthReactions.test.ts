// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { reactToGrowth } from './growthReactions'
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })
it('reacts only with visitors already present and leaves arrival/ownership controls alone', () => {
  const world = document.createElement('div')
  world.innerHTML = '<button class="creature-visitor" data-creature-id="humming-bunny"><img class="creature-illustration" /></button><button class="creature-visitor creature-arrival" data-creature-id="tempo-squirrel"><img class="creature-illustration" /></button><div class="creature-locked"><img class="creature-illustration" /></div>'
  document.body.append(world)
  vi.spyOn(world, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 460 } as DOMRect)
  vi.spyOn(world.children[0], 'getBoundingClientRect').mockReturnValue({ left: 180, top: 180, width: 40, height: 40 } as DOMRect)
  vi.spyOn(Math, 'random').mockReturnValue(.4)
  const before = world.innerHTML, animate = vi.fn()
  const cleanup = reactToGrowth(world, 200, 200, animate)
  expect(animate).toHaveBeenCalledTimes(1)
  expect(animate.mock.calls[0][0]).toBe(world.children[0].querySelector('img'))
  expect(animate.mock.calls[0][2].iterations).toBeGreaterThanOrEqual(1)
  expect(animate.mock.calls[0][2].iterations).toBeLessThanOrEqual(3)
  cleanup()
  expect(world.innerHTML).toBe(before)
})
it('beats actual bundled wing paths two to five times and restores the original art', () => {
  const world = document.createElement('div')
  world.innerHTML = '<button class="creature-visitor" data-creature-id="bellwing-bird"><img class="creature-illustration" /></button>'
  document.body.append(world)
  vi.spyOn(world, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 460 } as DOMRect)
  vi.spyOn(world.children[0], 'getBoundingClientRect').mockReturnValue({ left: 180, top: 180, width: 40, height: 40 } as DOMRect)
  vi.spyOn(Math, 'random').mockReturnValue(.8)
  const animate = vi.fn(), image = world.querySelector<HTMLImageElement>('img')!
  const cleanup = reactToGrowth(world, 200, 200, animate)
  expect(world.querySelector('.growth-friend-wings')).not.toBeNull()
  const wings = animate.mock.calls.filter(([element]) => element.localName === 'path')
  expect(wings).toHaveLength(4)
  for (const [, , options] of wings) { expect(options.iterations).toBeGreaterThanOrEqual(2); expect(options.iterations).toBeLessThanOrEqual(5) }
  expect(image.style.visibility).toBe('hidden')
  cleanup()
  expect(image.style.visibility).toBe('')
  expect(world.querySelector('.growth-friend-wings')).toBeNull()
})
