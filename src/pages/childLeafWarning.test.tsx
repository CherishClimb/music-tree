// TREE-RENDER-FIX-001 (D2 wiring): the Child view shows the leaf-nibbler only
// when the existing leaf-loss rule says a loss is imminent. Rendering is read-only.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildPage } from './ChildPage'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createLocalRepository, STORAGE_KEY } from '../data/localRepository'
import { createInitialTreeState } from '../domain/treeGrowthEngine'
import { createSimulatedClock } from '../tutorial/simulatedClock'
import type { StorageLike } from '../storage/scopedStorage'

// Activated on 2026-05-03, so the rule's first eligible date is 2026-05-04.
const setup = (activate = true) => {
  const values = new Map<string, string>()
  const writes: string[] = []
  const storage: StorageLike = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { writes.push(key); values.set(key, String(value)) },
    removeItem: (key) => { writes.push(key); values.delete(key) },
  }
  const clock = createSimulatedClock('2026-05-03T12:00:00.000Z')
  const repository = createLocalRepository(storage, 'UTC', () => 0, clock)
  if (activate) repository.activateLeafPunishment()
  return { repository, clock, values, writes }
}
type Setup = ReturnType<typeof setup>

const renderChild = ({ repository, values, writes }: Setup, today: string, extra: Partial<Parameters<typeof ChildPage>[0]> = {}) => {
  const saved = values.get(STORAGE_KEY)
  const ledger = JSON.stringify(repository.getLeafPunishmentLedger())
  const writeCount = writes.length
  const markup = renderToStaticMarkup(<RepositoryProvider repository={repository}><ChildPage today={today} {...extra} /></RepositoryProvider>)
  // Showing or hiding the nibbler writes no ledger, record or storage.
  expect(writes.length).toBe(writeCount)
  expect(values.get(STORAGE_KEY)).toBe(saved)
  expect(JSON.stringify(repository.getLeafPunishmentLedger())).toBe(ledger)
  return markup
}
const NIBBLER = 'class="leaf-nibbler watching"'
const practice = (date: string) => ({ date, minutes: 20, quality: 'focused' as const, achievements: ['assigned_section' as const], customAchievement: '', improvement: 'clear' as const, parentNote: '' })

describe('Child view leaf-loss warning', () => {
  it('shows the nibbler only on the day before a missed day would cost leaves', () => {
    const tree = setup()
    expect(renderChild(tree, '2026-05-04')).not.toContain('leaf-nibbler')
    expect(renderChild(tree, '2026-05-05')).not.toContain('leaf-nibbler')
    expect(renderChild(tree, '2026-05-06')).toContain(NIBBLER)
    expect(renderChild(tree, '2026-05-07')).not.toContain('leaf-nibbler')
    expect(renderChild(tree, '2026-05-09')).toContain(NIBBLER)
  })

  it('hides the nibbler once qualifying practice is saved today', () => {
    const tree = setup()
    tree.clock.advanceDays(3)
    tree.repository.savePracticeRecord(practice('2026-05-06'))
    expect(renderChild(tree, '2026-05-06')).not.toContain('leaf-nibbler')
  })

  it('hides the nibbler on a holiday today', () => {
    const tree = setup()
    tree.repository.addVacationPeriod({ startDate: '2026-05-06', endDate: '2026-05-06', note: '' })
    expect(renderChild(tree, '2026-05-06')).not.toContain('leaf-nibbler')
  })

  it('no longer shows the nibbler for inactivity alone, but keeps the temporary glow dimming', () => {
    const tree = setup(false)
    const treeState = { ...createInitialTreeState(), glowLevel: 5, lastPracticeDate: '2026-05-01' }
    // Ten inactive days: the inactivity rule used to show the nibbler nibbling.
    const markup = renderChild(tree, '2026-05-11', { treeState })
    expect(markup).not.toContain('leaf-nibbler')
    expect(markup).toContain(`opacity="${0.42 + 3 * 0.07}"`)
  })
})
