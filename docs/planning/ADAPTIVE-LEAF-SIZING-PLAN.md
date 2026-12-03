# Adaptive Leaf Sizing: Visual and Technical Proposal

- Task: `MUSIC-TREE-ADAPTIVE-LEAF-SIZING-PLAN-001` (planning and visual proposal; Medium risk)
- Author: Claude (developer/planner). Cycle 3 revision: 2026-12-03, addressing the updated `review-1.json` (Request Changes for the latest PO direction).
- Status: **proposal for PO visual/technical choice; nothing implemented** (no file under `src/` changed by this task).
- Outcome against the latest PO direction: **ALIGNED**. Open choices are D1-D3 (§1).
- Visual evidence: `.ai/workflow/tasks/MUSIC-TREE-ADAPTIVE-LEAF-SIZING-PLAN-001/visual/index.md`
- Evidence and harness: `.ai/workflow/tasks/MUSIC-TREE-ADAPTIVE-LEAF-SIZING-PLAN-001/evidence/`

**What changed in cycle 3**
- The PO direction (§2) replaces the mandatory 50 % target. 60 % is an acceptable lower bound, and a stage whose canopy would become crowded stops there.
- Each stage now has a **visual capacity V**. Up to V, leaves are added individually and shrink by the approved formula. Above V the canopy is **final**: the same leaves, positions and size. There are no overflow bunches and no further thinning, while the real total stays in the counters outside the tree.
- The cycle-2 operand question (literal vs capped) and the 50 % examples are withdrawn. The cycle-2 corrections to movement and placement statements remain valid and are kept (§5.2).

## 1. Summary

**Sizing rule.** For a stage with visible fixed-slot capacity C (14/24/36/50/58) and visual capacity V:

`drawn = min(leafCount, V)`; `scale = clamp((drawn / C)^-0.4, 0.6, 1)`, rounded to 0.001.

- `leafCount` is the renderer's real input, the visible leaf balance.
- At or below C nothing changes; markup is byte-identical to today's. This covers the 2-leaf new tree and the Welcome tree.
- Between C and V every leaf is an individual crystal leaf on a visible branch. All leaves share one size, which shrinks with the approved exponent.
- From V on the drawing is identical for every further leaf (verified for every count up to 10C, plus 500/1000/5000). No numbers appear on the tree. The exact total stays in the existing "Leaves N" counter (`App.tsx`) and in all data.
- V never exceeds 2C, so the smallest leaf size used is 75.8 %. The 60 % clamp is a safety bound, not a target.

**Candidate visual capacities (PO choice D1)**

| Set | Stage 1 | Stage 2 | Stage 3 | Stage 4 | Stage 5 |
| --- | --- | --- | --- | --- | --- |
| **A (recommended)** | **28** (2.0x, 75.8 %) | **42** (1.75x, 79.9 %) | **54** (1.5x, 85 %) | **75** (1.5x, 85 %) | **87** (1.5x, 85 %) |
| B (more open) | 24 (1.71x, 80.6 %) | 36 (1.5x, 85 %) | 45 (1.25x, 91.5 %) | 62 (1.24x, 91.8 %) | 72 (1.24x, 91.7 %) |
| C (denser reference) | 28 (2x, 75.8 %) | 48 (2x, 75.8 %) | 72 (2x, 75.8 %) | 100 (2x, 75.8 %) | 116 (2x, 75.8 %) |

Set C is the 2x reference that the review found crowded at Stages 3-5. It is shown for comparison and not recommended. Any per-stage mix of the sets is possible, as long as V does not decrease from one stage to the next.

**Unchanged:** accounting, initial baselines (2 leaves / version 3), earning, punishment, rewards, stages and thresholds, saved data, branch geometry, artwork, fixed slots and the cycle-2 placement sequence (verified identical).

### Decisions needed from the PO

