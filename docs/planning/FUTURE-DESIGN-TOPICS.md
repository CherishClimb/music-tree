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

## Two separate leaf-design directions — PO-approved, 2026-12-02

**Sequence:** prepare two separate, focused task proposals only after the current
`MUSIC-TREE-WELCOME-DEMO-REFINE-001` task is explicitly accepted. Its report was
verified as `accepted` on 2026-12-02. Do not combine
them into one implementation. These are approved product directions, not final
technical proposals or implementation approval. Present alignment findings and
the minimum implementation scope for each separately, then obtain PO approval
before implementation through the existing project workflow.

### Task 1 — Two Initial Leaves for New Trees

**PO revision, 2026-12-02:** this replaces the earlier configurable 1–16 selection
and three-leaf default. No user-configurable initial-leaf setting, setup selector,
confirmation/locking flow or Settings preview is requested.

**Risk direction: High**, because persistent progress initialization is affected.
The project's required independent WORK review applies before acceptance.

- Newly created trees start with **exactly 2 fixed initial leaves**. The parent cannot choose or edit this value.
- Preserve the original initial leaf count and all existing progress for every existing user. The new default must not retroactively affect existing accounts, guest trees, achievements or rewards.
- Preserve each existing tree's actual saved baseline and progress; do not assume all existing users have 12 leaves or reset them to 12. Current code defaults to 16 and recognizes legacy 12/29 cases, including normalization that currently upgrades some untouched states. The proposal must address those existing-state paths explicitly so the new default cannot rewrite them.
- Keep initial leaves distinct from leaves earned through practice.
- Respect guest, tutorial and account-specific isolation, including guest-to-account transitions. This direction does not authorize automatic transfer of guest progress into an account.

**Required verification:** exactly-two initialization for genuinely new trees;
existing 12/16/29 and progressed-state compatibility; load/reload, backup and
cloud persistence; reward/achievement and punishment regressions; and affected
guest/account/tutorial isolation boundaries. Do not relabel initial leaves as
practice awards or create retrospective rewards.

**Context to inspect when preparing the proposal:** the current fixed baseline
and versioning in `src/domain/initialLeafBaseline.ts`, fresh/demo creation and
legacy normalization in `src/data/localRepository.ts`, initial/practice-leaf
accounting in `src/domain/leafGrowth.ts`, reward/achievement initialization,
backup/cloud validation and existing isolation authority. In particular, do not
assume that changing one constant preserves existing users or reward baselines.
These are inspection references, not an approved migration design.

### Task 2 — Adaptive Leaf Sizing

**Risk direction: Medium**, provided the change remains strictly visual.

**Prerequisite:** independently verify that
`MUSIC-TREE-TREE-RENDER-FIX-001` is completed and explicitly accepted before
preparing this proposal. Its report was verified as `accepted` on 2026-12-02;
the corrected renderer is committed in `5f0bde9`. Recheck current authority and
renderer state when proposal preparation begins.

Use the PO-approved scaling principle:

```text
scale = clamp((leafCount / baselineCapacity)^(-0.4), 0.5, 1.0)
```

Calculate the baseline capacity separately for each growth stage from the
accepted corrected renderer. Its currently recorded visible fixed capacities
are **14, 24, 36, 50 and 58**; reverify these against the actual renderer rather
than using the unfiltered slot-list length. The proposal must explain the
presentation count supplied to the formula and handling of zero/small counts
without changing actual accounting.

| Leaf count relative to baseline | Approximate relative leaf size |
| --- | --- |
| 100% | 100% |
| 120% | 93% |
| 150% | 85% |
| 200% | 76% |
| 300% | 64% |
| 400% | 57% |
| 600% | 50% |

- Cap size at **100%** of original dimensions, with a **50%** minimum; decrease dimensions progressively as leaf count increases.
- Preserve original artwork, colours, translucent appearance and tree identity.
- Maintain natural branch attachment and balanced spacing. Avoid excessive overlap, floating leaves, numbered clusters and visible numerical badges on the tree.
- Prioritize individual leaves. At minimum size, preserve an elegant composition instead of forcing unlimited leaves into the canopy.
- Never change actual leaf accounting, growth thresholds, reward rules, punishment rules or saved progress. Any limit on rendered density is a presentation choice, not a deletion or cap of earned leaves.

**Required visual comparisons using the actual Music Tree renderer:** all five
growth stages; Stage 1 with 1, 2, 3, 12 and 16 initial leaves (including the revised
new-tree default and earlier requested synthetic examples); normal and high leaf
counts; before/after adaptive sizing; mobile and desktop layouts. The initial
leaf examples can be synthetic preview inputs and do not authorize implementing
Task 1 as part of Task 2.

### Shared boundaries for these two proposals

- Keep task proposals and any later implementations separate and proportionate.
- Do not add growth mechanics, seasonal blossoms, magical effects or unrelated redesigns. Earlier broader visual directions do not expand either of these two tasks.
- Use focused tests during development and full verification at the appropriate acceptance gates.
- Do not automatically launch Codex or any additional agent, commit, push or deploy. Approval of a direction or proposal is not an agent launch or release authorization.
- Do not prepare final development instructions or begin implementation before the relevant concrete proposal is approved.

## The Grand Bloom — Completed Musical Journey

- **Recorded:** 2026-12-03, direct PO decision.
- **Status:** PO-approved design direction, deferred pending detailed planning and separate implementation approval.
- **Priority:** Adaptive Leaf Sizing remains the next priority. Recording this direction does not change current development priorities or authorize implementation.

### Completion criteria

Both conditions must be fulfilled:

- Reach Stage 5.
- Have at least **90 actual remaining leaves**, after deducting lost leaves. This is the actual remaining balance, not the number of leaves drawn in a visually capped canopy.

### Product principles

- Music Tree has a meaningful completion milestone rather than endless growth stages.
- Completion unlocks a special celebration and a unique permanent visual reward for the tree.
- Once achieved, completion cannot be revoked by subsequent leaf loss.
- Preserve all existing achievements, musical spirits and practice history.
- The completed tree remains accessible.
- Do not introduce additional growth stages.

### Future design decisions

- Final reward artwork and completion ceremony.
- Post-completion practice, growth and leaf-loss rules.
- Integration with Postcard Studio and Time Capsule.
- Optional adoption of another Music Tree while preserving the completed tree.

### Scope boundary

This entry records a future product direction only. It does not modify application code, growth formulas, reward rules or persistent data. Post-completion rules remain open for detailed planning; no implementation or additional agent launch is authorized by this record.
