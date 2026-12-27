import { expect, it } from 'vitest'
import { createLeafRenderPlan, BRANCH_CURVES } from '../domain/leafRendering'
import { TREE_BRANCHES, TREE_STAGE_BLUEPRINTS, type TreeStage } from '../domain/treeStageBlueprints'
import { discoveryPositions } from './growthPresentation'

it('spaces the interactive notes above the actual scaled canopy across all stages and densities', () => {
  for (const stage of [1, 2, 3, 4, 5] as TreeStage[]) for (const visible of [2, 12, 35, 60, 90, 150]) {
    const plan = createLeafRenderPlan(stage, visible)
    const blueprint = TREE_STAGE_BLUEPRINTS[stage]
    const top = Math.min(...TREE_BRANCHES.filter(branch => branch.visible !== false && blueprint.branchIds.includes(branch.id)).flatMap(branch => BRANCH_CURVES.get(branch.id)?.map(p => p.y) ?? []), ...plan.leaves.map(slot => slot.attachmentY + (slot.y - slot.attachmentY) * plan.leafScale - (slot.size === 'large' ? 26 : 21) * plan.leafScale))
    const canopy = 410 + (top - 410) * blueprint.crownScale.y
    const points = discoveryPositions(stage, visible, 3)
    for (const point of points) {
      expect(point.y).toBeGreaterThanOrEqual(-60)
      expect(canopy - point.y).toBeGreaterThanOrEqual(40)
    }
    expect(points[1].x - points[0].x).toBeGreaterThanOrEqual(100)
  }
})
