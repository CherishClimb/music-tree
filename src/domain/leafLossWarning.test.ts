// TREE-RENDER-FIX-001 (D2): the imminent-loss selector reads the unchanged
// calculateLeafPunishment schedule; these cases follow the approved list.
import { describe, expect, it } from 'vitest'
import { calculateLeafPunishment, type LeafPunishmentPracticeRecord } from './leafPunishment'
import { isLeafLossImminent } from './leafLossWarning'
import type { VacationPeriod } from './vacation'

const CHILD = 'child-1'
const START = '2026-05-04'
const ledger = Object.freeze({ childId: CHILD, startDate: START })
const day = (offset: number) => new Date(Date.parse(`${START}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10)
const practice = (offset: number, minutes = 20, childId = CHILD): LeafPunishmentPracticeRecord => ({ childId, date: day(offset), minutes, quality: 'focused' })
const holiday = (from: number, to = from, childId = CHILD): VacationPeriod => ({ id: `holiday-${from}-${to}-${childId}`, childId, startDate: day(from), endDate: day(to), createdAt: `${START}T08:00:00.000Z` })
const imminent = (today: number, practiceRecords: LeafPunishmentPracticeRecord[] = [], vacationPeriods: VacationPeriod[] = []) =>
  isLeafLossImminent({ ledger, practiceRecords, vacationPeriods, currentDate: day(today) })

describe('isLeafLossImminent', () => {
  it('is hidden after 0 and 1 missed days and shown after 2', () => {
    expect(imminent(0)).toBe(false)
    expect(imminent(1)).toBe(false)
    expect(imminent(2)).toBe(true)
  })

  it('hides once the third missed day has applied the loss, and shows again after 5 missed days', () => {
    expect(calculateLeafPunishment({ childId: CHILD, startDate: START, currentDate: day(3), practiceRecords: [] }).penalties).toHaveLength(1)
    expect(imminent(3)).toBe(false)
    expect(imminent(4)).toBe(false)
    expect(imminent(5)).toBe(true)
    expect(imminent(6)).toBe(false)
  })

  it('hides when qualifying practice is saved today, but not for a short practice', () => {
    expect(imminent(2, [practice(2)])).toBe(false)
    expect(imminent(2, [practice(2, 4)])).toBe(true)
    // Earlier practice resets the count, as the engine does.
    expect(imminent(3, [practice(0)])).toBe(true)
    expect(imminent(3, [practice(1)])).toBe(false)
  })

  it('hides on a holiday today', () => {
    expect(imminent(2, [], [holiday(2)])).toBe(false)
    expect(imminent(2, [], [{ ...holiday(2), cancelledAt: `${START}T09:00:00.000Z` }])).toBe(true)
  })

  it('does not count or reset holidays: missed-holiday-missed', () => {
    const holidays = [holiday(1)]
    expect(imminent(1, [], holidays)).toBe(false)
    expect(imminent(2, [], holidays)).toBe(false)
    expect(imminent(3, [], holidays)).toBe(true)
  })

  it('does not count or reset holidays: missed-missed-holiday', () => {
    const holidays = [holiday(2)]
    expect(imminent(2, [], holidays)).toBe(false)
    expect(imminent(3, [], holidays)).toBe(true)
  })

  it('ignores other children\'s practice and holidays', () => {
    expect(imminent(2, [practice(2, 20, 'child-2')], [holiday(2, 2, 'child-2')])).toBe(true)
  })

  it('is hidden without a ledger and before the start date', () => {
    for (const missing of [null, undefined]) {
      expect(isLeafLossImminent({ ledger: missing, practiceRecords: [], vacationPeriods: [], currentDate: day(2) })).toBe(false)
    }
    expect(imminent(-1)).toBe(false)
    expect(imminent(-5)).toBe(false)
  })

  it('shows exactly on the days whose miss would apply a loss, and reads nothing else', () => {
    // 0 = missed, 1 = practised, 2 = holiday.
    const pattern = [0, 0, 1, 0, 2, 0, 0, 0, 2, 2, 0, 1, 0, 0, 0, 0, 0, 2, 0, 1]
    const records = Object.freeze(pattern.flatMap((kind, offset) => kind === 1 ? [Object.freeze(practice(offset))] : []))
    const holidays = Object.freeze(pattern.flatMap((kind, offset) => kind === 2 ? [Object.freeze(holiday(offset))] : []))
    const penalties = (offset: number) => calculateLeafPunishment({ childId: CHILD, startDate: START, currentDate: day(offset), practiceRecords: records, vacationPeriods: holidays }).penalties.length
    const shown: number[] = []
    for (let offset = 0; offset < pattern.length; offset += 1) {
      const warning = isLeafLossImminent({ ledger, practiceRecords: records, vacationPeriods: holidays, currentDate: day(offset) })
      if (warning) shown.push(offset)
      expect(warning, day(offset)).toBe(penalties(offset + 1) > penalties(offset))
    }
    expect(shown).toEqual([6, 14, 18])
  })
})
