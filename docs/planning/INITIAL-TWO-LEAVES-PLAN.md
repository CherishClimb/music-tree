# Two Initial Leaves for New Trees: Technical Plan

- **Task:** `MUSIC-TREE-INITIAL-TWO-LEAVES-PLAN-001`. This is a planning task only. Nothing is implemented here.
- **Revision:** cycle 2 (2026-12-03). It reworks the cycle-1 plan to address `review-2.json`, which requested changes. That review was the independent OpenAI cross-model review. It applies the **final PO decisions D1–D6** (§5) and the three corrections accepted from `review-1.json`.
- **Risk:** High. It concerns persistent user data, reward baselines and child data.
- **Planner/developer:** Claude. The Shared AI launch record is `.ai/workflow/tasks/MUSIC-TREE-INITIAL-TWO-LEAVES-PLAN-001/launches/126f0d06-2ccd-4fcb-b593-8bfa6270ce24.json`. Cycle 2 was sent through Shared AI (`rework-2.json`, `via: console`, `agent: claude`). This session launched no other agent or provider.
- **Status:** **accepted by the PO on 2026-12-03**, as a technical plan only. The High-risk independent WORK review is **completed**:
  - `review-3.json` (OpenAI, cross-model) recommends **Accept** for this revision, with no required changes.
  - Earlier reviews: review 1 was same-family (Anthropic) and review 2 (OpenAI) requested changes on cycle 1.
  - Review 3 independently checked the targeted runtime outcomes and the failure classification. It did not rerun the full-suite counts and typechecks, which remain agent-reported.
  - Accepting the plan does **not** authorize implementation. Implementation needs a new Task ID, its own scope, PO authorization, the normal intake and launch, and its own High-risk review. Production still defaults to 16 leaves with marker 2.
- **Starting point:** HEAD `2270bf5` plus the accepted, uncommitted Welcome/demo working tree. `MUSIC-TREE-WELCOME-DEMO-REFINE-001` and `MUSIC-TREE-TREE-RENDER-FIX-001` both have `report.json` status `accepted`. This task changed no file outside its scope.

## 0. Summary

Today, a new tree's initial leaves come from one constant, `INITIAL_EARNED_LEAF_COUNT = 16`. The same constant is also the **target** of a one-time normalization that turns untouched legacy 12-leaf and demo-29 snapshots into 16-leaf trees. Changing the constant alone would therefore rewrite those existing trees to **2** (measured in cycle 1, §3.3).

The final PO decisions settle the design (§5):

1. **New trees (D4):** genuinely new account, guest and cloud "Create new" trees start with **2 leaves, marker version 3**. Only the factories (`createFreshState`, `createInitialTreeState`, `createDemoState`) read the new value.
2. **Freeze (D2):** the 12/29 → 16 normalization is **removed**. Existing 12- and 29-leaf trees stay at 12 and 29 on every load, reload, validation/import and cloud hydration. Trees already migrated to 16 (marker 2) stay 16, and no completed migration is reversed. No path infers an original baseline from a current total.
3. **Developer demo (D5):** a **newly generated** demo or demo reset starts with 2 leaves, marker 3, a baseline of 2, a reminder baseline of 2, a mirrored count of 2 and a creature baseline of 0. **Saved** demo-derived trees are existing trees and stay frozen under D2.
4. **Tutorial (D1 = T2):** the story starts at 2 leaves. Scene 3's first beat moves from day 19 to **day 39**, where the first music friend arrives. Story expectations and docs follow the real engine frames. The story keeps 7 scenes, 16 beats and its timing (≤ 15 s).
5. **Existing local trees and safety copies (D3)** are preserved. **Growth, reward, creature and punishment rules (D6)** are unchanged.

The smallest implementation changes three source files (§3.5). It was prototyped in scratch: it typechecks, and its synthetic check shows every decision holding (§4.1). The full existing suite on the prototype shows only expected fixture couplings, which are classified in §4.4.

## 1. Sources and evidence labels

