import type { LocalRepository } from '../data/localRepository'
import { createLeafRenderPlan } from '../domain/leafRendering'
import type { TreeStage } from '../domain/treeStageBlueprints'
import type { StorageLike } from '../storage/scopedStorage'

export const GROWTH_VIEW_PREFIX = 'music-tree:growth-view:v1:'
export type GrowthSnapshot = { childId: string; events: string[]; visible: number; stage: TreeStage; slots: string[] }
export function growthSnapshot(repository: LocalRepository): GrowthSnapshot {
  const childId = repository.getChildProfile().id
  const stage = Math.min(5, Math.max(1, repository.getTreeState().stage)) as TreeStage
  const visible = repository.getLeafState().visibleLeafCount
  return { childId, stage, visible, events: repository.getLeafGrowthEvents().filter(e => e.childId === childId).map(e => e.id), slots: createLeafRenderPlan(stage, visible).leaves.map(s => s.id) }
}
function valid(value: unknown, childId: string): value is GrowthSnapshot & { version: 1 } {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return v.version === 1 && v.childId === childId && Number.isSafeInteger(v.visible) && (v.visible as number) >= 0 &&
    Number.isInteger(v.stage) && (v.stage as number) >= 1 && (v.stage as number) <= 5 &&
    Array.isArray(v.events) && v.events.every(e => typeof e === 'string') &&
    Array.isArray(v.slots) && v.slots.length <= 87 && v.slots.every(s => typeof s === 'string')
}
export function pendingLeafIds(seen: GrowthSnapshot, current: GrowthSnapshot): string[] {
  if (seen.childId !== current.childId) return []
  const known = new Set(seen.events)
  const newEvents = new Set(current.events.filter(e => !known.has(e))).size
  const count = Math.min(newEvents, Math.max(0, current.visible - seen.visible))
  if (!count) return []
  const previous = new Set(seen.slots)
  // A stage change can add/reorder slots without earning leaves. Never turn that
  // relayout, old migrated balance or a full canopy into fictitious growth.
  return current.slots.filter(id => !previous.has(id)).slice(-count)
}
export function createGrowthMemory(storage: StorageLike, initial: GrowthSnapshot) {
  const key = GROWTH_VIEW_PREFIX + encodeURIComponent(initial.childId)
  let seen = initial
  let error = false
  const read = () => {
    try {
      const raw = storage.getItem(key)
      if (!raw) return null
      const parsed: unknown = JSON.parse(raw)
      return valid(parsed, initial.childId) ? { childId: parsed.childId, stage: parsed.stage, visible: parsed.visible, events: parsed.events, slots: parsed.slots } : null
    } catch { return null }
  }
  const save = (snapshot: GrowthSnapshot) => {
    if (snapshot.childId !== initial.childId) return
    seen = structuredClone(snapshot)
    try { storage.setItem(key, JSON.stringify({ version: 1, ...snapshot })); error = false }
    catch { error = true } // Visual memory must never block or roll back practice.
  }
  const previous = read()
  if (previous) seen = previous
  else save(initial) // First use baselines history; no historical leaf replay.
  return {
    pending(current: GrowthSnapshot) {
      // Incorporate a completed reveal in another tab without touching sync.
      const stored = read()
      if (stored && !error) seen = stored
      return pendingLeafIds(seen, current)
    },
    reconcile(current: GrowthSnapshot) {
      if (!pendingLeafIds(seen, current).length && JSON.stringify(seen) !== JSON.stringify(current)) save(current)
    },
    acknowledgePartial(current: GrowthSnapshot, completedIds: string[]) {
      const pending = pendingLeafIds(seen, current)
      const completed = pending.filter(id => completedIds.includes(id))
      if (completed.length === pending.length) { save(current); return }
      if (!completed.length) return
      const knownEvents = new Set(seen.events)
      const currentEvents = new Set(current.events)
      const events = [...seen.events.filter(id => currentEvents.has(id)), ...current.events.filter(id => !knownEvents.has(id)).slice(0, completed.length)]
      save({ ...current, visible: seen.visible + completed.length, events,
        slots: current.slots.filter(id => !pending.includes(id) || completed.includes(id)) })
    },
    acknowledge: save,
    get failed() { return error },
  }
}
export type GrowthMemory = ReturnType<typeof createGrowthMemory>
