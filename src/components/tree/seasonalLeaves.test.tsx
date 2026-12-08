// @vitest-environment jsdom
// Automatic seasonal leaf colours: the season of the local date, one shared
// palette, and recolouring that never touches shape, size, position or count.
import { act, cleanup, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MusicTreeApp from '../../App'
import { createLocalRepository } from '../../data/localRepository'
import { RepositoryProvider } from '../../data/RepositoryProvider'
import { localCalendarDate } from '../../domain/localCalendarDate'
import { SEASONAL_LEAF_PALETTE, seasonOf, type Season } from '../../domain/season'
import { createInitialTreeState } from '../../domain/treeGrowthEngine'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import { SnapshotScene } from '../../memories/SnapshotScene'
import { validSnapshot } from '../../memories/testing/snapshotFixtures'
import { createMemoryStorage } from '../../storage/scopedStorage'
import { MusicTree } from './MusicTree'

const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
const tree = (stage: TreeStage, leafCount: number) => ({ ...createInitialTreeState(), stage, leafCount })
const stops = (root: Element) => Array.from(root.querySelectorAll('.tree-leaves stop'), (stop) => stop.getAttribute('stop-color')!)
const palette = (season: Season) => Object.values(SEASONAL_LEAF_PALETTE[season]).flatMap((shades) => Object.values(shades))
const drawnSeason = (root: Element) => {
  const colors = stops(root)
  expect(colors.length).toBeGreaterThan(0)
  return SEASONS.filter((season) => colors.every((color) => palette(season).includes(color)))
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('season of a calendar date', () => {
  it.each([
    ['2027-02-28', 'winter'], ['2028-02-29', 'winter'], ['2027-03-01', 'spring'], ['2027-05-31', 'spring'],
    ['2027-06-01', 'summer'], ['2027-08-31', 'summer'], ['2027-09-01', 'autumn'], ['2027-11-30', 'autumn'],
    ['2026-12-01', 'winter'], ['2026-12-31', 'winter'], ['2027-01-01', 'winter'],
  ] as const)('%s is %s', (date, season) => { expect(seasonOf(date)).toBe(season) })

  it('follows the local date, not UTC, and rejects a broken date', () => {
    const instant = '2027-02-28T23:30:00.000Z'
    expect(seasonOf(localCalendarDate(instant, 'Europe/Berlin'))).toBe('spring')
    expect(seasonOf(localCalendarDate(instant, 'America/New_York'))).toBe('winter')
    expect(() => seasonOf('')).toThrow()
  })
})

describe('shared palette', () => {
  it('has twelve distinct valid colours per season', () => {
    for (const season of SEASONS) {
      expect(new Set(palette(season)).size).toBe(12)
      for (const color of palette(season)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('keeps every step at a similar lightness in all seasons', () => {
    const luminance = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
      const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255
      return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    }, 0)
    for (const step of ['deep', 'mid', 'light'] as const) {
      const lightness = SEASONS.flatMap((season) => Object.values(SEASONAL_LEAF_PALETTE[season]).map((shades) => 116 * Math.cbrt(luminance(shades[step])) - 16))
      expect(Math.max(...lightness) - Math.min(...lightness), step).toBeLessThan(13)
    }
  })
})

describe('tree leaves', () => {
  it.each([1, 2, 3, 4, 5] as TreeStage[])('stage %i differs between seasons in leaf colours only', (stage) => {
    const neutral = SEASONS.map((season) => {
      const { container, unmount } = render(<MusicTree treeState={tree(stage, 200)} stage={stage} leafSeason={season} />)
      expect(drawnSeason(container)).toEqual([season])
      container.querySelectorAll('.tree-leaves stop').forEach((stop) => stop.setAttribute('stop-color', ''))
      const markup = container.innerHTML
      unmount()
      return markup
    })
    expect(new Set(neutral).size).toBe(1)
  })

  it('a newly earned leaf joins the current season', () => {
    vi.setSystemTime(new Date(2027, 9, 10, 12))
    const { container, rerender } = render(<MusicTree treeState={tree(2, 5)} stage={2} />)
    const before = stops(container).length
    rerender(<MusicTree treeState={tree(2, 6)} stage={2} />)
    expect(stops(container).length).toBe(before + 3)
    expect(drawnSeason(container)).toEqual(['autumn'])
  })

  it('changes at local midnight while the app stays open, and keeps running', () => {
    vi.setSystemTime(new Date(2027, 1, 27, 23, 59, 30))
    const { container, unmount } = render(<StrictMode><MusicTree treeState={tree(2, 12)} stage={2} /></StrictMode>)
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(drawnSeason(container)).toEqual(['winter'])
    act(() => { vi.advanceTimersByTime(24 * 60 * 60 * 1000) })
    expect(drawnSeason(container)).toEqual(['spring'])
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('catches up when the user returns after the device slept', () => {
    vi.setSystemTime(new Date(2027, 4, 20, 12))
    const { container } = render(<MusicTree treeState={tree(2, 12)} stage={2} />)
    expect(drawnSeason(container)).toEqual(['spring'])
    vi.setSystemTime(new Date(2027, 5, 3, 12))
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(drawnSeason(container)).toEqual(['summer'])
  })

  it('a fixed season ignores the date and starts no timer', () => {
    vi.setSystemTime(new Date(2027, 6, 1, 12))
    const { container } = render(<MusicTree treeState={tree(2, 12)} stage={2} leafSeason="winter" />)
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(drawnSeason(container)).toEqual(['winter'])
    expect(vi.getTimerCount()).toBe(0)
  })
})

it('a postcard scene keeps the season of the day it was captured', () => {
  const snapshot = validSnapshot()
  vi.setSystemTime(new Date(2030, (Number(snapshot.localDate.slice(5, 7)) + 5) % 12, 15))
  const { container } = render(<SnapshotScene snapshot={snapshot} />)
  expect(drawnSeason(container)).toEqual([seasonOf(snapshot.localDate)])
  expect(seasonOf(snapshot.localDate)).not.toBe(seasonOf(localCalendarDate()))
  expect(vi.getTimerCount()).toBe(0)
})

it('the app title names the season and changes together with the leaves', () => {
  vi.setSystemTime(new Date(2027, 7, 31, 23, 59, 30))
  const { container } = render(<RepositoryProvider repository={createLocalRepository(createMemoryStorage())}><MusicTreeApp /></RepositoryProvider>)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Magical summer practice')
  expect(drawnSeason(container)).toEqual(['summer'])
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Magical autumn practice')
  expect(drawnSeason(container)).toEqual(['autumn'])
})
