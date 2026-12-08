import { Fragment } from 'react'
import { createLeafRenderPlan } from '../../domain/leafRendering'
import type { Season } from '../../domain/season'
import type { TreeStage } from '../../domain/treeStageBlueprints'
import { MusicLeaf } from './MusicLeaf'
import { useSeason } from './useSeason'

type TreeLeavesProps = {
  stage: TreeStage
  leafCount: number
  onLeafSelect?: (slotId: string) => void
  // MusicTree's optional SVG namespace, applied to every leaf gradient.
  idPrefix?: string
  // A fixed leaf season; without one the leaves follow today's local date.
  leafSeason?: Season
}

// Scales a leaf (stem, attachment and blade) about its own branch attachment point,
// leaving MusicLeaf's own translate/rotate transform untouched.
const scaleAbout = (x: number, y: number, scale: number) => `matrix(${scale} 0 0 ${scale} ${+(x * (1 - scale)).toFixed(3)} ${+(y * (1 - scale)).toFixed(3)})`

export function TreeLeaves({ stage, leafCount, onLeafSelect, idPrefix = '', leafSeason }: TreeLeavesProps) {
  const season = useSeason(leafSeason)
  const plan = createLeafRenderPlan(stage, leafCount)
  const scale = plan.leafScale

  return (
    <g className="tree-leaves">
      {plan.leaves.map((slot, index) => {
        // The newest leaf is selectable only while it is actually the newest drawn leaf;
        // a final canopy (more leaves than the stage draws) has no selectable leaf.
        const onSelect = !plan.finalCanopy && index === plan.leaves.length - 1 ? onLeafSelect : undefined
        const leaf = (
          <MusicLeaf
            id={slot.id}
            slotId={slot.id}
            branchId={slot.branchId}
            variant={slot.color}
            season={season}
            size={slot.size}
            rotation={slot.rotation}
            x={slot.x}
            y={slot.y}
            attachmentX={slot.attachmentX}
            attachmentY={slot.attachmentY}
            onSelect={onSelect}
            idPrefix={idPrefix}
            hitScale={scale < 1 ? scale : undefined}
          />
        )
        // At full size no wrapper is emitted, so the markup stays as before.
        return scale < 1
          ? <g key={slot.id} transform={scaleAbout(slot.attachmentX, slot.attachmentY, scale)}>{leaf}</g>
          : <Fragment key={slot.id}>{leaf}</Fragment>
      })}
    </g>
  )
}
