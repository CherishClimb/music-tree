import { useId, type CSSProperties } from 'react'
import { CreatureIllustration } from '../components/creatures/CreatureIllustration'
import { AvatarIllustration } from '../components/profile/AvatarIllustration'
import { MusicTree } from '../components/tree/MusicTree'
import { seasonOf } from '../domain/season'
import {
  BACKDROP_HEIGHT, BACKDROP_WIDTH, CHILD_PAGE_ANGLE, CHILD_PAGE_GRADIENT, CHILD_PAGE_LIGHT, CHILD_PAGE_LIGHT_GRADIENT,
  cssLinearGradientLine, farthestCorner, PAGE_GRADIENT, TREE_GLOW_GRADIENT, TREE_GLOW_INSET, type GradientStop,
} from './sceneBackdrop'
import { describeTreeSnapshot, snapshotParentRewards, snapshotTreeState, type TreeSnapshot } from './treeSnapshot'
// The live friends' slot and placement definitions, reused unchanged.
import '../components/creatures/creatures.css'
import './treeSnapshot.css'

type SnapshotSceneProps = {
  snapshot: TreeSnapshot
  /** Per-instance SVG namespace (MusicTree's idPrefix pattern). Defaults to a unique one. */
  idPrefix?: string
  /** Test-only preview: allow the artwork's existing idle motion (still honoring reduced motion). */
  motion?: 'static' | 'preview'
}

const stops = (items: readonly GradientStop[]) => items.map((stop) =>
  <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />)

/**
 * The historical scene, rendered from a detached snapshot only. It has no
 * repository, storage subscription, timer, handler or arrival acknowledgment:
 * MusicTree, AvatarIllustration and CreatureIllustration receive the captured
 * values and no callbacks, so nothing in it is interactive or writable. The
 * child's display name is not shown.
 */
export function SnapshotScene({ snapshot, idPrefix, motion = 'static' }: SnapshotSceneProps) {
  const reactId = useId()
  const prefix = idPrefix ?? `tree-snapshot-${reactId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'scene'}-`
  const page = cssLinearGradientLine(CHILD_PAGE_ANGLE, BACKDROP_WIDTH, BACKDROP_HEIGHT)
  const light = { cx: CHILD_PAGE_LIGHT.x * BACKDROP_WIDTH, cy: CHILD_PAGE_LIGHT.y * BACKDROP_HEIGHT }
  const glowBox = {
    x: TREE_GLOW_INSET.left * BACKDROP_WIDTH, y: TREE_GLOW_INSET.top * BACKDROP_HEIGHT,
    width: (1 - TREE_GLOW_INSET.left - TREE_GLOW_INSET.right) * BACKDROP_WIDTH,
    height: (1 - TREE_GLOW_INSET.top - TREE_GLOW_INSET.bottom) * BACKDROP_HEIGHT,
  }

  return (
    <div className="tree-snapshot-scene" data-motion={motion} role="img" aria-label={describeTreeSnapshot(snapshot)} data-snapshot-scene="">
      <svg className="tree-snapshot-backdrop" data-snapshot-layer="backdrop" viewBox={`0 0 ${BACKDROP_WIDTH} ${BACKDROP_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${prefix}backdrop-page`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={BACKDROP_HEIGHT}>{stops(PAGE_GRADIENT)}</linearGradient>
          <linearGradient id={`${prefix}backdrop-child-page`} gradientUnits="userSpaceOnUse" {...page}>{stops(CHILD_PAGE_GRADIENT)}</linearGradient>
          <radialGradient id={`${prefix}backdrop-light`} gradientUnits="userSpaceOnUse" cx={light.cx} cy={light.cy} r={farthestCorner(light.cx, light.cy, BACKDROP_WIDTH, BACKDROP_HEIGHT)}>{stops(CHILD_PAGE_LIGHT_GRADIENT)}</radialGradient>
          <radialGradient id={`${prefix}backdrop-glow`} gradientUnits="userSpaceOnUse" cx={glowBox.x + glowBox.width / 2} cy={glowBox.y + glowBox.height / 2} r={farthestCorner(glowBox.width / 2, glowBox.height / 2, glowBox.width, glowBox.height)}>{stops(TREE_GLOW_GRADIENT)}</radialGradient>
        </defs>
        <rect width={BACKDROP_WIDTH} height={BACKDROP_HEIGHT} fill={`url(#${prefix}backdrop-page)`} />
        {/* CSS paints the first background layer on top: the light over the linear wash. */}
        <rect width={BACKDROP_WIDTH} height={BACKDROP_HEIGHT} fill={`url(#${prefix}backdrop-child-page)`} />
        <rect width={BACKDROP_WIDTH} height={BACKDROP_HEIGHT} fill={`url(#${prefix}backdrop-light)`} />
        <ellipse cx={glowBox.x + glowBox.width / 2} cy={glowBox.y + glowBox.height / 2} rx={glowBox.width / 2} ry={glowBox.height / 2} fill={`url(#${prefix}backdrop-glow)`} />
      </svg>
      <div className="music-friends-world tree-snapshot-world" data-snapshot-layer="world">
        <MusicTree treeState={snapshotTreeState(snapshot)} stage={snapshot.tree.stage} childAvatarId={snapshot.avatar.avatarId}
          parentRewards={snapshotParentRewards(snapshot)} idPrefix={prefix} leafSeason={seasonOf(snapshot.localDate)} />
        {snapshot.creatures.visitors.map((visitor) => {
          const style = visitor.position ? { '--creature-x': `${visitor.position.x * 100}%`, '--creature-y': `${visitor.position.y * 100}%` } as CSSProperties : undefined
          return <div key={visitor.creatureId} className={`creature-visitor creature-slot-${visitor.slot}${visitor.arriving ? ' creature-arrival' : ''}`}
            data-creature-id={visitor.creatureId} data-positioned={visitor.position ? 'true' : undefined} data-arriving={visitor.arriving ? 'true' : undefined} style={style}>
            <CreatureIllustration creatureId={visitor.creatureId} idle={motion === 'preview'} />
          </div>
        })}
      </div>
      <div className="tree-snapshot-avatar" data-snapshot-layer="avatar">
        <AvatarIllustration avatarId={snapshot.avatar.avatarId} />
      </div>
    </div>
  )
}