**Authority:**
- `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, the task `instruction.json` and `C:/Users/viven/Desktop/AI Programmer/AGENTS.md` / `docs/WORKFLOW_CONTRACT.md`, all read in cycle 1.
- `docs/planning/FUTURE-DESIGN-TOPICS.md`, "Two separate leaf-design directions — PO-approved, 2026-12-02", Task 1. This is an **uncommitted working-tree edit**, left unchanged.
- **Final PO decisions D1–D6:** recorded in `review-2.json` (`requiredChanges`, which states they were supplied with the cross-review request) and in the task's `report.json` `remaining` entries (Shared AI, 2026-12-03). The PO's instruction for this cycle is to address `review-2.json`. The planner did not see the PO statement itself, so these decisions are **Recorded**, not independently observed.
- Reviews: `review-1.json` (Anthropic, technical accept with three corrections) and `review-2.json` (OpenAI, request changes).
- Context documents: `docs/leaf-punishment-persistence.md`, `docs/tutorial.md`, `docs/guest-mode.md` and `docs/cloud-persistence.md`, relevant sections only.

**Code inspected:** `src/domain/initialLeafBaseline.ts`, `treeGrowthEngine.ts`, `leafGrowth.ts`, `leafReward.ts`, `rewardReminder.ts`, `leafPunishment.ts` and `creatures/creatureCollection.ts`. `src/data/localRepository.ts` was read in full: the factories, `withProfileDefaults`, both untouched predicates, `parseBackup`, `load`, `loadSnapshot`, `restoreBackupJson`, `resetDemoData` and `recalculateTreeStateFromHistory`. Also inspected: `cloudState.ts`, `cloudSync.ts`, `cloudMusicTreeRepository.ts` (bootstrap), `cloudLocalCache.ts` (`preserveLocalCopy`), `src/guest/guestRepository.ts`, `src/tutorial/growthTimeline.ts` and `src/data/initialLeafBaseline.test.ts`.

**Evidence labels:**
- **Verified:** observed directly in code, or in a command run during this task (§4.1).
- **Recorded:** a statement from a task file or document, such as the PO decisions or the 81 files / 1114 tests baseline.
- **Unknown:** could not be established here (§6).

## 2. Goal Alignment

**Outcome: ALIGNED** with the PO direction of 2026-12-02 and the final decisions D1–D6. It awaits the independent re-review and PO acceptance of this plan.

| PO direction / decision | How this plan meets it |
| --- | --- |
| New trees start with **exactly 2 fixed initial leaves** | `INITIAL_EARNED_LEAF_COUNT = 2`, read only by the factories (§3.5). Account, guest and cloud "Create new" trees all come from `createFreshState` (verified, §3.2). |
| No selector, setting, locking flow or preview | None is proposed. The value is a code constant. |
| Existing users keep their original count, progress, achievements and rewards; do not assume 12 for everyone or reset to 12 | Saved trees keep every persisted value. The 12/29 normalization is removed (D2). No count is inferred (§3.4). |
| **D1 = T2** | Scene 3 beat 1: day 19 → 39. Expectations follow engine frames. 7 scenes, 16 beats and the timing are unchanged (§3.10). |
| **D2 = freeze** | Both normalization statements and their predicates are deleted. Literal 12/29 fixtures stay 12/29 on every path (§3.4, §4.1 B/C). Stored v2 16 stays 16 (§4.1 D, C2). |
| **D3 = preserve** | `isMeaningfulLocalState` is unchanged. Untouched pre-change caches go to `migration` with a safety copy (§3.8). |
| **D4 = marker 3** | `INITIAL_LEAF_BASELINE_VERSION = 3` (§3.6). |
| **D5 = new demo at 2** | `createDemoState` follows the constants: 2, 2, 2, v3, creature baseline 0. Saved demos stay frozen (§3.5, §4.1 P/C/C2). |
| **D6 = rules unchanged** | No engine, reward, creature, stage or punishment formula changes (§3.7). |
| Initial leaves stay distinct from practice awards; no relabelling; no retrospective rewards | Initial leaves stay in `migrationBaseEarnedLeafCount` and practice leaves in `leafGrowthEvents`. No renaming, no reminder backfill. |
| Guest, tutorial and account isolation; no automatic guest-to-account transfer | No storage scope or transition is touched (§3.9). |

**Superseded directions:**
- The **configurable 1–16 selector and 3-leaf default** (PO revision of 2026-12-02).
- The **16-leaf new-profile baseline**, for new trees and new demos only. It is recorded in `docs/leaf-punishment-persistence.md` ("New profiles retain the 16-leaf baseline"), `docs/tutorial.md` (Scene 1, "16 leaves") and the `INITIAL_EARNED_LEAF_COUNT = 16` tests. Existing 16-leaf trees remain valid and unchanged.
- The **automatic one-time 12/29 → 16 upgrade** (D2). It applies to snapshots that have not yet been upgraded. Snapshots it already upgraded keep their result.
- The **cycle-1 proposal of this plan**, which pinned that upgrade to 16 and pinned the demo to 16/v2. It is replaced by this revision. Its evidence is kept as a historical record (`evidence/README.md`).
- **Not combined:** Task 2 (adaptive leaf sizing), canopy redesign, blossoms and magical effects.

**Long-term alignment limits:** the authority is an uncommitted working-tree document plus recorded PO decisions. There is no product requirement for the visual experience of a 2-leaf Stage 1 tree. That belongs to the separate Task 2.

## 3. Implementation & Integration

### 3.1 Current baseline model (verified)

- `src/domain/initialLeafBaseline.ts`: `INITIAL_EARNED_LEAF_COUNT = 16` and `INITIAL_LEAF_BASELINE_VERSION = 2`.
- `PersistedState` fields:
  - `migrationBaseEarnedLeafCount`: the initial/baseline leaves.
  - `rewardReminderBaselineLeafCount`: no reminder at or below this count.
  - `initialLeafBaselineVersion?`: a provenance marker. Code branches only on `1` and `undefined`, inside the two normalization predicates.
  - `treeState.leafCount`: a mirror that `syncLeafCount` rewrites.
  - `creatureCollection.baselinePermanentLeafCount`: 0 when the tree has fewer than 30 leaves at creation.
  - `leafPunishment.openingEarnedLeafCount`: set only at explicit opt-in.
- `selectLeafState` computes `earnedLeafCount = migrationBaseEarnedLeafCount + distinct award dates`. This plan keeps the name.
- The guest scope, every account scope and the tutorial each have their own `createLocalRepository` instance.

### 3.2 Initialization and load paths (verified)

| Path | Where | Final design | Action |
| --- | --- | --- | --- |
| New repository: snapshot key absent | `load()` → `freshState()` | 2 / v3 | Intended |
| Storage unreadable | `load()` catch | 2 in memory, nothing written | Intended (D6) |
| Invalid stored JSON or shape | `load()` catch | Raw value backed up to `…:invalid:<ts>`; replacement tree 2 / v3 | Unchanged behavior (D6) |
| Stored snapshot | `load()` → `withProfileDefaults` → `isState` → `withCreatureCollection`, then writes back | Persisted values kept, including 12 and 29 (**freeze**) | Remove the two normalization statements |
| `reload()` | same `load()` | same | — |
| Explicit import (`restoreBackupJson`) and `validateBackupJson` | `parseBackup` → `withProfileDefaults` | same as load | covered by the freeze |
| Cloud hydration (`loadSnapshot`), then reload | `parseBackup` validates; raw JSON stored; normalized on the next `load()` | same as load | covered by the freeze |
| Cloud validation (`validateCloudState`) | `createFreshState()` as a **shape** template only | Value-independent | No change |
| Cloud bootstrap (`isMeaningfulLocalState`) | Compares with `createFreshState()`, marker deleted | Untouched pre-change caches are meaningful | **D3:** `migration` + safety copy (§3.8) |
| Cloud "Create a new Music Tree" | `cloudSync.initialize('new')` → `createFreshState()` | 2 / v3 | Intended |
| Guest open | `openGuestRepository`; renames only a known-new factory profile | New guest → 2; existing guests keep their counts | Intended |
| Tutorial story | `createStorySession` → new memory repository | 2 / v3; T2 beat | D1 (§3.10) |
| Developer reset (`resetDemoData`) | `createDemoState()` | 2 / v3, consistent fields | D5 |
| `recalculateTreeStateFromHistory` | `createInitialTreeState()` + engine, then `syncLeafCount` | Persisted value is `earnedLeafCount`, never the engine floor | No change (§3.7) |
| `App.tsx` initial React state | `{...createInitialTreeState(), ...repository.getTreeState()}` | Repository values override | No change |

### 3.3 Why changing `INITIAL_EARNED_LEAF_COUNT` alone is unsafe (verified in cycle 1, "naive")

1. `withProfileDefaults` writes `INITIAL_EARNED_LEAF_COUNT` as the normalization result for `isUntouchedPreviousFresh12` and `isUntouchedLegacyDemo29`. In the constant-only variant, an untouched v1-12 tree and the legacy demo-29 tree both became **2**, persisted with marker 2. An imported untouched v1-12 backup also became 2.
2. The marker would stay `2`, so a 2-leaf tree could not be told apart from a v2 16-leaf tree.
3. The tutorial and the cloud "meaningful" check would change with no recorded decision.

The final design removes cause 1 completely, because no load or import path writes any baseline constant at all (§3.4). D4 resolves cause 2 and D1/D3 resolve cause 3.

### 3.4 Telling a genuinely new tree apart from every saved tree (D2 freeze)

**Rule:** a tree is genuinely new only when a factory creates it. That happens only when:
- the scope's snapshot read returns *absent*;
- storage cannot be read;
- the stored value is invalid and has been backed up;
- the user explicitly chooses cloud **Create a new Music Tree**; or
- a developer explicitly runs the demo reset.

In every other case, the tree's own persisted values are kept as stored.

| Saved state | Today | Final design | Verified (§4.1) |
| --- | --- | --- | --- |
| v2 untouched 16 (account cache, guest, backup) | 16 | **16**, bytes unchanged | D |
| Saved v2 demo (16 + demo content) | 16 | **16**, bytes unchanged | C2 |
| v1 untouched 12 (`isUntouchedPreviousFresh12` today) | once → 16, v2 | **12, marker 1**, bytes unchanged | B |
| Legacy demo 29, no marker (`isUntouchedLegacyDemo29` today) | once → 16, v2 | **29, no marker**, bytes unchanged | C |
| v1 12 with any practice, history or ledger | 12 | **12** | E |
| Progressed or arbitrary (base 37 + 4 awards) | 41 | **41** | E |
| Missing baseline fields, `treeState.leafCount` 23 | 23 | **23** (existing fill-in, see below) | F |
| Punished tree (ledger present) | as stored | **as stored** | existing ledger tests |
| New tree or new demo created after the change | — | **2, marker v3** | A, P |

**Why the freeze cannot produce 2 or 16:**
- After the change, `withProfileDefaults` contains no statement that writes `migrationBaseEarnedLeafCount`, `rewardReminderBaselineLeafCount`, `treeState.leafCount` or `initialLeafBaselineVersion` from a constant. The only remaining baseline line is the existing fallback for an **absent** field.
- `parseBackup` (import and validation), `load`/`reload` and `loadSnapshot` + reload all go through that same function. A literal v1-12 fixture stayed 12 and a demo-29 fixture stayed 29 on load, second load, import, and hydration followed by reload. Their persisted bytes were identical to the stored bytes (§4.1 B, C).
- Marker 2 was never examined, so already-migrated 16-leaf trees are untouched, and there is nothing to reverse.

**The existing fallback for absent fields (kept unchanged):** if a pre-baseline snapshot has no `migrationBaseEarnedLeafCount`, the existing code takes the saved `treeState.leafCount` as the base, or 0 if that is missing too. The reminder baseline follows the base. This only fills absent fields. The visible count stays the same (23 → 23 in F), and the persisted bytes are stable after the first write. It does not convert 12/29 values, read the new default, or estimate an "original" count. There is no saved baseline to preserve in that case. Changing this fallback is outside D2 and would be a separate decision. This plan neither proposes nor needs it.

**Permitted normalization:** none of the baseline values. Only the existing shape fill-ins remain: avatar, homework type and missing arrays or fields, as above. They are unchanged.

### 3.5 Proposed smallest implementation (candidate files)

The scratch prototype `evidence/cycle-2/prototype-final.diff.txt` implements points 1–3 below. It applies cleanly to the current working tree (`git apply --check`), and `tsc -p tsconfig.app.json --noEmit` exits 0 on it. It is not an implementation.

1. **`src/domain/initialLeafBaseline.ts`**
   - `INITIAL_EARNED_LEAF_COUNT = 2`, with a comment that only the factories may read it.
   - `INITIAL_LEAF_BASELINE_VERSION = 3` (D4).
   - `export type InitialLeafBaselineVersion = 1 | 2 | 3`.
   - No legacy constants: under the freeze no code writes 16 or v2 any more.
2. **`src/data/localRepository.ts`**
   - Change the type of `PersistedState.initialLeafBaselineVersion?` to `InitialLeafBaselineVersion`. Stored data already holds 1 and 2.
   - **Delete** the two normalization statements in `withProfileDefaults` (D2).
   - **Delete** the predicates `isUntouchedPreviousFresh12` and `isUntouchedLegacyDemo29`, plus the helpers that only they use: `LEGACY_DEMO_PRACTICE_IDS`, `LEGACY_DEMO_HOMEWORK_IDS`, `idsEqual` and `emptyArray`. They become unused, and `noUnusedLocals` is on.
   - Optional tidy-up: the guard `if (!isObject(value) || !isObject(value.childProfile)) return value` becomes a duplicate. The prototype leaves it in place.
   - **`createDemoState` needs no code change.** It already uses `INITIAL_EARNED_LEAF_COUNT` for `treeState.leafCount` and `createCreatureCollection(…)`, `tree.leafCount` for both baselines, and `INITIAL_LEAF_BASELINE_VERSION` for the marker. With the new constants, a new demo or reset is 2 / 2 / 2 / v3 with creature baseline 0, and its demo content is unchanged (verified, §4.1 P).
   - No other line changes. In particular, `isState`, `parseBackup`, `loadSnapshot`, `restoreBackupJson`, `persist`, `syncLeafCount` and all punishment code stay as they are.
3. **`src/tutorial/growthTimeline.ts`** (D1 = T2): scene 3's first beat changes from `{ day: 19, phase: 'after' }` to `{ day: 39, phase: 'after' }`. Scene count, beat count, durations, inputs and engines stay the same.
4. **`src/domain/treeGrowthEngine.ts`:** no code change. `createInitialTreeState()` follows the constant. The engine floor `Math.max(leafCount, 12)` stays unchanged (D6, §3.7).
5. **Docs:**
   - `docs/leaf-punishment-persistence.md`: replace "New profiles retain the 16-leaf baseline" with "new trees start with 2; existing baselines are preserved as stored". Replace "under the existing legacy migration rules" with the freeze.
   - `docs/tutorial.md`: the Scene 1–3 rows and leaf numbers use the engine values from §3.10 (day 39).
   - `docs/cloud-persistence.md`: note that untouched pre-change caches (16, 12, 29) are meaningful and go to `migration` with a safety copy (D3).
6. **Tests:** see §4.2 and §4.4. A new shared module of **literal** legacy fixtures, `src/test/fixtures/legacyBaselines.ts`, holds the v2-16 fresh, v1-12 untouched, legacy demo-29 and saved v2-16 demo states as literal objects. It is the frozen counterpart of `evidence/cycle-2/literal-fixtures.json`. Historical preservation tests must use it instead of deriving states from `createFreshState()`/`createDemoState()`, because those factories change.

**Not proposed:** an onboarding or settings subsystem, schema fields, a migration, recovery services, renaming `earnedLeafCount`, a change to `isMeaningfulLocalState` or `preserveLocalCopy`, or any change to creature, reminder, stage or punishment formulas.

**Implementation order:**
1. Add the literal legacy fixture module and preservation tests for v2-16, the saved v2 demo, progressed trees and missing metadata, while the default is still 16. Everything stays green.
2. **Freeze (D2):** delete the two normalization statements and their predicates. Change the two normalization tests to assert frozen 12/29 (§4.4, category A). The rest of the suite stays green, because the default is still 16. This was verified with the scratch "freeze-only" variant: 1120 passed, and only those 2 failed. This isolates the freeze from the default change.
3. **Default (D4/D5):** switch to 2 and marker 3. Update the new-tree and new-demo tests to 2/v3. Move the data fixtures that need a 16-leaf tree onto the explicit literal fixture, keeping their expected balances.
4. **Tutorial (D1):** apply the T2 beat and engine-derived expectations.
5. Update the docs.
6. Run the focused checks, then the full acceptance commands (§4.3).

### 3.6 Marker version 3 (D4) and older or rolled-back builds

- Marker 3 lets a 2-leaf tree be told apart from a v2 16-leaf tree without inferring anything from counts.
- `isState` and `validateCloudState` ignore the marker, and `isMeaningfulLocalState` deletes it before comparing.
- **Older or rolled-back builds (correction 2 from review 1, verified §4.1 A2):** the pre-change build was run on the final build's new-tree snapshot (2 leaves, marker 3).
  - The snapshot **loads unchanged**: earned 2, persisted bytes identical, import and hydration also 2.
  - However, the older build compares it with *its own* fresh state (16), so it treats the 2-leaf cache as **meaningful**. With no cloud tree, bootstrap returns **`migration`** instead of `empty`, and `preserveLocalCopy` **archives a safety copy**.
  - So an older tab, or a rollback, **does change the bootstrap UX** for such a cache: the parent is offered "Use this device's existing Music Tree" instead of the new-tree choice. This is conservative, because no data is lost or converted. This plan does not promise an unchanged bootstrap UX across versions.
  - The implementation task must test this (§4.2).

### 3.7 Effects on a genuinely new tree (D6: formulas unchanged, verified §4.1)

- **First eligible practice:** one award event, giving 3 leaves (`eventLeafCount` 1, persisted `leafCount` 3, recalculation 3). The initial 2 stay in the base.
- **Ineligible practice and recalculation (correction 3 from review 1):** after a 1-minute practice, the persisted `leafCount` stays **2**. After `recalculateTreeStateFromHistory`, it is still **2**. The engine's `Math.max(…, 12)` floor shows up only when `calculatePracticeGrowth` is called directly on `createInitialTreeState()`, which returns a transient 12 (G2). The repository always overwrites it via `syncLeafCount` before persisting.
- **Reward reminders:** the baseline is 2, so the first reminder is milestone **5** after 3 award days. No reminder is created at or below the baseline, so nothing is retrospective.
- **Creatures:** the baseline is 0. The first friend arrives at **30 total permanent leaves**, which is 28 award days from new.
- **Opt-in punishment:** `openingEarnedLeafCount` is 2. Missed days give an applied loss of min(5, available) = 2, leaving **0** visible leaves. This is the existing cap.
- **Backdated or corrected records:** the reconciliation and ledger code do not read the default.

### 3.8 Cloud consequence (D3)

With no cloud tree yet, every **untouched pre-change local cache** counts as meaningful: v2-16, v1-12 (now frozen) and legacy demo-29. Bootstrap returns `migration` and `preserveLocalCopy` archives a safety copy (verified, §4.1 B, C, D). The account is then offered **Use this device's existing Music Tree**, and **Create a new** cannot silently overwrite it. A new 2-leaf cache is not meaningful and returns `empty`, as a fresh cache does today. Existing cloud trees load as stored.

### 3.9 Isolation

The change only alters what the factories produce and removes the two normalizations. It does not touch scoped storage prefixes, the guest opener and its known-new rename rule, owner markers, the tutorial's memory-only storage, or the guest-to-account flow (which never transfers data).

Verified:
- a new guest gets 2 leaves and the name "Little Musician";
- an existing v2-16 guest keeps 16 and "Lucy";
- an existing untouched v1-12 guest now keeps **12** (today it is upgraded to 16).

### 3.10 Tutorial (D1 = T2, verified with the real engines)

| Scene · beat (day) | Today | Final (T2) |
| --- | --- | --- |
| 1 · 1 (day 1, before) | Stage 1, 16 leaves | Stage 1, **2** leaves |
| 2 · 1–3 (days 1 / 8 / 18) | 17 / 22 / 29 | 3 / 8 / 15 |
| 3 · 1 ("A music friend has arrived!") | **day 19**, 30 leaves, friend 1, arrival shown | **day 39**, 30 leaves, friend 1, arrival shown |
| 3 · 2–3 (days 41 / 78) | Stage 2, 46, 4 friends / Stage 3, 72, 6 | Stage 2, 32, 1 friend / Stage 3, 58, 6 |
| 4 (days 123–125) | Stage 4, 104–106 | Stage 4, 90–92 |
| 5 (days 135 → 136) | 111 → 106 (−5) | 97 → 92 (−5) |
| 6 (days 141 / 143) | 110 / 111 | 96 / 97 |
| 7 (days 160 / 179) | 124 / Stage 5, 137 | 110 / Stage 5, 123 |

- The first friend arrives on day 39, with 30 visible leaves.
- Stage days, the reward, the missed-days loss and the holiday are unchanged.
- The story keeps **7 scenes and 16 beats**. Scene durations are unchanged, totalling 13.95 s, and autoplay reaches the final beat at 13.1 s, inside the 15 s limit (`AUTOPLAY_LIMIT_MS`).
- The tutorial test expectations and `docs/tutorial.md` must use these engine frame values, not hand-picked numbers.

### 3.11 Backup and rollback

- **Before implementation:** keep the accepted uncommitted Welcome/demo working tree. Capture a byte backup of the affected source, test and doc files using the existing task practice (`baseline/source-before-implementation.zip` with SHA-256 manifest). Do not commit, reset or clean.
- **Preferred code rollback:** revert only the default (`INITIAL_EARNED_LEAF_COUNT` back to 16, marker back to 2) and the T2 beat, and **keep the D2 freeze**. A full revert to the pre-change code would bring back the 12/29 → 16 normalization. Any still-untouched 12/29 snapshot would then be converted on its next load, which contradicts D2.
- **Rollback effect on 2-leaf trees:** trees created during the 2-leaf period keep 2 with marker 3. A rollback must **not** rewrite them. In a rolled-back build, they are meaningful for cloud bootstrap and get a safety copy (§3.6).
- **Data:** no user data is migrated by this change, so there is nothing to undo for existing trees. Any later wish to change 2-leaf or frozen trees is a separate, PO-authorized task.

## 4. Verification & Risk

### 4.1 Checks performed in this planning task (verified, synthetic only)

**Setup (cycle 2):**
- Fresh scratch copies of the working tree's `src/` and configs were made at `…/scratchpad/c2/{current,final}`, outside the project.
- `node_modules`, `artifacts` and `public` are linked by junction.
- `final` = `current` plus `evidence/cycle-2/prototype-final.diff.txt`.
- No project source, test, configuration, live storage, account or cloud was touched, and nothing was installed.

**Synthetic check runs** (source: `evidence/cycle-2/twoLeavesFinal.check.test.ts.txt`):
1. In `current`, `GEN=legacy vitest run src/__scratch__` generated the literal fixtures. 1/1 passed.
2. `vitest run src/__scratch__` ran in `final`. 1/1 passed.
3. It then ran in `current`, with the `final` new-tree snapshot as `V3_FILE`. 1/1 passed.

Values: `evidence/cycle-2/synthetic-observations.json`. Legacy fixtures are the literal objects in `evidence/cycle-2/literal-fixtures.json`, and are the same for both variants.

| Scenario | current (16/v2) | final |
| --- | --- | --- |
| A new tree: earned / base / reminder / marker / creature baseline / bootstrap | 16/16/16/v2/0/`empty` | **2/2/2/v3/0/`empty`** |
| A2 final's v3 2-leaf cache read by the **pre-change** build | n/a | loads 2, bytes identical; meaningful, **`migration`, safety copy** |
| B untouched v1-12: load / reload / import / hydrate + reload | → 16 v2 (bytes rewritten) | **12 / 12 / 12 / 12, marker 1, bytes identical** |
| C untouched legacy demo 29: same paths | → 16 v2 (bytes rewritten) | **29 on every path, no marker, bytes identical** |
| C2 saved v2 demo (16) | 16 | **16**, bytes identical |
| D untouched v2 16 | 16, bootstrap `empty`, no copy | **16**, bytes identical, `migration`, safety copy (D3) |
| E v1-12 + practice / base 37 + 4 awards | 12 / 41 | 12 / 41 |
| F missing metadata, `leafCount` 23 | 23 (fields filled once, then stable) | 23 (same) |
| Second load leaves bytes identical | yes, every fixture | yes, every fixture |
| G first eligible practice: earned / persisted / recalculated | 17/17/17 | 3/3/3 |
| G2 new tree, 1-minute practice: persisted / after recalculation / engine called directly | 16/16/16 | **2/2**/12 (transient floor) |
| H first reminder | milestone 20 after 4 days | milestone 5 after 3 days |
| I award days to first friend | 14 | 28 |
| J opt-in punishment on a new tree | 16 → 11 | 2 → 0 |
| K new-tree backup round trip | 16, v2 | 2, **v3 kept** |
| L corrupt snapshot | 16, raw kept | 2, raw kept |
| M storage unavailable | 16 | 2 |
| N guest: new / existing v2-16 / existing v1-12 | 16 "Little Musician" / 16 "Lucy" / 16 "Lucy" | 2 "Little Musician" / 16 "Lucy" / **12** "Lucy" |
| P developer demo reset: earned / base / reminder / leafCount / marker / creature baseline | 16/16/16/16/v2/0 | **2/2/2/2/v3/0** (6 demo practices kept, 0 events) |
| O tutorial: scenes / beats / scene 3 beat 1 / first friend | 7/16/day 19 arrival/day 19 | 7/16/**day 39 arrival**/day 39 at 30 |

**Prototype typecheck:** `tsc -p tsconfig.app.json --noEmit` on `final`, with the build-info file in scratch, **exited 0**.

**Existing suite against both variants:** see §4.4.

**Cycle 1 (superseded):** the cycle-1 checks evaluated the pinned design. They are kept under `evidence/` as a historical record and are not evidence for this design (`evidence/README.md`).

### 4.2 Compatibility and test matrix (for the implementation task)

Fixtures for historical states must be **literal**, taken from `src/test/fixtures/legacyBaselines.ts`. They must not be computed from `createFreshState()`, `createDemoState()` or `INITIAL_EARNED_LEAF_COUNT`.

| Area | Must show |
| --- | --- |
| New account repository, new guest, cloud "Create new" | earned 2, base 2, reminder baseline 2, `leafCount` 2, marker 3, creature baseline 0, empty history; the guest is renamed only when known-new; the uploaded snapshot has base 2 and marker 3 |
| New demo / `resetDemoData` | 2 / 2 / 2 / v3, creature baseline 0, demo content present, no leaf events |
| Untouched v1-12 (literal), on load, reload, `restoreBackupJson`, `validateBackupJson`, `loadSnapshot` + reload | **12, marker 1, persisted bytes identical to the stored bytes**; never 16 or 2 |
| Untouched legacy demo 29 (literal), same paths | **29, no marker, bytes identical**; never 16 or 2 |
| Existing v2 16 (fresh-derived and saved demo), all paths | **16**, marker 2, bytes identical |
| v1-12 or 29 with any history, or with a ledger | unchanged |
| Missing metadata (`leafCount` n) | base n (existing fill-in), then byte-stable |
| Arbitrary progressed or punished trees | earned, visible, ledger, reminders and creatures identical to before |
| Backup round trip | 2 → 2 with marker 3; 16 → 16; 12 → 12; 29 → 29 |
| Cloud bootstrap | untouched 16/12/29 caches → `migration` with a safety copy; a new 2-leaf cache → `empty`; conflict and reload behavior unchanged |
| **Older/rolled-back reader** | a v3 2-leaf snapshot loads as 2 with bytes unchanged in a build whose fresh state is 16, but is meaningful there → `migration` + safety copy. Test this through the pure functions, by comparing against a 16-leaf fresh fixture, or record it as manual evidence. Do not promise an unchanged bootstrap UX. |
| **New tree, ineligible practice** | after a < 5-minute practice, persisted `treeState.leafCount` 2, earned 2, 0 events |
| **New tree, `recalculateTreeStateFromHistory`** | persisted `leafCount` stays 2 (or 2 + award days); never the engine floor 12 |
| Offline / unavailable / invalid storage | memory tree 2; invalid raw bytes still backed up; guest still `blocked` on unreadable storage |
| Account A/B, guest and tutorial isolation | existing isolation tests unchanged and passing |
| New-tree engines | first award → 3; first reminder at 5; no reminder ≤ 2; first friend at 30 total; punishment capped at the available leaves; corrected or backdated records restore as today |
| Tutorial (T2) | frames equal the engine values in §3.10; scene 3 beat 1 = day 39 with arrival; 7 scenes / 16 beats; durations unchanged; ≤ 15 s |

**Must stay byte-identical:** the persisted snapshot of **every** existing tree when loaded, reloaded, imported or hydrated, including untouched 12/29/16 trees. Trees missing baseline fields are the one exception: they get the existing one-time fill-in, then stay stable. Also byte-identical: exported backups and cloud snapshots of existing trees, punishment ledgers, events, IDs, timestamps and creature collections.

### 4.3 Proportionate checks for the implementation task

- **During development (focused):** `npx vitest run src/data/initialLeafBaseline.test.ts src/data/cloudState.test.ts src/data/cloudSync.test.ts src/data/cloudMusicTreeRepository.test.ts src/guest/guestRepository.test.ts src/domain/treeGrowthEngine.test.ts src/tutorial/growthTimeline.test.ts src/tutorial/GrowthStory.test.tsx`, plus every file listed in §4.4.
- **At the acceptance gate:**
  - `npm test -- --maxWorkers=2`. The recorded baseline is 81 files / 1114 tests. The current working tree measured 81 / 1122 in scratch (§4.4). Add the new tests to that count.
  - `npm run lint` and `npm run build`.
  - Confirm that `src/featureFlags.ts` is unchanged (safeHold, guest and tutorial production flags).
  - The independent High-risk WORK review is required before acceptance.

### 4.4 Existing tests affected (measured against the cycle-2 scratch variants)

**Measured.** The full existing suite was run against three scratch variants with `vitest run --maxWorkers=2 --exclude "src/__scratch__/**" --reporter=json`. Details and the full failure list are in `evidence/cycle-2/test-impact.json`. A script checked that every failure is assigned to exactly one category.

| Variant | Files | Tests | Passed | Failed |
| --- | --- | --- | --- | --- |
| current (fresh copy of the working tree) | 81 | 1122 | **1122** | 0 |
| freeze-only (D2 freeze + marker type; default still 16) | 81 | 1122 | 1120 | 2 |
| final (prototype-final: D1-T2, D2, D4, D5) | 81 | 1122 | 1057 | 65 (15 files) |

- The recorded baseline of 81 files / 1114 tests predates test additions in the pre-existing working tree that were not made by this task: `WelcomeScreen` 38 → 44, `messages` 17 → 18 and `growthStoryStatic` 4 → 5, compared with the cycle-1 scratch copy. The current copy passes all 1122.
- **Freeze-only** fails exactly the two normalization tests (category A). This confirms implementation step 2 (§3.5): the freeze can land on its own while every other test stays green.
- The cycle-1 counts (63 failures, 14 files) concern the superseded pinned prototype. They are **not** evidence for this design.

**Classification of the 65 failures under `final`.** None shows an existing stored tree changed unintentionally. Each one is either an intended decision effect (A, B, D) or a fixture coupling that must keep its expected values (C, E, F).

| Cat. | Meaning | Tests (count) | Handling in the implementation task |
| --- | --- | --- | --- |
| **A** | D2 freeze: the expectation changes to the frozen value | `initialLeafBaseline`: "migrates an untouched previous fresh 12-leaf baseline once", "migrates the exact untouched legacy demo 29 once" (2) | Rewrite to assert **12 with marker 1** and **29 with no marker**, with persisted bytes identical, on load, reload, import and hydrate + reload. Use the literal fixtures (they are currently derived from the factories). |
| **B** | D4/D5: genuinely-new-tree and new-demo defaults | `initialLeafBaseline`: "uses one 16-leaf source of truth…", "keeps intentional demo content behind the explicit development reset", "fresh reset and refresh remain genuinely fresh", "export and import preserve the 16-leaf baseline", "Developer Preview changes only the visual stage…" (5) | Assert 2 and marker 3. For the demo: 2 / 2 / 2 / v3, creature baseline 0, demo content present. Rename the export/import test to the new-tree round trip (2, v3 kept), and add a literal-16 import case. |
| **C1** | **Engine-floor fixture** (correction 1 from review 1) | `initialLeafBaseline`: "does not alter the unrelated active leaf-growth rule"; `treeGrowthEngine`: "does not create permanent leaves directly from achievements" (2) | These are **not** new-default assertions. With a 2-leaf initial tree, the unchanged floor `Math.max(…, 12)` returns 12. Use an explicit engine fixture `{ ...createInitialTreeState(), leafCount: 16 }` and the literal expectation **16**. The engine rule stays unchanged. |
| **C2** | Presentation fixture that uses `createInitialTreeState()` as a 16-leaf tree | `treeInactivity`: "does not suppress leaves from inactivity alone…" (1) | Explicit `leafCount: 16` and keep the expectation. |
| **D** | D1 = T2: tutorial frames | `growthTimeline` (4), `GrowthStory` (1) | Expectations become the engine frame values of §3.10: beat days `[39, 41, 78]`; scene 1 has 2 leaves; scene 2 has 3 / 8 / 15; the facts line reads "Stage 1 · 2 leaves". Scene and beat counts and durations stay unchanged. |
| **E** | Historical state derived from `createDemoState()` (D5 coupling) | `leafRepository`: "preserves a legacy count without fabricating events or old reminders"; `leafPunishmentLocal`: "preserves populated growth history…" (2) | Use the literal **saved v2-16 demo** fixture and keep the expected values: 16; and 36 / loss 15 / 21. |
| **F** | Data fixture that uses an empty-storage repository or `createFreshState()` as a 16-leaf tree | `automaticLeafRewards` (4), `creatureRepository` (12), `dailyLeafRules` (20), `leafPunishmentApp` (1), `leafPunishmentCloud` (1), `leafPunishmentLifecycle` (5), `leafPunishmentLocal` (3), `leafPunishmentRepository` (1), `practicePunishmentReconciliation` (1) = 48 | Seed the explicit literal **v2-16** fixture (base 16, reminder 16, `leafCount` 16, marker 2) and **keep every expected balance and reward/punishment assertion** (17, loss 5, first creature after 14 award days, and so on). Do not rebase them onto 2. `creatureRepository` "starts fresh on the fixed schedule" keeps its schedule on the literal 16 fixture, and gains a separate 2-leaf case: first friend at 30 total after 28 award days. Where a test compares a 16-leaf tree with a fresh tree (`practicePunishmentReconciliation`), both sides use the same fixture. |

Counts: A 2 + B 5 + C1 2 + C2 1 + D 5 + E 2 + F 48 = **65**.

Every other file that refers to the baseline passed in all three variants. This includes `cloudState`, `cloudSync`, `cloudMusicTreeRepository`, `CloudGate`, the guest and isolation tests and `actualLeafDisplay`. They need no change, but the implementation task must add the new cases from §4.2: the frozen 12/29 paths, the D3 bootstrap, the older-reader check, and the ineligible-practice and recalculation cases.

### 4.5 Risks

- **R1:** someone later reuses `INITIAL_EARNED_LEAF_COUNT` in a load or normalization path. *Mitigation:* a code comment on the constant, and literal-fixture byte-identity tests on every load path that would fail.
- **R2:** untouched pre-change account caches (16, 12, 29) now reach the migration screen (D3). Its warning text mentions "another or an unknown account", which may puzzle a parent on their own scope. *Mitigation:* accepted under D3. A wording change would be a separate task.
- **R3:** the new-tree experience is slower: the first friend needs 28 award days, and opt-in punishment can empty a new tree (D6, acknowledged).
- **R4:** tests that call `createFreshState()` and overwrite only part of the baseline silently change meaning. *Mitigation:* use the literal fixtures, and keep their expected balances.
- **R5:** recovery after invalid saved data now produces a 2-leaf replacement tree. The original bytes are still preserved.
- **R6:** the authority is an uncommitted document plus recorded PO decisions. *Mitigation:* the PO decides how and when they are committed.
- **R7:** **mixed versions during deployment.** A tab still running the pre-change build keeps that build's normalization in memory. If it loads a still-untouched 12/29 snapshot, it converts it to 16 before the new build arrives. This cannot be prevented by the new code. Stale tabs were not observed in a browser (§6).
- **R8:** **full code rollback** would bring back the 12/29 → 16 normalization (§3.11). *Mitigation:* the preferred rollback keeps the freeze.
- **R9:** frozen untouched v1-12 trees stay at 12 and legacy demo-29 trees at 29. Users who never opened the app since the 16-leaf upgrade therefore keep the older baseline. This is the intended D2 outcome, recorded here so it is not mistaken for a defect.

## 5. Final PO decisions (settled; recorded, not open)

| # | Decision | Final | Where it is applied |
| --- | --- | --- | --- |
| D1 | Tutorial with a 2-leaf start | **T2:** the story starts at 2; scene 3 beat 1 moves from day 19 to day 39; expectations and docs follow engine frames; 7 scenes, 16 beats and ≤ 15 s preserved | §3.5 point 3, §3.10, §4.2 |
| D2 | Existing 12/29 normalization | **Freeze:** no further automatic conversion of existing 12/29 states to 16 or 2 on any path; preserve every saved baseline, reminder baseline, progress, ledger and marker; never infer an original from a current total; already-migrated 16 stays 16 | §3.4, §3.5 point 2, §3.11, §4.2 |
| D3 | Existing local trees and safety copies | **Preserve:** untouched pre-change caches are existing trees (`migration` + safety copy) | §3.8, §4.2 |
| D4 | Marker for new trees | **Version 3** | §3.5 point 1, §3.6 |
| D5 | Developer demo | **New demo/reset starts with 2** (2/2/2/v3, creature baseline 0); saved demo-derived trees stay frozen | §3.5 point 2, §4.1 P/C/C2, §4.2 |
| D6 | Growth, reward, creature and punishment rules | **Unchanged**; their effects on new trees (§3.7) are acknowledged | §3.7 |

No decision remains open within this plan's scope.

## 6. Missing evidence and unknowns

- **Live data:** how many real users have untouched 12, 29 or 16 caches is **unknown**. No live storage, account or cloud was accessed, by design.
- **Older builds and stale tabs:** the older-build read of a v3 cache was verified in-process, with the pre-change source in scratch (A2). It was not observed in a real browser tab, and neither was R7.
- **Browser visuals:** a 2-leaf Stage 1 tree was not viewed in a browser. Visual tuning belongs to Task 2.
- **Review:** the independent cross-model review of this revision is completed (`review-3.json`, Accept). It did not rerun the full suite, lint, build or typecheck; those counts are agent-reported. The PO accepted the plan on 2026-12-03.

## 7. Next step

1. Done: WORK reviewed this revision (`review-3.json`, Accept), and the PO accepted the plan (2026-12-03).
2. Next, only when the PO authorizes it: a separate implementation task with a new Task ID, its own scope and normal intake/launch, following §3.5 and §4.2–§4.4.
3. That task's own High-risk independent review must pass before its acceptance.

Nothing has been staged, committed or deployed.
