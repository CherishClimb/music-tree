// M1.3 V32: the optional repository clock. Omitted, every time-dependent
// repository path keeps reading the system time exactly as before; supplied,
// it drives "now" and "today" without patching or replacing global Date.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLocalRepository, STORAGE_KEY, type PersistedState, type RepositoryClock } from './localRepository'
import { createMemoryStorage } from '../storage/scopedStorage'

const practice = (date: string) => ({ date, minutes: 20, quality: 'focused' as const, achievements: ['assigned_section'], customAchievement: '', improvement: 'clear' as const, parentNote: '' })
const fixedClock = (iso: string): RepositoryClock => ({ now: () => new Date(iso) })

afterEach(() => { vi.useRealTimers() })

describe('repository clock (M1.3 V32)', () => {
  it('without a clock follows the system time for validation, stamps, activation and getters', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-04-10T12:00:00Z'))
    const storage = createMemoryStorage()
    const repository = createLocalRepository(storage, 'UTC', () => 0)
    expect((JSON.parse(storage.getItem(STORAGE_KEY)!) as PersistedState).rewardProgress.updatedAt).toBe('2026-04-10')
    expect(() => repository.savePracticeRecord(practice('2026-04-11'))).toThrow(/future/)
    const saved = repository.savePracticeRecord(practice('2026-04-10'))
    expect(saved.record.createdAt).toBe('2026-04-10T12:00:00.000Z')
    expect(repository.activateLeafPunishment()).toMatchObject({ activatedAt: '2026-04-10T12:00:00.000Z', startDate: '2026-04-11' })
    vi.setSystemTime(new Date('2026-04-15T12:00:00Z'))
    const ledger = repository.reconcileLeafPunishment()
    expect(ledger.evaluatedThrough).toBe('2026-04-14')
    expect(ledger.events.map((event) => event.date)).toEqual(['2026-04-13'])
    expect(repository.getDailyWater()).toBe(0)
    expect(repository.getLeafState()).toEqual(repository.getLeafState('2026-04-15'))
  })

  it('omitting the clock and passing undefined are the same call', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-04-10T12:00:00Z'))
    const omitted = createLocalRepository(createMemoryStorage(), 'UTC', () => 0)
    const undefinedClock = createLocalRepository(createMemoryStorage(), 'UTC', () => 0, undefined)
    omitted.savePracticeRecord(practice('2026-04-10'))
    undefinedClock.savePracticeRecord(practice('2026-04-10'))
    const strip = (json: string) => json.replace(/"(practice|stage_entry)_[^"]+"/g, '"ID"')
    expect(strip(undefinedClock.exportBackupJson())).toBe(strip(omitted.exportBackupJson()))
  })

  it('with a clock, follows only the clock and never touches global Date', () => {
    const RealDate = Date
    const realNow = Date.now()
    const clock = fixedClock('2026-03-02T12:00:00.000Z')
    const storage = createMemoryStorage()
    const repository = createLocalRepository(storage, 'UTC', () => 0, clock)
    expect((JSON.parse(storage.getItem(STORAGE_KEY)!) as PersistedState).rewardProgress.updatedAt).toBe('2026-03-02')
    // The system date (today, not 2026-03-03) would accept this; the clock rejects it as future.
    expect(() => repository.savePracticeRecord(practice('2026-03-03'))).toThrow(/future/)
    const saved = repository.savePracticeRecord(practice('2026-03-02'))
    expect(saved.record.createdAt).toBe('2026-03-02T12:00:00.000Z')
    expect(repository.getLeafGrowthEvents().map((event) => event.createdAt)).toEqual(['2026-03-02T12:00:00.000Z'])
    expect(repository.getDailyWater()).toBe(repository.getDailyWater('2026-03-02'))
    expect(repository.activateLeafPunishment()).toMatchObject({ activatedAt: '2026-03-02T12:00:00.000Z', startDate: '2026-03-03' })
    expect(Date).toBe(RealDate)
    expect(Math.abs(Date.now() - realNow)).toBeLessThan(60_000)
  })

  it('a moving clock drives reconciliation; system time stays unrelated', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2031-01-01T12:00:00Z'))
    let current = Date.parse('2026-03-02T12:00:00.000Z')
    const repository = createLocalRepository(createMemoryStorage(), 'UTC', () => 0, { now: () => new Date(current) })
    repository.activateLeafPunishment()
    current += 5 * 86_400_000
    const ledger = repository.reconcileLeafPunishment()
    expect(ledger.evaluatedThrough).toBe('2026-03-06')
    expect(ledger.events.map((event) => event.missedDates)).toEqual([['2026-03-03', '2026-03-04', '2026-03-05']])
    expect(ledger.events[0].assessedAt).toBe('2026-03-07T12:00:00.000Z')
    expect(new Date().toISOString()).toBe('2031-01-01T12:00:00.000Z')
  })
})
