# Future design topics

Topics the PO has recorded for later. Approval status and prerequisites are recorded per topic; approved design directions do not approve a concrete design or its implementation.

## Tree canopy beauty, leaf density and long-term visual development

- **Recorded:** 2026-12-01, PO decision during the Stage 3 rendering investigation.
- **Topic:** how the tree canopy should look as it fills up over months of practice. This covers how attractive the canopy is, how densely leaves sit as counts grow, and how the tree should keep developing visually over the long term.
- **Why it is separate:** the Stage 3 rendering correction only fixes defects. It removes the guardian-cat, shows the leaf-nibbler only when a leaf loss is imminent, removes the extra numbered fruit pentagons, and puts leaves back on their branches. It must not redesign the tree or add growth mechanics.
- **Context for a later planning task:**
  - each stage has a fixed number of leaf spots: 14, 24, 36, 50 and 58 for stages 1–5;
  - leaves beyond those spots are drawn as up to 24 extra leaves, then as numbered leaf bunches;
  - completed pieces beyond each stage's fixed fruit spots are no longer drawn after the correction, but they stay in saved progress.
- **Constraints:** any later work keeps the growth, reward and punishment rules unchanged unless separately approved.

### Visual Growth Refinement — PO-approved directions, 2026-12-02

The PO approved the following directions and requested a focused visual design
proposal **after the current rendering corrections are completed and accepted**
(`MUSIC-TREE-TREE-RENDER-FIX-001`). This records the PO's decision; it does not
start proposal preparation, launch an agent or approve implementation.

**Natural canopy**

- Introduce variation in leaf size, orientation and placement.
- Connect leaves naturally to visible branches.
- Maintain breathing space and avoid excessive overlap.
- Mature trees should become fuller and more elegant, not overcrowded.

**Botanical diversity**

- Introduce harmonious leaf colour variations and delicate seasonal blossoms.
- Make the five growth stages visually distinctive.
- Preserve the original translucent leaf aesthetic and existing Music Tree identity.

**Magical atmosphere**

- Introduce progressively richer but subtle glow, sparkling leaves and musical effects in later stages.
- Avoid excessive decoration and visually distracting continuous animation.

**Technical boundaries**

- Separate rendered leaf density from earned-leaf accounting where necessary.
- Preserve all actual earned leaves, practice records, achievements and existing growth and punishment rules.
- Do not use numbered clusters as a substitute for elegant visual composition. The PO's separate requirement that no visible numbers appear on the tree remains applicable; its correction was requested in `MUSIC-TREE-TREE-RENDER-FIX-001/review-1.json`.
- Reuse the existing tree artwork and rendering system.
- Keep the proposal proportionate and avoid unnecessary architectural changes.

**Requested proposal and approval gate**

- Verify completion and explicit PO acceptance of the rendering corrections before preparing the proposal.
- Show all five growth stages side by side, including examples with high leaf counts.
- Present the visual concepts for PO approval before implementation.
- Use the accepted corrected renderer as the starting point. The numbered-bunch description above records the earlier renderer, not an approved refinement direction.