| ID | Question | Options | Claude's recommendation |
| --- | --- | --- | --- |
| D1 | Visual capacity V per stage | Set A, B or C above, or a per-stage mix (non-decreasing) | **Set A.** It is the last point before the crowding indicators turn (§4) and keeps leaves at 76-85 %. Stage 1 can use 2x because its few branches stay open. |
| D2 | Duplicate fixed slots 20/055 (same attachment, 1.0 apart) and 22/056 (5.1 apart), Stages 4-5 | **A** keep as accepted and disclose. **B** presentation-only fan: 055 to 68°, 056 to -38° (a `treeStageBlueprints.ts` data edit). | **A.** B places them close to the Stage 5 crown ornament. |
| D3 | Fruit clearance for generated leaves | **A** stage-aware: reward slots plus the stage's drawable fixed fruit. **B** all ten fixed fruit slots at every stage. | **A.** It spreads Stage 1-2 leaves instead of piling them on the central branch. All Set A/B values fit under either option. |

## 2. Goal Alignment

**Latest PO direction.** Sources:
- Relayed in the updated `review-1.json` (2026-12-03 15:42), with the same wording in `evidence/implementation-handoff.txt`.
- Applied here at the user's instruction to make the review's changes.

What the PO set out:
- Shrinking may stop at 60 %; this is a lower bound, not a requirement for every stage to reach it.
- When further rendered leaves would crowd the tree, that is the stage's final visual state.
- Every real earned leaf, baseline, saved progress, stage, threshold, reward and punishment rule is preserved.
- No numbered badges.

The proposal follows this. Two points remain Claude's proposals awaiting the PO's choice: the specific V values (D1) and the claim that they match "comfortable" fullness.

**Earlier approved principle.** The exponent -0.4 and per-stage visible capacities are kept unchanged. The former 50 % floor is superseded by the PO's 60 % bound, and the operand is the visible count up to V.

