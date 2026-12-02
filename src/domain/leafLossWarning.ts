import { calculateLeafPunishment, LEAF_PUNISHMENT_INTERVAL, type LeafPunishmentPracticeRecord } from './leafPunishment'
import { isCalendarDate } from './localCalendarDate'
import { isVacationDay, type VacationPeriod } from './vacation'

export type LeafLossWarningInput = {
  // Only the activated ledger's identity is read; null means the rule is off.
  ledger: { childId: string; startDate: string } | null | undefined
  // ALL practice records, as reconciliation passes them.
  practiceRecords: readonly LeafPunishmentPracticeRecord[]
  vacationPeriods: readonly VacationPeriod[]
  // The local calendar date reconciliation would use for "now".
  currentDate: string
}

/**
 * Read-only: true only while the next completed missed day would apply a leaf
 * loss (two missed non-holiday days so far in the current block). It reuses the
 * unchanged calculateLeafPunishment schedule, so qualifying practice today
 * resets it and holidays neither count nor reset it. It never writes anything.
 */
export function isLeafLossImminent({ ledger, practiceRecords, vacationPeriods, currentDate }: LeafLossWarningInput): boolean {
  if (!ledger || !isCalendarDate(ledger.startDate) || !isCalendarDate(currentDate) || currentDate < ledger.startDate) return false
  const holidays = vacationPeriods.filter((period) => period.childId === ledger.childId)
  if (isVacationDay(currentDate, holidays)) return false
  const schedule = calculateLeafPunishment({ childId: ledger.childId, startDate: ledger.startDate, currentDate, practiceRecords, vacationPeriods })
  return schedule.consecutiveMissedDays % LEAF_PUNISHMENT_INTERVAL === LEAF_PUNISHMENT_INTERVAL - 1
}
