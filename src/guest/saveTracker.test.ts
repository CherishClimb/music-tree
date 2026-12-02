import { describe, expect, it, vi } from 'vitest'
import { createSaveTracker } from './saveTracker'

const SNAPSHOT = 'music-tree:mvp:v1'
const POSITIONS = 'music-tree:creature-positions:v1'

describe('guest save tracker (per logical key)', () => {
  it('claims nothing before a successful write', () => {
    expect(createSaveTracker().get()).toBe('pending')
  })

  it('a failure is cleared only by a later successful write of the same key', () => {
    const tracker = createSaveTracker()
    tracker.record(true, SNAPSHOT)
    expect(tracker.get()).toBe('saved')
    tracker.record(false, SNAPSHOT)
    tracker.record(true, POSITIONS)
    tracker.record(true, `${SNAPSHOT}:invalid:1`)
    expect(tracker.get()).toBe('failed')
    tracker.record(true, SNAPSHOT)
    expect(tracker.get()).toBe('saved')
  })

  it('stays failed while any key has an outstanding failure', () => {
    const tracker = createSaveTracker()
    tracker.record(false, POSITIONS)
    tracker.record(false, SNAPSHOT)
    tracker.record(true, SNAPSHOT)
    expect(tracker.get()).toBe('failed')
    tracker.record(true, POSITIONS)
    expect(tracker.get()).toBe('saved')
  })

  it('a discard removes only failures recorded before its mark; failures during the reload remain', () => {
    const tracker = createSaveTracker()
    tracker.record(false, POSITIONS)
    const mark = tracker.mark()
    tracker.record(false, SNAPSHOT)
    tracker.discardBefore(mark)
    expect(tracker.get()).toBe('failed')
    tracker.record(true, SNAPSHOT)
    expect(tracker.get()).toBe('saved')
  })

  it('a discard with no later successful write claims nothing', () => {
    const tracker = createSaveTracker()
    tracker.record(true, SNAPSHOT)
    tracker.record(false, POSITIONS)
    tracker.discardBefore(tracker.mark())
    expect(tracker.get()).toBe('pending')
  })

  it('notifies subscribers only when the state changes', () => {
    const tracker = createSaveTracker()
    const listener = vi.fn()
    const unsubscribe = tracker.subscribe(listener)
    tracker.record(true, SNAPSHOT)
    tracker.record(true, SNAPSHOT)
    tracker.record(false, POSITIONS)
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
    tracker.record(true, POSITIONS)
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