**Sources examined.**
- `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, `docs/ai/ACTIVE_TASK.md`.
- The task `instruction.json` and `review-1.json` (current version).
- The Shared AI contract (cycle 1).
- Prior acceptance records, reused from cycle 1 and unchanged:
  - `TREE-RENDER-FIX-001` and `WELCOME-DEMO-REFINE-001`, accepted 2026-12-02;
  - Two Leaves, accepted via `PLAN-001/report.json` and `review-4.json`.
- Renderer source; its hashes were re-verified (§8.1).

**Scope boundary.**
- This revision stays inside the planning task's allowed files: this document, the task `visual/`, `evidence/` and `developer-result.json`.
- The task folder also contains `evidence/implementation-handoff.txt`, an implementation and publication handoff, and `evidence/claude-implementation-run.jsonl`, a separate Claude session log containing only start-up and API-retry entries with no tool actions. Neither was written in this session.
- This revision does **not** act on the handoff: no `src/` change, no release change, no push. Whether and when implementation starts is the PO's decision.

**Presentation-only boundary.** Only `TreeLeaves`' drawing of a given `leafCount` changes. It does not touch storage, `selectLeafState`, the punishment ledger, reward reminders, stage progression, initial baselines or any data interface.

**Deferred (not in scope):** Music Spirit Unlock Progression, botanical diversity, seasonal blossoms, magical effects, saved layouts and any initial-leaf change.

## 3. Sizing rule

### 3.1 Formula and bounds

`adaptiveLeafScale(drawn, C) = drawn <= C ? 1 : clamp(round3((drawn / C)^-0.4), 0.6, 1)`, with `drawn = min(leafCount, V)`.

| drawn / C | 1.0 | 1.25 | 1.5 | 1.75 | 2 | 3 | 3.586 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| scale | 100 % | 91.5 % | 85 % | 79.9 % | 75.8 % | 64.4 % | 60 % (bound) |

- Rounding is to the nearest 0.001, and the result never increases with more leaves.
- C is `createLeafRenderPlan(stage, n).fixedSlotCapacity`, the visible slots: 14/24/36/50/58. Raw lists would give 14/24/36/52/64 because they include hidden-branch slots.

### 3.2 What scales

- **Scales:** every drawn leaf, fixed or generated. Each sits in one `matrix(s 0 0 s ax(1-s) ay(1-s))` wrapper about its own attachment point, so stem, attachment dot and blade scale together.
- **Unchanged:** trunk, branches, flowers, fruit, companions and backgrounds, and `MusicLeaf`'s own transform, gradients, colours, translucency and glow.
- At s = 1 no wrapper is emitted, so the markup is byte-identical.

### 3.3 Final canopy above V

| Visible leaves N | Drawing |
| --- | --- |
| 0 ≤ N ≤ C | fixed slots, 100 %, byte-identical to today |
| C < N ≤ V | N individual leaves; the next one takes the next sequence position; common size by the formula |
| N > V | **exactly the drawing at N = V** (same leaves, positions, size); no bunches, no single overflow leaves |

Consequences, all within the PO direction and disclosed for the PO:

- **Earned leaves.** Leaves above V are counted and shown in "Leaves N" but add nothing to the canopy until a stage-up raises V. Under Set A, the tutorial's Stage 1 frame at 30, Stage 3 frame (58), Stage 4 frames (90-110) and Stage 5 frame (123) are final canopies.
- **Punishment.** Loss that leaves N ≥ V does not change the canopy. Once N drops below V, the newest positions disappear first and the remaining leaves grow slightly, as at any count below V.
- **Interaction.** The newest leaf stays selectable while it is drawn (N ≤ V). In a final canopy no leaf is selectable, which matches today's rule that no leaf is selectable once overflow bunches exist.
- **Bunches.** Today's renderer draws up to 8 unnumbered bunches above C+24. The proposal removes them, so their existing tests change (§7.1).

## 4. Choosing V (crowding evidence)

**Method.** V was chosen by breathing space and readability, not by how many positions fit: there are 44/57/63/71/76 generated positions, far more than any V uses. Two evidence sources were used.

**1. Actual-artwork previews by the reviewer** (agent-reported; `evidence/po-visual-check/`, produced during the PO-authorized inspection and not by Claude).
- The reviewer's finding: around 2x, central leaves overlap and hide more branch structure, especially at Stages 3-5, while about 1.5x keeps clearer gaps.
- Claude viewed six of these 300 px PNGs read-only: Stage 1 at 28, Stage 2 at 48, Stage 3 at 54/72 and Stage 4 at 75/100.
  - Stage 1 at 28 still shows open branches.
  - Stage 4 at 100 has a visibly busier centre than at 75.

**2. Flat-silhouette crowding curve (Claude, `evidence/crowding.json`).** This measures geometry overlap, not artwork readability. It uses the approved formula without a freeze, at every count from C to 2.5C. Values at C / 1.25x / 1.5x / 1.75x / 2x:

| Stage | Leaves under 40 % visible | Branch pixels covered by leaves |
| --- | --- | --- |
| 1 | 7.1 / 5.9 / **0** / 0 / 0 % | 24 / 27 / 32 / 33 / 36 % |
| 2 | 12.5 / 10 / 5.6 / **4.8** / 4.2 % | 33 / 42 / 42 / **43** / 50 % |
| 3 | 19.4 / 13.3 / **11.1** / 9.5 / 8.3 % | 40 / 47 / **51** / 55 / 61 % |
| 4 | 22 / 16.1 / **14.7** / 18.4 / 20 % | 43 / 53 / **60** / 63 / 64 % |
| 5 | 24.1 / 15.3 / **17.2** / 18.8 / 18.1 % | 44 / 57 / **64** / 66 / 68 % |

**Reading.**
- Stage 1 stays open up to 2x.
- Stage 2's branch coverage jumps between 1.75x and 2x.
- At Stages 4 and 5 hidden leaves rise again after 1.5x, and at Stage 3 branch coverage keeps climbing (51 → 61 %).
- These turning points give Set A. Set B stops about one step earlier for more open space. Set C shows the denser 2x state.
- V must not decrease across stages, otherwise a stage-up would remove drawn leaves. This is why Stage 5 is not set below Stage 4's 75 even though its hidden-leaf share is lowest near 1.25x (72 leaves).

At the chosen final canopies (`evidence/diagnostic-visibility.json`), leaves under 40 % visible are:

| Stage | Today's renderer at Set A's count | Set B | Set A | Set C |
| --- | --- | --- | --- | --- |
| 1 | 5 | 0 | 0 | 0 |
| 2 | 11 | 2 | 2 | 2 |
| 3 | 14 | 6 | 6 | 6 |
| 4 | 24 | 10 | 11 | 20 |
| 5 | 31 | 11 | 15 | 21 |

The authored slots already have 1/3/7/11/14 such leaves at capacity.

## 5. Composition: placement, freeze, movement

### 5.1 Deterministic growth sequence (unchanged from cycle 2)

1. **Fixed slots first,** in today's order, unchanged.
2. **Candidates** every 7 arc units along visible unlocked branch centre lines, from 10 units in, on both sides, with stems of 14 and 23. Leaves face away from the branch, with rotation clamped to ±70°.
3. **Rejected candidates:**
   - outside the crown bounds (x 28-372, y 38-305);
   - within 31 units of a reserved fruit centre (D3);
   - within 12 units of a fixed slot.
4. **Farthest-point order,** with minimum spacing 10, so every prefix is evenly spread.
5. **Carry-over:** a stage starts with the previous stage's positions that still fit.
6. **Identity:** size class and colour come from the position's own ordinal. Production keeps `generated_leaf_s{stage}_{NNNN}` IDs.

Placement clearances are still evaluated at a 50 % reference size, as reviewed in cycle 2. That is conservative for every drawn size ≥ 60 %. The sequences are verified byte-identical to the cycle-2 prototype (`seqcheck.mjs`).

### 5.2 Measured behaviour (prototype; every count 0 … 10C, plus 500/1000/5000; all stages, all three sets)

- **Stability:** monotonic size; `drawnLeafCount = min(N, V)`; `totalLeafCount = N`; 0 bunch elements.
- **Final canopy:** the plan at every N > V is identical to the plan at V. That held in 115-511 counts per stage and set. Rendered checks found 106 trees above V on the sheets, each with leaf-layer and whole-tree markup identical to the tree at V.
- **Interaction:** no leaf is selectable in a final canopy.
- **Placement records** never change when a leaf is added.
- **Drawn movement:** drawn centres move slightly along their own stems as the common size shrinks below V. The largest single step is 0.64 crown units (Stage 1, 14→15); then 0.38/0.26/0.19/0.17. The largest size step is 2.7/1.6/1.1/0.8/0.7 %, at the first leaf above C. From V on, nothing moves.
- **Geometry:**
  - Drawn stems are at most 22.9 units.
  - Attachments are at most 0.57 from the branch centre line.
  - Every generated leaf is ≥ 31.6 units from every drawable fruit centre (Set A ≥ 34.7).

### 5.3 Stage transitions (Set A; visible N unchanged across the stage-up)

| Stage-up at N | Size before → after | Drawn before → after | Kept in same placement |
| --- | --- | --- | --- |
| 1→2 at 32 (tutorial) | 75.8 (final) → 89.1 % | 28 → 32 | 22 |
| 2→3 at 58 (tutorial) | 79.9 (final) → 85 % (final) | 42 → 54 | 41 |
| 3→4 at 90 (tutorial) | 85 → 85 % (both final) | 54 → 75 | 51 |
| 4→5 at 123 (tutorial) | 85 → 85 % (both final) | 75 → 87 | 74 |
| 1→2 at 84 | 75.8 → 79.9 % (both final) | 28 → 42 | 28 |

- A stage-up never reduces drawn leaves, because V is non-decreasing.
- The new stage's fixed slots take over some generated positions, which is the only time leaves change position. This coincides with the existing stage transition.

### 5.4 Known fixed-slot overlaps and leaf_slot_15

Fixed-slot centres closer than 12 units at Stage 5: 01/06, 01/058, 03/17, 03/031, 09/035, 14/033, 17/031, 18/19, **20/055 (1.0, same attachment)**, **22/056 (5.1)**, 24/25, 028/044 and 042/052.
- Sizing does not separate them (D2).
- Generated positions keep ≥ 12 units from every fixed slot.

`leaf_slot_15` stays as accepted (PO 2026-12-01). Scaling about its attachment keeps it on the visible branch.

## 6. Implementation & Integration (for a later, separately authorized implementation)

### 6.1 Candidate production files

| File | Change |
| --- | --- |
| `src/domain/leafRendering.ts` | Add `adaptiveLeafScale`, the memoised per-stage `generatedSequence`, a `VISUAL_CAPACITY` table (chosen set) and `visualCapacity(stage)`. Replace the `MAX_GENERATED_LEAVES = 24` / `branchPlacement` overflow and the cluster creation with `min(N, V)` sequence leaves. `LeafRenderPlan` gains `leafScale`, `visualCapacity`, `drawnLeafCount`, `totalLeafCount` (= N) and `finalCanopy`; `clusters` becomes always empty, or is removed together with its tests. Reuses `BRANCH_CURVES`, `branchPoint`, the visible-slot filter and the fruit slot lists; no new module or dependency. |
| `src/components/tree/TreeLeaves.tsx` | Wrap each drawn leaf in the attachment-centred matrix when `leafScale < 1` (fragment key; nothing extra at s = 1). Remove the bunch branch. Interactive rule: the last drawn leaf is selectable only when `!finalCanopy`. |
| `src/components/tree/MusicLeaf.tsx` | Optional `hitScale` prop. When the interactive leaf is scaled, add `<circle className="fruit-hit-target" r={22 / scale}>` inside its group (22-unit touch target). Without the prop, markup is identical. |
| `src/domain/leafRendering.test.tsx` (+ one focused test file) | §7.1 |

No change to:
- `MusicTree.tsx` or `WelcomeScene.tsx`;
- `treeStageBlueprints.ts` (unless D2-B is chosen);
- `index.css`;
- data, repository or cloud code, engines and rules;
- `featureFlags.ts`, packages or config.

### 6.2 Compatibility

- **SVG IDs:** gradient IDs stay `${idPrefix}leaf-gradient-${leaf.id}`. The wrapper adds no IDs. All 289 rendered trees had 0 duplicate IDs.
- **Welcome:** byte-identical (Stage 2, 22 leaves).
- **Demo:** starts at 2 leaves, which is identical.
- **Tutorial:** frames up to 15 leaves and the Stage 2 frame at 32 draw every leaf; the other later frames show final canopies (§3.3).
- **Other `MusicTree` callers** need no change.

### 6.3 Risks and rollback

- **Earned leaves above V** are not drawn until the next stage. This follows the PO direction; the counter shows the progress.
- **Authored overlaps** at Stages 4-5 are unaffected (D2).
- **Rendering cost:** at most 116 drawn leaves under Set C, 87 under Set A (today up to C+24 leaves plus 8 bunches = 90). The sequence costs about 89 ms once.
- **Rollback:** revert the three source files and the tests. Nothing is persisted or migrated.

## 7. Proposed test and acceptance trace (later implementation gate)

### 7.1 Focused checks

| Requirement | Test |
| --- | --- |
| Formula and 60 % bound | `adaptiveLeafScale` returns 1 at 0 … C and the reference values at 1.25x/1.5x/1.75x/2x. It never returns below 0.6 (e.g. 10C gives 0.6) and never above 1. |
| Visual capacity | `visualCapacity` = chosen V per stage. V is non-decreasing across stages, V ≤ C + generated positions, and `adaptiveLeafScale(V, C)` ≥ 0.6. |
| Final canopy | For every stage and N in V+1 … 10C, plus 500/1000/5000: plan leaves (ID, x, y, attachment, rotation, size, colour) and `leafScale` equal the plan at V. Rendered leaf-layer markup at N equals the markup at V. No `leaf-overflow-cluster` elements. |
| Totals | `totalLeafCount === N` and `drawnLeafCount === min(N, V)` for all N, including punished balances. The data layer is untouched (existing accounting tests kept). |
| Growth below V | n → n+1 keeps every existing placement record; drawn centres move only along their stems by ≤ `stem × Δscale` (≤ 0.65); scale is monotonic. |
| Branch, stem, fruit | Every generated leaf: attachment ≤ 6 from its visible branch, drawn stem ≤ 24, centre ≥ 31 from every drawable fruit centre. Fixed slots unchanged. |
| Stage changes | For each stage-up at the same N, drawn count never decreases, and carried positions keep their placement. |
| 2-leaf start and Welcome | Markup at every n ≤ C (all stages, with and without `idPrefix`) equals today's golden. Stage 1 at 2 leaves and the Welcome tree are byte-identical. |
| No numbers, IDs, interaction | Existing no-visible-numbers and `treeIdPrefix` tests kept. The newest drawn leaf is the only `role="button"` leaf when N ≤ V; none in a final canopy. Hit circle only when scaled. |
| Determinism | Identical plans on repeated calls and fresh import (existing replay test kept). |

**Existing assertions that change.** These edits must be approved in the implementation task:
- "uses bounded clusters" and "+24 generated leaves" are replaced by the final-canopy tests above.
- Branch-attached count expectations become `V - C`.
- Under D3-A only, the fruit set becomes "fruit drawable at the stage" for Stages 1-4.

Flat-silhouette metrics are QA evidence, not acceptance proof of readability.

### 7.2 Visual acceptance

Re-capture `visual/` from the implemented code at 390 px and 1280 px:
- the five stages at capacity, V and high/exceptional counts;
- Stage 1 at 2 leaves;
- adjacent counts around C and V;
- stage transitions.

Compare with this proposal and the chosen V. A browser or offline actual-artwork capture needs the PO's authorization for that task.

### 7.3 Full gate

- `npm test`, `npm run lint`, both TypeScript project checks and `npm run build`.
- `featureFlags.ts` unchanged.
- Unchanged-file check for rules, engines and data.
- Backup/persistence byte check.

## 8. Verification & Risk

### 8.1 Verified in this session (cycle 3)

- **Renderer tests:** `npx vitest run src/domain/leafRendering.test.tsx src/domain/stageTwoRendering.test.tsx src/components/tree/treeIdPrefix.test.tsx src/domain/treeStageBlueprints.test.ts`. These test the accepted production renderer (baseline), not the proposal; the result is in `developer-result.json`.
- **Source hashes:** `sha256sum -c evidence/source-sha256.txt` shows 9/9 OK, so the renderer is unchanged.
- **Scratch harness** (real modules through Vite SSR and `react-dom/server`; "current" = unmodified `MusicTree`):
  - `metrics.mjs`: §5.2 and §5.3 for Sets A/B/C.
  - `crowd.mjs`: §4 curve.
  - `seqcheck.mjs`: sequences identical to cycle 2.
  - `identity.mjs`: 374 states ≤ C byte-identical; Welcome identical; plan stem ≤ 23.6.
  - `story.mjs`: 16 tutorial frames; Set A sizes 75.8-100 %.
  - `build.mjs`: 13 sheets, 289 trees, 0 numeric `<text>`, 0 duplicate IDs, 0 bunch elements, minimum size shown 75.8 %. 106 final-canopy trees are identical to their V tree (leaf layer and whole tree).

### 8.2 Reused or agent-reported

- The reviewer's actual-artwork previews and judgement (`evidence/po-visual-check/`, §4).
- Accepted reviews' full-suite results for their states.
- Two Leaves behaviour from `review-4.json`.

### 8.3 Unknown or not verified

- **Claude did not view the HTML sheets in a browser.** Glow, translucency, clipping, responsive layout and animation at reduced size are unverified. Readability is judged from the reviewer's offline actual-artwork previews and flat silhouettes only.
- The final V values are a visual judgement for the PO (D1).
- Real-device performance, touch feel and live account/cloud states are unknown; no real data was accessed.

## 9. Stop point

The cycle 3 proposal is ready for the PO's choice of D1-D3.
- No application code, tests, data, dependencies, flags or release settings were changed.
- No agent or reviewer was launched; nothing was committed or pushed.
- Implementation, including the handoff found in `evidence/implementation-handoff.txt`, proceeds only on the PO's explicit go-ahead in the session that will do it.

## 10. Implementation notes (MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001, 2026-12-03)

Appended by Claude (developer) after implementation. Sections 1-9 above are the reviewed proposal and are left unchanged. The PO's choices applied: **Set A** (28/42/54/75/87), **D2-A** (duplicate fixed slots kept as authored) and **D3-A** (stage-drawable fixed fruit plus reward slots reserved).

**What changed (presentation only)**
- `src/domain/leafRendering.ts`:
  - `adaptiveLeafScale`, `VISUAL_CAPACITY` (Set A), `visualCapacity` and the memoised `generatedLeafSequence` (§5.1). The sequence is ported from the reviewed prototype without its scratch setters, capacity sets or fan option.
  - `createLeafRenderPlan` draws `min(N, V)` individual leaves. It adds `leafScale`, `visualCapacity`, `drawnLeafCount`, `totalLeafCount` (= N) and `finalCanopy`.
  - `clusters` is always empty, and `representedLeafCount` stays equal to N for existing readers.
  - The former `+24` placement and the overflow bunches were removed.
- `src/components/tree/TreeLeaves.tsx`:
  - Each leaf is wrapped in `matrix(s 0 0 s ax(1-s) ay(1-s))` about its attachment only when s < 1, so at or below C the markup is unchanged.
  - The newest drawn leaf is selectable only when `!finalCanopy`. The bunch markup was removed.
- `src/components/tree/MusicLeaf.tsx`: optional `hitScale`.
  - When an interactive leaf is scaled, a transparent `<circle class="leaf-hit-target fruit-hit-target">` sits **inside** the interactive group, with a drawn radius of 13.5.
  - Measured: a scaled newest leaf is ≥ 35.96 from every drawable Music Fruit centre, so 13.5 + 22 never overlaps a fruit target. Reward fruit is drawn above the leaves.
  - Without the prop the markup is unchanged.
- No change to data, storage, rules, engines, stages, baselines, `featureFlags.ts`, `index.css`, `MusicTree.tsx`, Welcome or the tutorial.

**Verification of the port**
- Plans are identical to the reviewed prototype (Set A, D3-A) in 1,840 states: every count 0…10C plus 500/1000/5000, for all stages.
- Generated positions: 44/57/63/71/76.
- Final sizes: 75.8/79.9/85/85/85 %.
- The §5.3 transitions are reproduced exactly.
- At or below C, the leaf-layer markup for every count is byte-identical to the HEAD `9e1e499` renderer. This covers all stages, with and without the Welcome prefix and with and without a leaf handler, and is pinned by SHA-256 in `src/domain/adaptiveLeafSizing.test.tsx`.

**Tests**
- Updated: `src/domain/leafRendering.test.tsx`, `src/components/tree/treeIdPrefix.test.tsx`.
- Added: `src/domain/adaptiveLeafSizing.test.tsx`, `src/components/tree/adaptiveLeafSizing.test.tsx`.
- With the user's explicit approval in the implementation session, test-only edits outside the original file list:
  - drawn-leaf expectations became `min(N, V)` in `src/data/actualLeafDisplay.test.tsx`, `src/data/treeRendering.integration.test.tsx` and `src/tutorial/GrowthStory.test.tsx`; every exact-total, counter, ledger and earned assertion is unchanged;
  - the Stage 1 and 2 digests in `src/domain/__snapshots__/stageTwoRendering.test.tsx.snap` were regenerated (29 leaves is above C there), with the residual digests outside the leaf layer unchanged.
- Gate results: see the task's `developer-result.json`.

**Evidence:** `.ai/workflow/tasks/MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001/evidence/`
- `baseline/`: byte backups and unchanged-file hashes.
- `visual/`: offline HTML sheets at 1280 px and 390 px, built from the implemented renderer with the real stylesheet.
- `harness/build-sheets.mjs`.
- The sheets are offline markup, **not** browser or device validation. Glow, clipping, touch feel and performance on real devices remain unverified.

**Cycle 2 (review-1 follow-up, 2026-12-03)**
- The 5 full-suite failures were stale assertions in the git-ignored `artifacts/tree-rendering-regression/unchanged.test.tsx` (TREE-RENDER-FIX-001), which pinned the pre-change leaf drawing above C.
- With the user's explicit, narrow test-only exception, its leaf byte-identity loop now covers only counts at or below C, where adaptive sizing is byte-identical. Its TreeStructure comparisons are unchanged.
- Above-C behaviour stays covered by `src/domain/adaptiveLeafSizing.test.tsx`.
- No production, accounting or design change.
- A byte backup of the file before the edit is in `evidence/baseline/artifact-test-before-cycle2.zip`. Gate results are in `developer-result.json` (cycle 2).
