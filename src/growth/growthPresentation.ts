import { BRANCH_CURVES, createLeafRenderPlan } from '../domain/leafRendering'
import { TREE_BRANCHES, TREE_STAGE_BLUEPRINTS, type TreeStage } from '../domain/treeStageBlueprints'

export const GROWTH_TIMING = { answer: 200, sand: 450, bud: 300, unfurl: 2400, glow: 2000, gap: 200 } as const
export const GROWTH_BATCH_SIZE = 3

/** Presentation geometry only; never creates, awards or removes leaves. */
export function discoveryPositions(stage: TreeStage, visible: number, count: number) {
  const blueprint = TREE_STAGE_BLUEPRINTS[stage]
  const plan = createLeafRenderPlan(stage, visible)
  const branches = TREE_BRANCHES.filter(branch => branch.visible !== false && blueprint.branchIds.includes(branch.id))
  const branchTop = Math.min(...branches.flatMap(branch => BRANCH_CURVES.get(branch.id)?.map(point => point.y) ?? []))
  const leafTop = Math.min(Infinity, ...plan.leaves.map(slot => slot.attachmentY + (slot.y - slot.attachmentY) * plan.leafScale - (slot.size === 'large' ? 26 : 21) * plan.leafScale))
  const canopyTop = 410 + (Math.min(branchTop, leafTop) - 410) * blueprint.crownScale.y
  const y = canopyTop - 54
  return Array.from({ length: count }, (_, index) => ({
    x: count === 1 ? 200 : count === 2 ? 136 + index * 128 : 98 + index * 102,
    y: y + (count === 3 && index !== 1 ? 5 : 0),
  }))
}
