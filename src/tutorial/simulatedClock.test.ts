// Direct unit coverage of the story's private pretend clock (restored from the
// retired M1.3 tutorialScript.test.ts, review-1 of MUSIC-TREE-M1-3-R1-IMPL-001).
import { describe, expect, it, vi } from 'vitest'
import { createSimulatedClock } from './simulatedClock'

describe('simulated clock', () => {
  it('advances by whole days from its own counter only', () => {
    const clock = createSimulatedClock('2026-03-02T12:00:00.000Z')
    clock.advanceDays(3)
    expect(clock.now().toISOString()).toBe('2026-03-05T12:00:00.000Z')
    expect(() => clock.advanceDays(-1)).toThrow()
    expect(() => clock.advanceDays(0.5)).toThrow()
    expect(() => createSimulatedClock('not a date')).toThrow()
  })

  it('a rejected advance leaves the clock unchanged; zero days is allowed', () => {
    const clock = createSimulatedClock('2026-03-02T12:00:00.000Z')
    expect(() => clock.advanceDays(-1)).toThrow()
    expect(() => clock.advanceDays(0.5)).toThrow()
    clock.advanceDays(0)
    expect(clock.now().toISOString()).toBe('2026-03-02T12:00:00.000Z')
  })

  it('never reads or patches global time, and each now() is a new Date', () => {
    const RealDate = Date
    const now = vi.spyOn(Date, 'now')
    const clock = createSimulatedClock('2026-03-02T12:00:00.000Z')
    const first = clock.now()
    first.setUTCFullYear(2000)
    expect(clock.now().toISOString()).toBe('2026-03-02T12:00:00.000Z')
    expect(now).not.toHaveBeenCalled()
    expect(Date).toBe(RealDate)
    now.mockRestore()
  })
})
