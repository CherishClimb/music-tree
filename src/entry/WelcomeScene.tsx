import { MusicTree } from '../components/tree/MusicTree'
import { CreatureIllustration } from '../components/creatures/CreatureIllustration'
import type { CreatureId } from '../domain/creatures/creatureCatalog'
import { createInitialTreeState } from '../domain/treeGrowthEngine'
import type { TreeState } from '../domain/types'
import '../components/creatures/creatures.css'

// Explicit sample props only: no repository, storage, profile or account data.
// Stage 2 with leaves inside its fixed slots, so nothing is clustered.
const SAMPLE_TREE: TreeState = Object.freeze({
  ...createInitialTreeState(), stage: 2, leafCount: 22, flowerCount: 2, fruitCount: 0, glowLevel: 2, creatureState: 'hidden' as const,
})

// The four music friends around the crown in the approved reference.
const FRIENDS: readonly { id: CreatureId; slot: string }[] = [
  { id: 'bellwing-bird', slot: 'upper-left' },
  { id: 'rhythm-sprite', slot: 'upper-right' },
  { id: 'chordling', slot: 'lower-left' },
  { id: 'melody-moth', slot: 'lower-right' },
]

/**
 * M1.2-R1 Welcome illustration from the original runtime renderers: the
 * MusicTree (non-interactive: no select handlers) and decorative creature
 * illustrations. Its SVG IDs are namespaced so a hidden live guest tree in the
 * same document cannot capture its paint servers.
 */
export default function WelcomeScene({ label }: { label: string }) {
  return <div className="entry-scene" role="img" aria-label={label}>
    <div className="entry-scene-art" aria-hidden="true">
      <MusicTree treeState={SAMPLE_TREE} stage={2} idPrefix="welcome-scene-" />
      {FRIENDS.map(({ id, slot }) => <span key={id} className={`entry-friend entry-friend-${slot}`}>
        <CreatureIllustration creatureId={id} idle decorative />
      </span>)}
    </div>
  </div>
}
