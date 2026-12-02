# M1.3-R1 — Replayable animated growth story: detailed technical plan

- **Task:** `MUSIC-TREE-M1-3-R1-001`, **planning only**, risk **High** (declared by the instruction; guest/account context integration).
- **Deliverable status:** Claude's technical plan and storyboard refinement. Nothing here is implemented, tested or released. WORK reviews this plan independently (High risk: cross-model). The PO accepts it. A later implementation needs its own Task ID and separate authorization.
- **Planner:** Claude (Claude Code), launched through the existing workflow (launch record `a703c213-…`). No other agent was launched.
- **Cycle 2 (review-1 corrections, same approved task):**
  - **P1:** per-instance SVG namespacing replaces the duplicate-ID/DOM-order approach (§7.2, §9, §10, §13, §16).
  - **P2:** Welcome and app entries are bound to the current approved M1.2-R1 contract, where "Discover the magic" opens the existing `MusicTreeStory` and the growth story has its own discreet entry (§2, §7, §10, §11, §13).
  - Technical choices that the approved scope already determines are no longer listed as PO decisions (§17).

Evidence labels used below: **Verified** = read directly in this session's files or command output. **Agent-reported** = a statement in another agent's record, not re-run here. **Unknown** = not available. **Proposed** = this plan's design; not executed.

---

## 1. Authority, baseline and alignment (P01)

### 1.1 Sources read in this session (Verified)

- Project rules: `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`. Shared rules: `C:/Users/viven/Desktop/AI Programmer/AGENTS.md` and the responsibility and alignment sections of its `docs/WORKFLOW_CONTRACT.md`.
- Task records: `.ai/workflow/tasks/MUSIC-TREE-M1-3-R1-001/{instruction,report,review-policy}.json`, the launch record and handover; `docs/ai/ACTIVE_TASK.md`.
- Accepted history:
  - M1.1, M1.2 and M1.3 `completed.json` (`how: completed`, at 2026-11-27T16:15, 2026-11-27T20:17 and 2026-11-28T20:15);
  - M1.3 `review-1.json` (Accept; reviewer family openai).
- Accepted plan: `docs/planning/inputs/music-tree-m1-1/ACCEPTED-M1-PLAN.md`, §8. Its SHA-256 matches `ec89f39d…d100f` (`sha256sum`, this session).
- Grep over `PO-ROADMAP-DECISIONS.md` for tutorial decisions.
- Docs: `docs/tutorial.md`, `docs/guest-mode.md`, `docs/local-data-isolation.md`.
- Code read (see §2): every context-ref source file, plus the engines and components they depend on:
  - `stageProgressionEngine`, `childStageProgress`, `vacation`, `leafPunishment`, `leafGrowth`, `leafReward`, `water`, `treeInactivity`, `treeGrowthEngine`;
  - `creatureCollection`, `creatureCatalog`, `specialFruitEngine`, `parentReward`, `fruitRendering`, `leafRendering`, `homeworkEvaluation`;
  - `MusicLeaf`, `TreeLeaves`, `ParentRewardFruits`, `TreeSceneCompanions`, `TodayPracticeCard`, `StageProgress`, `MusicTreeStory`;
  - `CloudGate`, `WelcomeScreen`, `leafPunishmentLifecycle`, the `url(#…)` rules in `index.css` and `creatures.css` animations.
- The sibling task `MUSIC-TREE-M1-2-R1-001/instruction.json`, re-read in cycle 2 in its current approved form: the full-page winter Welcome, the approved English wording, "Discover the magic" → `MusicTreeStory`, and the SVG coexistence note.
- Cycle 2 sources:
  - this task's `review-1.json`;
  - `src/data/treeRendering.integration.test.tsx` and `src/domain/stageTwoRendering.test.tsx`, which hold SHA-256 snapshots of the full `MusicTree` markup;
  - every `url(#…)` and `href="#…"` use in `src` (search).

### 1.2 Baseline (Verified, read-only)

- Root `C:/Users/viven/Desktop/Music Tree`, branch `dev/music-tree-auth-001`, HEAD `496bf515413033f2fe6a7e8f7b6229e80e00a43c`.
- The working tree has 52 porcelain entries: modified tracked files plus untracked `src/tutorial/`, `src/guest/`, `src/entry/`, `src/storage/`, `src/i18n/`, docs and `.ai/`. It was unchanged between the start and end of this session's reads.
- **The accepted M1.1–M1.3 implementation is uncommitted**, and much of it is untracked. The recovery checkpoint is metadata-only, so it cannot restore these bytes. This matters for rollback (§15, decision D1).
- `docs/planning/M1-2-R1-PLAN.md` still does not exist in cycle 2. The current M1.2-R1 instruction is therefore the binding interface authority (§11).
- **Agent-reported:** 857 tests in 70 files passing (`npm test -- --maxWorkers=2`), plus lint, build and flag checks, from the M1.3 WORK review. This task did not re-run them (planning only).

### 1.3 What the PO correction supersedes and what stays binding

- **Superseded (explicit PO correction in the instruction):**
  - the four-step text/action tutorial UI ("Step n of 4", Next/Reset/Exit, step 4 "Start my real tree");
  - Welcome-only tutorial entry.
- **Still binding:**
  - memory-only isolation (a fresh memory store, clock and repository per run);
  - no persistent completion flag;
  - the default system clock for every existing caller, with no global `Date`/timer patching;
  - `safeHold`, ownership blocks, and recovery/session precedence;
  - DEV-only flags, so production builds stay off;
  - no formula or threshold changes, no new artwork, no dependencies;
  - M1.1 invariants (scopes, legacy keys never written, byte preservation).

### 1.4 Alignment outcome for the later implementation task

**ALIGNED**, with decision D1 in §17 to confirm. The proposal implements the PO-approved seven-scene concept with existing engines, components and assets. It adds no backend, schema, identity, transfer or dependency. **Long-term alignment cannot be fully verified** beyond the approved M1/V1 authority: production policies, shared Curigrove identity and the M6 localization scope are outside verified authority.

---

## 2. Current interfaces that drive the design (Verified)

| Area | Observation |
| --- | --- |
| App shell | `App({ guestPanel? })` (`src/App.tsx:44`) holds role, all form drafts, the settings dialog and the developer preview in React state. Its root is `<div className="app-shell">` with a shared `<header className="topbar">` and the role switcher (`:276-294`), rendered for Parent, Child and Teacher. It starts the real leaf-loss lifecycle (`:95`). |
| Guest host | `GuestEntry` switches `view` between `welcome`, `guest` and `tutorial`. Each non-Welcome view has its own keyed `Suspense`, so leaving a view unmounts it. `GuestApp`→`GuestSession` renders `<App key={generation} guestPanel=…/>`. A cross-tab pause replaces App with the paused screen. |
| Account host | `AuthenticatedApp` → `AuthGate` → `CloudApp key={user.id}` (`src/auth/AuthenticatedApp.tsx`). `CloudApp` resolves in this order before any repository exists: safeHold → storage → UUID scope → owner contradiction. Then it renders `RepositoryProvider`, `CloudGate` and `<App/>` (`src/cloud/CloudApp.tsx:29-34`). `CloudGate` mounts App only when hydrated and unmounts it in conflict/migration phases. |
| Precedence | `AuthGate` renders `PasswordRecoveryScreen` whenever `recovery.kind !== 'none'`, before children or the signed-out surface (`src/auth/AuthGate.tsx:181-186`). Children are wrapped in `<Fragment key={session.user.id}>` (`:207`), so an account switch remounts everything below. |
| Flags | `FEATURES = { safeHold: false, guestMode: DEV, tutorial: DEV }` (`src/featureFlags.ts`). Today the tutorial is reachable only through guest Welcome. |
| Isolation primitives | `createMemoryStorage()` (Map). `createLocalRepository(storage, timeZone, creatureRandom, clock?)`: every repository "now"/"today" follows the clock, and an omitted clock uses system time. `createSimulatedClock(start).advanceDays(n)`. `RepositoryProvider repository=…`. |
| Existing modal pattern | `MusicTreeStory` (`src/components/child/MusicTreeStory.tsx:63`) uses native `<dialog>` with `showModal()` when available or the `open` attribute as fallback. It also has an Escape and Tab trap, a body scroll lock and focus restoration. jsdom 30 has neither `showModal` nor `inert` (Verified by search; tests stub `showModal`). |
| Existing tutorial | `src/tutorial/TutorialApp.tsx` and `tutorialScript.ts` (M1.3, accepted): four steps over `ChildPage`, with no CloudGate, data tools or real lifecycle. |
| Welcome after M1.2-R1 (approved instruction; not yet planned or implemented) | A full-page winter Welcome with a central, non-editable illustrative `MusicTree`, using the exact approved English wording. **"Discover the magic" opens the existing `src/components/child/MusicTreeStory.tsx` dialog**, keeping its content, close, Escape and focus return. The animated tutorial and its always-available entry belong only to M1.3-R1, and two competing Discover actions must be avoided. A preserved hidden guest session can coexist with the Welcome tree. |
| Story dialog in Child view | `ChildPage` already has a "Story" button that opens `MusicTreeStory`. It stays unchanged and is distinct from the growth story. |
| SVG IDs | Fixed definition IDs exist in `MusicTree` and `MusicLeaf`, and 14 fixed `url(#…)` rules exist in `index.css` (§9). The full default markup is pinned by SHA-256 snapshots (`stageTwoRendering.test.tsx`). |

---

## 3. Rule trace: what actually unlocks each stage (P03)

### 3.1 Stage progression (`src/domain/stageProgressionEngine.ts`, applied by `localRepository.ts:338-339`)

`STAGE_TARGETS` is fixed and tested (`stageProgressionEngine.test.ts:37`). Every requirement must hold within the current stage window `[stageEntryDate, today]`, inclusive:

| From → to | Effective days¹ | Valid practice days² | Learning cycles³ | Qualified lessons⁴ | Qualified improvements⁵ | Completed pieces⁶ |
| --- | --- | --- | --- | --- | --- | --- |
| 1 → 2 | 30 | 18 | 4 | 3 | 2 | 8 |
| 2 → 3 | 36 | 22 | 5 | 4 | 3 | 10 |
| 3 → 4 | 44 | 27 | 6 | 5 | 4 | 12 |
| 4 → 5 | 53 | 33 | 8 | 6 | 5 | 15 |

1. Calendar days since entry, minus holiday dates (`effectiveElapsedDays`). Holidays **extend** a stage.
2. One per date with ≥5 minutes and a quality (`selectValidPracticeDays`).
3. One per lesson evaluation (`isCompletedLearningCycle`). The cycle needs homework, a valid practice in the window, and every item evaluated and resolved.
4. Average item score > 40.
5. The best item improvement is `clear` or `big`.
6. Piece-type homework completed in a lesson (`saveLessonEvaluation`, `localRepository.ts:424`).

**Consequences for the story (Verified from code):**

- **Practice alone never unlocks any stage.** Every stage also needs lessons, cycles and finished pieces.
- Entry to Stage 1 is the first practice date. Later entries are the date of the stage-entry snapshot.
- The stage advances only inside a repository call that runs `applyProgression`: practice save, lesson save, pieces, concerts or holiday add. The advance is one stage per call, and the entry date equals that call's "today".
- **Stage 4 → 5 is configured.** `STAGE_TARGETS[4]` exists, and `progressionInput` clamps `currentStage` to 4 while `createStageEntrySnapshot` prevents a duplicate 4→5. Stage 5 is reachable with real engine behavior, so **no Stage 5 coverage gap exists**. (`developmentScenarios.ts` still names a `stage_4_to_5_not_configured` scenario. That is a stale developer label with no test asserting it, and it is not used here.)
- The `milestone` (concert, perfect, breakthrough) field is typed but never populated, so it is not a requirement. Concerts are not needed.

### 3.2 Other rules the scenes show

| Rule | Source (Verified) | Story use |
| --- | --- | --- |
| Water | `calculatePracticeWater`. A 20-minute focused practice gives 3 of 3. | Scene 2 |
| Permanent leaf | One per eligible date (`evaluateLeafRewardEligibility`, default target 20 minutes). A fresh tree starts at `INITIAL_EARNED_LEAF_COUNT = 16`. | Scenes 2–7 |
| Crystal flower | +1 when the practice improvement is `clear`/`breakthrough` (`calculatePracticeGrowth`). | Visual only |
| Music friend | First friend at 30 permanent leaves on a fresh tree, then +5 each, up to 6 (`creatureCollection.ts`). The species is random through the repository's `creatureRandom` parameter. Only the first unacknowledged arrival is visible (`arrangeCreatureVisits`). | Scene 3 |
| Fruits from pieces | `treeState.fruitCount = completedPieces.length`. The render plan has 0 fixed slots at Stages 1–2, 3 at Stage 3, 6 at Stage 4 and all at Stage 5, plus overflow clusters (`fruitRendering.ts`). | Scene 4 |
| Family reward fruit | `grantParentReward(title, fruitType)` by the family, then `claimParentReward(id)` by the child; the title is revealed (`ParentRewardFruits`, `ChildPage`). | Scene 4 |
| Missed-day loss | Three completed consecutive non-holiday dates without a qualifying practice form one block. Its loss is `calculateLeafPunishmentLoss(available).actualLoss = min(5, available)` (`leafPunishment.ts`, `LEAF_PUNISHMENT_INTERVAL = 3`, `LEAF_PUNISHMENT_LOSS = 5`). It is assessed after the third date ends, through the public `reconcileLeafPunishment` (or any practice save) after `activateLeafPunishment`. | Scene 5 |
| Holiday | Holiday dates neither count as missed nor reset the streak, and they are excluded from effective stage days (`vacation.ts`). | Scene 6 |
| Inactivity visual | `deriveInactivityTreeState`: the leaf-nibbler is `watching` at 4–6 days since the last practice and `nibbling` at 7+. `ChildPage` skips it only when **today** is a holiday day. | Scenes 5–6 |

### 3.3 Rewards that must **not** be shown (would be faked)

- **Automatic special fruits:** `evaluateSpecialFruitUnlocks` (`specialFruitEngine.ts:88`) has **no production caller** (Verified by search). It also uses the global clock and `Math.random`. No real path creates an `unopened` surprise fruit.
- **The mystery-fruit draw** in the Parent view saves an `opened` fruit, but its result card is hidden (`showSpecialFruitCard = false`, "while the fruit reward experience is redesigned").
- **The reward reminder** is disabled (`showParentRewardReminder = false`).

**Therefore, "surprises" in Scene 4 are the family reward fruit:** granted by the family and picked by the child through the existing public methods. This follows the approved family-grant condition (§17).

---

## 4. Bounded synthetic timeline (Proposed; to be validated by engine tests)

### 4.1 Session

- `createStorySession()` (new, `src/tutorial/growthTimeline.ts`) builds:
  - a new `createMemoryStorage()`;
  - a new `createSimulatedClock('2026-03-02T12:00:00.000Z')` (pretend day 1 is a Monday, noon UTC, as in M1.3);
  - `createLocalRepository(memory, 'UTC', () => 0, clock)`.
- `() => 0` is passed through the existing `creatureRandom` parameter only to make the friend deterministic (the first catalogue friend). The engine still decides *when* a friend arrives. Captions never say a particular friend is guaranteed.
- `repository.activateLeafPunishment()` runs at creation. Its start date is pretend day 2, through the existing opt-in.
- Nothing is read from browser storage, a guest, an account, the live repository or the child's profile. The fresh state's default name is never displayed.

### 4.2 Pretend schedule (inputs only; every output is read back)

Day *N* means pretend day *N* (day 1 = Monday). The schedule chooses only dates, minutes, quality, homework, scores and holiday dates. The engines decide everything else.

- **Practice:** Monday, Tuesday, Thursday, Friday and Saturday. Each is 20 minutes, `focused`, improvement `clear` and achievement `assigned_section`. Wednesday and Sunday are rest days, never adjacent, so ordinary weeks cannot form a missed block. Exceptions:
  - the deliberate gap on days 133–135;
  - the holiday on days 140–142;
  - extra practices on Wednesdays 136 and 143, when music returns.
- **Lessons:** none before day 19 (Scene 2 is practice-only).
  - On day 19, the family adds two `piece` homework items.
  - Every Saturday from day 20 through day 174, after that day's practice, a lesson evaluates both items: score 80, improvement `clear`, `completed: true`. The family then adds two new piece items.
  - That is 23 lessons and 46 pieces.
- **Family reward (Scene 4):** `grantParentReward(<localized title>, 'apple')` on day 124, then `claimParentReward` on day 125.
- **Holiday (Scene 6):** `addVacationPeriod({ startDate: day 140, endDate: day 142 })` on day 139, after the lesson.

### 4.3 Hand derivation against `STAGE_TARGETS` (Proposed; not executed)

| Stage window | Days at advance | Valid practice days | Lessons (cycles, qualified, improvements) | Pieces | Expected advance |
| --- | --- | --- | --- | --- | --- |
| 1: day 1 → | 40 ≥ 30 | 30 ≥ 18 | 4 (days 20, 27, 34, 41) ≥ 4/3/2 | 8 ≥ 8 | **Stage 2 on day 41** (Saturday lesson save) |
| 2: day 41 → | 37 ≥ 36 | 27 ≥ 22 | 6 (day 41 is inside both windows, inclusive) ≥ 5/4/3 | 12 ≥ 10 | Day 77 is Sunday, with no repository call, so **Stage 3 on day 78** (Monday practice save) |
| 3: day 78 → | 45 ≥ 44 | 33 ≥ 27 | 6 (days 83–118) ≥ 6/5/4 | 12 ≥ 12 | Day 122 is Wednesday, so **Stage 4 on day 123** (Thursday practice save) |
| 4: day 123 → | 56 calendar − 3 holiday = 53 ≥ 53 | 39 ≥ 33 | 8 (days 125–174) ≥ 8/6/5 | 16 ≥ 15 | **Stage 5 on day 179** (Thursday practice save) |

Other expected outputs:

- **Friend:** first at 30 permanent leaves = 16 + 14 leaf days, so on **day 19** (the 14th practice). Scene 2 ends on day 18 with 29 leaves.
- **Missed block:** days 133, 134 and 135. Day 132 is a practice. The block is assessed on day 136 with loss `min(5, visible) = 5`, since about 100 leaves are visible, and the nibbler is `watching` (4 days since practice).
- **Holiday:** days 140–142 give no block, so loss 0 at the day-143 reconciliation. Day 139 is a practice.
- **Time compression:** about 179 pretend days (≈ 6 months) in about one minute.

These figures are hand-derived from the engine code. **Implementation checkpoint C-R1-b must assert them through the real repository before any UI work.** If a stage date differs:

- Only the input schedule may change (dates, weekdays, piece counts, lesson cadence), within the storyboard's intent.
- **Thresholds, formulas and engines never change.**
- If Stage 5 cannot be reached with public repository methods, stop and report the exact requirement. No gap is currently expected.

### 4.4 Frames

`buildScene(session, n)` runs only that scene's schedule through public methods:

- `savePracticeRecord`, `addHomeworkItem`, `saveLessonEvaluation`, `grantParentReward`, `claimParentReward`, `addVacationPeriod`, `reconcileLeafPunishment`;
- `clock.advanceDays`.

At each beat it captures an immutable `SceneFrame` read from getters:

- `getTreeState`, `getLeafState(today)`, `getDailyWater(today)`;
- `getCreatureCollection`, `getParentRewards`, `getCompletedPieces().length`;
- `getCurrentStageProgression()` (requirements and actuals);
- `getLeafPunishmentBalance` and the new ledger events' `missedDates`;
- `getVacationPeriods`.

The visual tree state uses **the same derivation as `ChildPage`**: visible leaves, then `deriveInactivityTreeState` unless today is a holiday day. Frames are plain JSON, so Back can show earlier scenes without recomputation. The renderer never touches the repository.

**Cost:** about 130 practice saves plus 46 homework adds plus 23 lessons, roughly 200 persists of a JSON state of under 200 KB into a Map. To keep opening instant:

- Scene 1 is built at open.
- Each later scene is built when first needed, prefetched during the previous scene with a cancellable `setTimeout(…, 0)`.
- C-R1-b records the build time. The soft target is under 100 ms per scene in a browser. Tests use a generous bound to avoid flakiness.

---

## 5. Storyboard refinement (P02)

One spacious central scene uses the real tree (`MusicTree`), real creature art (`CreatureIllustration` with the existing `creature-visitor creature-slot-*` and `creature-arrival` classes), real reward fruits (via `MusicTree parentRewards`), the existing `TreeStageTransition` graphic and the existing winter background, snow and note glyphs. Under the scene sit a one-line caption, a small engine-fed requirement strip and the controls.

The scene keeps these labels visible throughout:

- **Pretend label:** "Pretend story · day {day} · nothing is saved" (`role="note"`);
- **Scene counter:** "Scene n of 7".

Timings are for autoplay. Manual mode advances **beat by beat**, and every caption stays visible until the next beat.

| # | Time | Pretend days | Beats and captions (EN source; DE/ZH keys) | Engine evidence shown |
| --- | --- | --- | --- | --- |
| 1 | 0–5 s | 1 (before practice) | "Every Music Tree starts small." Subtext: "About six months of pretend practice in one minute." | Stage 1, 16 leaves, 0 friends |
| 2 | 5–14 s | 1, 8, 18 | a) "Practice waters the tree. A good practice grows a leaf that stays." b) Leaves keep growing day by day. c) "Practice alone isn't enough for the next stage." | Water 3/3 on day 1; visible leaves 17 → 29; strip: Days 17/30 · Practice days 13/18 · Lessons 0/4 · Pieces 0/8; still Stage 1 |
| 3 | 14–26 s | 19, 41, 78 | a) "A music friend has arrived!" b) "Lessons and finished pieces help it grow. Stage 2!" c) "Stage 3!" | Friend from the collection (`newlyUnlocked`); stage snapshots 1→2 and 2→3; strip at each beat |
| 4 | 26–35 s | 123, 124, 125 | a) "Stage 4! Every finished piece becomes a fruit." b) "Your family can add a reward fruit." c) "A surprise: {rewardTitle}!" | Stage 4; `fruitCount` 30 (6 slots + clusters); reward `available` → `claimed` |
| 5 | 35–42 s | 135, 136 | a) "Three days without practice, and it is not a holiday…" b) "The tree lost {loss} leaves." Rule line: "{days} missed days → up to {max} leaves." | `missedDates` from the ledger; `loss` = applied-loss delta (5); nibbler `watching` (engine-derived) |
| 6 | 42–50 s | 141, 143 | a) "On holiday the tree rests." (resting state: today is a holiday) b) "No leaves were lost. Practice starts again." | Holiday dates; applied-loss delta 0 at day 143 |
| 7 | 50–60 s | 160, 179 | a) "More practice, lessons and pieces…" b) "Stage 5: the Grand Memory Tree!" Ends with **Replay** and **Back to my tree** (Welcome: **Back to start**). | Strip at day 160; snapshot 4→5; final requirements met |

- **Captions** use only constants and getter values (`{loss}`, `{days}` = `LEAF_PUNISHMENT_INTERVAL`, `{max}` = `LEAF_PUNISHMENT_LOSS`, `{day}`). Stage names come from `TREE_STAGE_BLUEPRINTS` (English data, marked `lang="en"`). The story shows no child name.
- **Requirement strip:** four chips — Days, Practice days, Lessons (learning cycles) and Pieces — from `getCurrentStageProgression().requirements`. The schedule meets "qualified lessons" and "qualified improvements" together with cycles. An accessible list of all six requirements is in the scene description, so nothing is simplified away for assistive technology.
- **Motion** is restrained and CSS-only, bounded to the current beat:
  - new leaves fade and scale in (≤ 400 ms);
  - existing ♪/♫ glyphs float once (≤ 1.5 s);
  - the friend uses the existing `creature-arrival`;
  - a stage change fades the tree between frames (about 600 ms) with an overlaid `TreeStageTransition` (about 800 ms). During the fade, at most two `MusicTree` instances exist, each with its own ID prefix (§9);
  - the reward fruit's existing breathe runs 2 iterations at most;
  - lost leaves are shown by the count chip and the engine's nibbler state.
- **Inside the story root,** inherited infinite animations (`creature-idle`, `parent-reward-fruit.available`) are capped with `animation-iteration-count: 2` and paused when not playing. Nothing flashes more than 3 times per second, transitions are at least 300 ms, and no audio exists.
- **No new artwork or branding:** only existing SVG, illustration components and palette colors from `index.css`/`tutorial.css`.

---

## 6. Renderer, controls, accessibility and motion (P04)

### 6.1 Controls and keyboard

- **The story opens paused on Scene 1** (deliberate start). Controls are native `type="button"` buttons in a labelled `nav`:
  - **Back**, **Play/Pause** (one button whose label switches), **Next** and **Close**;
  - the final beat replaces Play/Next with **Replay** and **Back to my tree** (= Close).
- **Reduced motion** (`prefers-reduced-motion: reduce`, and live `matchMedia` changes):
  - there is no Play and no autoplay: still frames with Back/Next only;
  - no transitions or animations run inside the story root (the existing global reduced-motion rule plus a story-scoped `animation: none`);
  - a change to reduced motion mid-story pauses and switches to manual.
- **Keyboard:** native Tab order is Back → Play/Pause → Next → Close. Escape closes, through the dialog `cancel` event or the keydown fallback, as in the `MusicTreeStory` pattern. There are no custom shortcuts. Focus is trapped within the dialog using the existing pattern.
- **Focus:** on open, Play (or Next under reduced motion) receives focus. After Replay, focus goes to Play. On the final beat, focus moves to Replay.

### 6.2 Announcements and visuals

- **Announcements:** one `role="status"` `aria-atomic` region announces "Scene n of 7. {caption}" on each beat change, never on timers alone. The tree container is `aria-hidden`, because `MusicTree`'s built-in English `aria-label` must not be the description. The localized caption and the requirement list describe the scene.
- **Visible focus:** a 3px outline as in the existing tutorial and Welcome. All targets are at least 44×44 px.
- **Layout:**
  - **1280 px:** a centered column at most 960 px wide; the tree at most about 60vh high.
  - **390 px:** the tree at full width, a 2×2 control grid, `min-width: 0` and `overflow-wrap: anywhere`.
  - Neither width has horizontal overflow.

### 6.3 Timers and lifecycle

- **Timers:** at most one `setTimeout` for the next beat while playing, and one cancellable prefetch timeout. There is no `setInterval`, and `requestAnimationFrame` is not needed.
- **Clearing:** both are cleared on pause, Back/Next, Replay, close and unmount.
- **Visibility:** `visibilitychange` to hidden pauses playback. It never auto-resumes.
- **Listeners:** visibility, `matchMedia` and the keydown fallback are removed on unmount.
- **Replay:** discards the session and all frames, creates a new `createStorySession()` and starts at Scene 1, paused. It never reuses a repository.

### 6.4 Localization

- About 30 new `growthStory*` keys in the typed DE/EN/ZH dictionary (`src/i18n/messages.ts`), filled with `formatMessage`. Lists use `Intl.ListFormat`. The story sets `lang`.
- The EN text is the source. DE/ZH are drafts. Native-speaker review and full Chinese completeness stay deferred to M6.

---

## 7. Entry points and return to the previous page (P05)

### 7.1 Entries (smallest interfaces)

| Context | Entry | Gate |
| --- | --- | --- |
| Guest Parent, Child and Teacher views | Small **"How your tree grows"** button in App's shared topbar, after the role switcher | `GuestSession` passes `growthStoryLocale={tutorialEnabled ? locale : undefined}` |
| Registered Parent, Child and Teacher views | Same button | `CloudApp` passes `growthStoryLocale={FEATURES.tutorial && !FEATURES.safeHold ? locale : undefined}`. **Not tied to `guestMode`.** |
| Welcome (signed-out, on the accepted M1.2-R1 baseline) | One **separate, discreet** "How your tree grows" control in Welcome's compact navigation/support area, through the optional `onGrowthStory` prop (§11). **"Discover the magic" keeps opening `MusicTreeStory`** and is not repurposed. | `FEATURES.tutorial && !FEATURES.safeHold`, unchanged. It stays available when storage is unavailable (D8). |
| Child view, existing "Story" button | Unchanged: it opens `MusicTreeStory`. The topbar growth-story entry is a different control. | — |

- **No entry exists** on BlockedScreen (hold/storage/ownership), recovery, login, CloudGate loading/migration/conflict, the guest paused screen or the storage-unavailable guest start. App is not mounted on any of these, so their precedence is structural.
- **Default compatibility:** `growthStoryLocale` omitted means App renders exactly as today. Existing direct `<App/>` tests and production markup are unchanged.

### 7.2 Overlay and preservation (no remount)

- **App changes** (only these): an optional `growthStoryLocale?: Locale` prop, a `storyOpen` state, an entry button ref and `{storyOpen && <Suspense fallback={null}><GrowthStoryOverlay …/></Suspense>}`. The overlay is lazy-loaded. App's root element, keys, providers, repository and state are untouched. The live session, form drafts, role, scroll position, settings state and background sync **stay mounted**.
- **`GrowthStoryOverlay`** (new):
  - **Portal:** renders through `createPortal` into its own container appended to `document.body`, outside the app root, so sibling `inert` can cover the app. The container is removed on unmount. **SVG correctness does not depend on DOM order**, because every story tree is namespaced (§9).
  - **Modality:** native `<dialog>`, using `showModal()` when available or the `open` attribute plus the Tab trap as fallback (the `MusicTreeStory` pattern).
  - **Inert:** on open, it sets `inert` on every other `body` child it did not find already inert, and removes only those on close or unmount. This covers App plus the AuthGate/CloudGate chrome (logout, cloud status) and the Welcome screen, without changing their markup. Browser `showModal` provides the same modality natively. The explicit attribute makes it testable in jsdom and robust without top-layer support.
  - **Scroll:** locks body scroll and restores the previous value, as in `MusicTreeStory`.
- **Welcome:** on the accepted M1.2-R1 structure, `GuestEntry` adds only a `growthStoryOpen` flag and renders the overlay over the still-mounted Welcome, including any preserved hidden guest session. It retires the M1.3 `'tutorial'` view. The probe does not re-run, and M1.2-R1's Welcome, Home and preservation logic is untouched (§11). `MusicTreeStory` opened by "Discover the magic" keeps its own state and focus handling. The two dialogs cannot be open together, because each opener becomes inert under the other's modal.
- **Return focus:**
  - The host stores the opener (the entry button ref).
  - Only an **explicit** close (Close, Escape, Back to my tree) sets `storyOpen = false`.
  - A host effect, which runs after `inert` is removed, focuses the opener if it is still connected.
  - Overlay unmount cleanup **never** moves focus, so a recovery, account switch or conflict unmount cannot focus a stale element (unlike `MusicTreeStory`'s cleanup).
- **Stable props:** `onClose` uses `useCallback` and the locale is a value, so App re-renders from background sync or the live leaf lifecycle do not re-run overlay effects.

### 7.3 Lifecycle events while open (Proposed behavior)

| Event | Result |
| --- | --- |
| Escape, Close or Back to my tree | Story unmounts: timers and listeners cleared, portal removed, `inert` removed, focus returned to the entry button. App state is unchanged. |
| Replay | New session; old frames dropped; Scene 1, paused. |
| Recovery event | `AuthGate` replaces children with `PasswordRecoveryScreen`. App and the overlay unmount with full cleanup and no focus restore. |
| Logout or account switch (A → B) | AuthGate's `Fragment key={user.id}` and `CloudApp key` unmount A's App and overlay. B mounts fresh, with no story. Nothing from A (including a focus target) is retained. |
| CloudGate conflict or ownership contradiction | App is unmounted by the existing gate, so the overlay goes with it. |
| Guest cross-tab pause or confirmed reload | `GuestSession` replaces App, so the overlay goes with it, exactly as App itself does today. |
| Late callbacks (lazy import resolving, prefetch timeout) | Cancelled or ignored after unmount. The prefetch only touches the story session. |

---

## 8. Isolation and persistence guarantees (P06)

- **Per run:** a new memory Map, a new simulated clock and a new repository. Replay never reuses any of them. There is no completion or progress flag, and no locale write.
- **No real data:** the story receives only `locale` and `onClose`. It never calls `useRepository()`, reads browser storage, reads the live tree or reads the profile.
- **Banned in `src/tutorial/**`,** extending the existing static test: `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `getBrowserStorage`, `createScopedStorage`, Supabase/cloud/CloudGate imports, `fetch`, `Date` patching and `vi`-style timer patching.
- **Global time:** the story never patches global `Date` or timers. The live App keeps the system clock (the practice-date default and the lifecycle).
- **Background activity:** normal account sync and the real leaf lifecycle continue independently. Tests separate them from story activity with a **differential control**: the same timer advance with and without the story must produce identical storage and cloud operations.

---

## 9. SVG definition isolation: per-instance namespacing (P07)

### 9.1 Findings (Verified)

- **`MusicTree` defines four fixed IDs:** `trunkCrystal`, `treeAura`, `leafGlow` and `memoryGlow` (`MusicTree.tsx:33-55`).
  - `treeAura` is referenced inline (`:56`).
  - The other three are referenced **only from `src/index.css`**, in 14 rules:
    - `trunkCrystal` at lines 500 and 631;
    - `memoryGlow` at lines 533, 544, 551, 572, 579, 602, 627, 2352 and 2354;
    - `leafGlow` at lines 659, 687 and 1428.
  - Every one of those selectors targets elements rendered inside `MusicTree`'s own `<svg>`: `TreeStructure`, `TreeLeaves`, `MusicLeaf` and `ParentRewardFruits` (Verified by searching each class).
- **`MusicLeaf` defines `leaf-gradient-${id}`.** It is referenced inline (`MusicLeaf.tsx:46`), and the leaf-cluster singleton reuses it.
- **No other definitions or references exist:** there are no other `url(#…)` or `href="#…"` references in `src`, and `CreatureIllustration`, `AvatarIllustration` and `TreeStageTransition` define no IDs.
- **Up to five trees can coexist after both corrections:**
  - the live App tree (Parent or Child view);
  - a preserved hidden guest App tree (M1.2-R1 Home);
  - the M1.2-R1 Welcome scene tree;
  - one or two story trees (two during a stage fade).

  With fixed IDs, a reference can resolve into another instance that is hidden, changing between frames or being removed. Identical content today does not give each instance ownership of its references. **Each additional instance therefore needs its own namespace.**

### 9.2 Mechanism: smallest change, unchanged defaults

1. **`MusicTree` gets an optional `idPrefix?: string` prop, default `''`.** When the prop is non-empty:
   - the definition IDs become `${idPrefix}trunkCrystal`, `${idPrefix}treeAura`, `${idPrefix}leafGlow` and `${idPrefix}memoryGlow`, and the inline aura fill becomes `url(#${idPrefix}treeAura)`;
   - the root `<svg>` gets an inline `style` with three custom properties: `--mt-trunk-fill: url(#${idPrefix}trunkCrystal)`, `--mt-memory-glow: url(#${idPrefix}memoryGlow)` and `--mt-leaf-glow: url(#${idPrefix}leafGlow)`;
   - `idPrefix` is passed through `TreeLeaves` to every `MusicLeaf`, including the cluster singleton, so the gradient ID and its inline reference become `${idPrefix}leaf-gradient-${id}`.

   When the prop is empty, no style attribute is added and every ID and attribute is unchanged, so **default markup is byte-identical**.
2. **`src/index.css`:** each of the 14 values becomes a variable with today's value as fallback:
   - `var(--mt-trunk-fill, url(#trunkCrystal))`;
   - `var(--mt-memory-glow, url(#memoryGlow))`;
   - `var(--mt-leaf-glow, url(#leafGlow))`; line 1428 becomes `filter: var(--mt-leaf-glow, url(#leafGlow)) drop-shadow(0 0 5px #ffffff)`.

   Unprefixed trees never set these properties, so each rule computes to exactly today's value. A prefixed tree's descendants inherit only their own `<svg>`'s properties, so every reference stays inside that instance. No selector, color, artwork, geometry or render logic changes.
3. **Prefix format:** it must match `^[a-z][a-z0-9-]*-$`, so it is safe in an `id` and in a `url(#…)` fragment without escaping. `MusicTree` throws on an invalid non-empty prefix (a programming error; all callers are internal).
   - The owner generates the prefix itself. React `useId()` output is not used, because its characters would need escaping.
   - The story uses `growth-story-${mount}-${slot}-`. `mount` is a module counter incremented per overlay mount, so a prefix still in the DOM is never reused after close and reopen. `slot` is `a` or `b`, alternating for the at-most-two instances during a fade. Replay keeps the mount's prefixes; it re-renders the same instances.
4. **One shared mechanism with M1.2-R1.** The Welcome scene tree uses the same prop with its own prefix (for example `welcome-scene-`). Whichever correction is implemented first introduces the mechanism, and the other reuses it unchanged (§11). The live App tree, visible or hidden, stays the **only** unprefixed instance in the document.

### 9.3 Default compatibility evidence (to run at implementation)

- `src/domain/stageTwoRendering.test.tsx` (SHA-256 of the full default `MusicTree` markup, Stages 1–5) and `src/data/treeRendering.integration.test.tsx` (`id="leaf-gradient-${slot.id}"`) **must pass without updating snapshots or assertions**.
- jsdom does not resolve CSS custom properties into SVG paint-server references, so actual paint resolution needs browser evidence (§14). Tests prove the markup, the CSS text and reference locality.

---

## 10. File-level plan (later implementation; nothing changed now)

| # | File | Change | Shared interface impact |
| --- | --- | --- | --- |
| 1 | `src/tutorial/growthTimeline.ts` (new) | `createStorySession`, schedule constants, `buildScene`, `SceneFrame` types | — |
| 2 | `src/tutorial/GrowthStory.tsx` (new) | Renderer: scene, caption, strip, controls, live region, timers, reduced motion, visibility. Trees are rendered with `idPrefix` slots `a`/`b`. | — |
| 3 | `src/tutorial/GrowthStoryOverlay.tsx` (new) | Portal appended to `body`, dialog, sibling `inert`, scroll lock, Escape/Tab handling, cleanup without moving focus, per-mount prefix counter | — |
| 4 | `src/tutorial/growthStory.css` (new) | Layout at 390/1280 px, 44 px targets, focus, bounded animation, reduced motion | — |
| 5 | `src/components/tree/MusicTree.tsx` | Optional `idPrefix` (§9.2): prefixed definitions, inline aura reference and root custom properties; passed to `TreeLeaves` | **Additive optional prop**; default byte-identical |
| 6 | `src/components/tree/TreeLeaves.tsx`, `src/components/tree/MusicLeaf.tsx` | Thread `idPrefix` to the gradient ID and its inline reference | Additive optional prop; default byte-identical |
| 7 | `src/index.css` | 14 `url(#…)` values become `var(--mt-…, url(#…))` | Computed value unchanged for every existing tree |
| 8 | `src/App.tsx` | Optional `growthStoryLocale?: Locale`; topbar button; `storyOpen` state; lazy overlay; focus-return effect. Independent of M1.2-R1's optional navigation prop. | **Additive optional prop**; omitted = unchanged |
| 9 | `src/guest/GuestApp.tsx` | `GuestSession` passes `growthStoryLocale` when `FEATURES.tutorial && !FEATURES.safeHold` | Internal |
| 10 | `src/cloud/CloudApp.tsx` | Accepts `locale?: Locale` and passes `growthStoryLocale` to App | **Additive optional prop**; resolution order, CloudGate and sync untouched |
| 11 | `src/auth/AuthenticatedApp.tsx` | `<CloudApp … locale={locale} />` | One prop; AuthGate untouched |
| 12 | `src/entry/WelcomeScreen.tsx` (+ `entry.css` if needed) | Optional `onGrowthStory?: () => void` renders one discreet "How your tree grows" control in the compact area defined by M1.2-R1. Removes the legacy `onTutorial` block if still present. No approved M1.2-R1 string changes. | Additive optional prop; absent = M1.2-R1 accepted markup |
| 13 | `src/guest/GuestEntry.tsx` | `growthStoryOpen` flag and overlay; passes `onGrowthStory`; retires the `'tutorial'` view and `TutorialApp` import; M1.2-R1 logic untouched | Internal |
| 14 | `src/i18n/messages.ts` | `growthStory*` keys (DE/EN/ZH), including `growthStoryOpen` "How your tree grows". `tutorialTry`/`tutorialTryNote` and the old step keys are removed with the old tutorial. No approved Welcome wording changes. | Typed dictionary |
| 15 | `src/featureFlags.ts` | Comment only: the tutorial is also reachable from app views; still `import.meta.env.DEV` | Values unchanged |
| 16 | `src/tutorial/TutorialApp.tsx`, `tutorialScript.ts` (+ their tests) | Removed only after D1 byte preservation exists; otherwise left dormant and unreferenced until it does. `simulatedClock.ts` is reused unchanged. | — |
| 17 | Tests (new or updated) | §13 | — |
| 18 | `docs/tutorial.md`, `docs/guest-mode.md` | Rewrite the tutorial doc for the R1 story; Welcome entry note | — |

**Not changed:** `localRepository.ts` (the clock parameter already exists), every domain engine and threshold, `CloudGate`, `AuthGate`, sync, scopes, `RepositoryProvider`, `ChildPage`, `MusicTreeStory` (content, behavior and wiring), `MusicFriends`, `TreeStructure`, artwork, package files and build config.

---

## 11. Coordination with M1.2-R1: binding contract

**Authority:** the current approved `MUSIC-TREE-M1-2-R1-001/instruction.json`, read in cycle 2. Its approved Welcome wording is authority and is not a choice in this plan:

- headline "Let their love of music grow.";
- subtitle "Make everyday practice a little more magical.";
- primary "Grow my Music Tree" / "Continue my tree";
- secondary "Discover the magic";
- support "Free to start · No account needed.";
- sign-in "Already have a tree? Sign in.".

**Sequence:** serial. M1.2-R1 is implemented, independently reviewed and PO-accepted first. M1.3-R1 implementation starts from that accepted baseline, or from another baseline the PO explicitly agrees.

**Contract that M1.3-R1 implements on that baseline:**

1. **"Discover the magic" belongs to M1.2-R1 and is unchanged.** It opens `src/components/child/MusicTreeStory.tsx`, keeping its content, close, Escape and focus return. M1.3-R1 does not repurpose, relabel or rewire it, and does not edit `MusicTreeStory`.
2. **The growth story has a separate discreet entry on Welcome:**
   - one secondary control labelled "How your tree grows" — the label this task's approved instruction names; key `growthStoryOpen`, shared with the app views;
   - it sits in the compact navigation/support area M1.2-R1 defines, visually subordinate to the primary action and to "Discover the magic", and it never covers the tree;
   - it is not a card, information block, note or second "Discover" action;
   - `WelcomeScreen` renders it only when GuestEntry passes `onGrowthStory?: () => void` (with `FEATURES.tutorial && !FEATURES.safeHold`). Without the prop, Welcome is the accepted M1.2-R1 markup.
3. **The legacy M1.3 Welcome tutorial is not revived.** If the accepted baseline still has the `onTutorial` prop, its `entry-tutorial` block and the `tutorialTry`/`tutorialTryNote` keys, M1.3-R1 replaces them with item 2. If M1.2-R1 already removed them, M1.3-R1 only adds item 2.
4. **GuestEntry:** M1.3-R1 adds only the `growthStoryOpen` flag, the overlay and the `onGrowthStory` callback. M1.2-R1's Welcome/Home/guest view logic, session preservation and the entry probe are untouched.
5. **App:** M1.2-R1's optional navigation prop (Back to Home) and M1.3-R1's optional `growthStoryLocale` are independent. Neither changes the other's behavior. In the Child view, the existing "Story" button (`MusicTreeStory`) stays distinct from the topbar growth-story entry.
6. **SVG:** the shared `idPrefix` mechanism (§9). After both corrections, the Welcome scene tree and story trees are prefixed, and only the live App tree is unprefixed.
7. **Stop condition:** if the accepted M1.2-R1 baseline conflicts with this contract (for example, no compact place for a discreet control, a different Story wiring, or an incompatible SVG solution), stop and return to WORK/PO before implementation.

The two planning tasks remain independently reviewable. Neither activates the other, and neither depends on M2-F.

---

## 12. Checkpoints and sequence (later implementation)

| Checkpoint | Content | Exit evidence |
| --- | --- | --- |
| **C-R1-a** Baseline | Confirm M1.2-R1 acceptance and that its baseline matches §11; D1 byte preservation; record branch, HEAD and dirty state; re-run the baseline suite | Baseline counts recorded (857/70 was the last observed, agent-reported); §11 contract check |
| **C-R1-a2** SVG namespacing | `idPrefix` plus the CSS fallbacks, unless M1.2-R1 already introduced the same mechanism (then reuse only) | Existing SHA-256 tree snapshots unchanged; T15a/T15b |
| **C-R1-b** Timeline | `growthTimeline.ts` and the engine-fidelity tests only, no UI | §4.3 dates asserted through the real repository; build time recorded; **stop** if Stage 5 is unreachable or a rule change seems needed |
| **C-R1-c** Renderer | `GrowthStory` and CSS: controls, reduced motion, live region, timers, visibility, prefixed trees | T5–T9, T15c |
| **C-R1-d** Entries and isolation | Overlay, App, GuestApp, CloudApp/AuthenticatedApp, WelcomeScreen, GuestEntry | T1–T4, T10–T14, T15d, T17 |
| **C-R1-e** Verification and docs | Docs, full regression, static checks, evidence and handover | §13.2 commands; visual evidence only with separate PO permission |

**Effort:** about 6.5–9.5 engineer-days plus review.

**Stop conditions:**

- any threshold or formula change;
- global time mocking in production code;
- a persistent tutorial write;
- CloudGate/AuthGate/sync changes;
- a material storyboard deviation;
- a shared-file conflict with unaccepted M1.2-R1 work, or a §11 contract conflict.

---

## 13. Tests (Proposed; none executed)

### 13.1 Trace

Fixtures: `src/test/fixtures/populatedContexts.ts` — `seedContext` for A, B and G; `seedLegacy` for L-A and L-pos; `createRecordingStorage`; `createMemoryCloud`; and mocked Auth as in `CloudGate.isolation.test.tsx`.

| ID | Covers | Assertion |
| --- | --- | --- |
| T1 | Entry from guest Parent, Child and Teacher | The button exists in each role; it opens the story; Close returns to the same role with focus on the button |
| T2 | Entry from registered Parent, Child and Teacher (A) | Same, with `guestMode` forced off and `tutorial` on (proves it is not tied to guestMode) |
| T3 | Welcome, including storage unavailable | The discreet "How your tree grows" control opens the story; zero storage access during the story; Close returns to Welcome with focus on that control and its storage alert intact; probe count unchanged; the control is absent with the flag off or safeHold on |
| T4 | Draft and state preservation | Practice minutes, note, date, homework draft, profile draft, Teacher evaluation draft, role and scroll survive open, play, replay and close; the App instance is not remounted (render-count or ref identity) |
| T5 | Controls | Paused at open; Play/Pause; Back/Next by beat; Replay; final actions; Escape; Tab trap; 44 px and focus CSS (static) |
| T6 | Reduced motion | No Play and no autoplay; manual beats; the `matchMedia` change pauses |
| T7 | Visibility | Hidden pauses and does not auto-resume |
| T8 | Timer and listener cleanup | Fake timers (`toFake: ['setTimeout','clearTimeout']`, **not** `Date`); after close, unmount, recovery or switch, the pending timers equal the no-story control; listeners removed; portal removed; `inert` removed |
| T9 | Announcements | One status region; text per beat; `lang` set; DE/ZH render |
| T10 | Engine fidelity (C-R1-b) | Stage 2/3/4/5 on days 41/78/123/179; requirement actuals; friend on day 19; fruitCount; reward available → claimed; missed dates 133–135 and loss = `actualLoss` (5); holiday loss 0; elapsed days exclude the holiday; every caption number equals a getter or constant |
| T11 | Fresh replay | A second run makes a new session and repository; first-run frames are not reused; Scene 1 again shows the fresh state; identical deterministic frames |
| T12 | Byte preservation | With G, A, B and legacy keys populated (snapshots, positions, owner markers, safety copies, invalid backups): every key byte-identical after open, play, replay and close; zero story-originated reads or writes, `fetch`, cloud, Auth or IndexedDB calls, using the differential control against background sync and lifecycle |
| T13 | System clock | `Date` is unpatched; after close, the live App's date default equals real today; the live lifecycle is unaffected |
| T14 | Precedence | Recovery during playback shows the recovery UI and no story DOM; logout or account A → B leaves B with no story, focus not restored into A, and A's data not rendered; safeHold, flags off and ownership blocked show no entry; CloudGate conflict unmounts the story |
| T15a | Default compatibility | `MusicTree` without `idPrefix`: existing SHA-256 snapshots and the leaf-gradient assertions pass unchanged; no `style` attribute on the root `<svg>` |
| T15b | Prefixed instance (unit plus static) | With `idPrefix`: every `id` in the `<svg>` starts with the prefix; every `url(#…)` attribute and each root custom property names an ID present **in the same `<svg>`**; an invalid prefix throws. Static: every `url(#` in `index.css` appears only as the fallback of the matching `var(--mt-…)`, and the variable-to-ID mapping matches `MusicTree` |
| T15c | Scene changes | During a stage fade the two story instances (`…-a-`, `…-b-`) have disjoint IDs; after the fade only one remains; Replay keeps IDs unique |
| T15d | Coexisting trees | Story open with (i) the live guest Parent and Child trees, (ii) on the M1.2-R1 baseline, the Welcome scene tree plus a preserved hidden guest tree, and (iii) the registered Parent tree: no story ID duplicates any document ID; no story reference resolves outside the story `<svg>` it belongs to; no duplicate IDs are referenced by `aria-*`; close and reopen uses a new prefix with no leftover story IDs |
| T16 | Static | `src/tutorial/**` banned APIs and imports (§8); no `infinite` animation in story CSS; reduced-motion rule present; production build flags `safeHold:false, guestMode:false, tutorial:false` |
| T17 | Distinct experiences | On Welcome, "Discover the magic" opens `MusicTreeStory` (its title and content), with no growth-story DOM; closing returns focus to "Discover the magic". "How your tree grows" opens the growth story with no `MusicTreeStory` DOM; closing returns focus to that control. The same pairing holds in the Child view ("Story" vs the topbar entry). The two never open together. Approved Welcome strings are unchanged. |

Superseded M1.3 UI tests (step text and real-tree transitions in `TutorialApp.test.tsx`) are rewritten for the story. Their isolation assertions (V30, V33, V24, V17) carry over into T3, T12 and T14.

### 13.2 Commands at implementation acceptance (not run now)

- **Focused:** `npm test -- src/tutorial src/guest src/entry src/auth src/cloud src/components src/domain/stageTwoRendering.test.tsx src/data/treeRendering.integration.test.tsx src/data/contextIsolation.integration.test.tsx --maxWorkers=2`.
- **Full:**
  - `npm test -- --maxWorkers=2`;
  - `npm run lint`;
  - `npm run build`, with flag inspection of the built JS;
  - `git diff --check` scoped to the changed tracked paths, plus a whitespace check of new untracked files (`git diff --check` ignores untracked files);
  - no staging.
- Older parallel-timing limitations remain disclosed.

---

## 14. Visual, accessibility and transition evidence (later; needs separate permission)

- **With explicit task-specific PO permission for Computer Use/screenshots:**
  - each beat at 390 px and 1280 px, plus overflow measurement;
  - a stage transition sequence (Scenes 3, 4 and 7), including the two-instance fade;
  - the reduced-motion walkthrough;
  - the keyboard-only walkthrough (Tab order, Escape, focus return);
  - paint correctness of the live tree, the Welcome scene tree and the story trees: trunk fill, leaf gradients and glow filters, before, during and after the story, including with a hidden preserved guest tree;
  - each context: guest Parent, Child, Teacher, registered, and Welcome, with the "Discover the magic" and "How your tree grows" controls side by side.
- **Not available without separate arrangements:** a screen-reader walkthrough, native DE/ZH review and real-device testing. Report these as unverified rather than claimed.

---

## 15. Rollback and release

- **Disable only the entry:** set `FEATURES.tutorial = false`. The Welcome control and all app-view entries disappear. "Discover the magic" (M1.2-R1) is unaffected. No data exists to delete, and no real session is touched. The optional App, CloudApp and WelcomeScreen props then receive `undefined`, which matches the prior markup.
- **Namespacing:** harmless to leave in place. The default output is byte-identical, and the CSS fallbacks compute today's values. It can be reverted with the story, unless M1.2-R1's Welcome tree also uses it.
- **Roll back to the prior accepted four-step tutorial:** restore its accepted bytes and wiring. This requires D1, because the bytes are currently only in the uncommitted working tree and checkpoints are metadata-only. Until D1 exists, the old files stay dormant (§10 row 16), so rollback remains a small import switch.
- **No migration, storage key or format is introduced,** so no data rollback is ever needed.
- Production flags stay off. Public enablement needs a separately authorized release, and the M1.1 R1–R4 release checks remain separate.

---

## 16. Risks

| Risk | Mitigation |
| --- | --- |
| The accepted M1.1–M1.3 work is uncommitted; checkpoints cannot restore bytes | D1 before removing anything; until then, the old files stay dormant |
| Conflicts with M1.2-R1 in App, GuestEntry, WelcomeScreen, MusicTree, i18n and docs | Serial implementation; the §11 contract; additive optional props; stop on conflict |
| SVG references crossing instances (live, hidden guest, Welcome, story) | Per-instance `idPrefix` and CSS variable fallbacks (§9); T15a–d; browser paint evidence |
| Default tree output accidentally changed by the prefix work | Existing SHA-256 snapshots must pass unmodified (T15a) |
| About 200 repository operations per run | Lazy per-scene build with cancellable prefetch; timing recorded at C-R1-b |
| jsdom lacks `showModal`, `inert` and CSS-variable paint resolution | Assert markup, attributes and locality in tests; real modality and paint need browser evidence |
| Background sync or lifecycle re-renders App while open | Stable callbacks; differential tests (T12) |
| Engine details differ from the hand derivation (inclusive windows, entry-day counting) | T10 asserts actual dates; adjust inputs only; stop on a rule-change need |
| Existing behavior: after a holiday, the nibbler can show `watching`, because inactivity ignores past holidays | Scene 6 shows the holiday-day frame and the post-practice frame; behavior unchanged and documented |
| The special-fruit engine is dormant | Only the family-grant reward fruit is shown (§3.3) |
| Confusion between "Discover the magic" / "Story" and "How your tree grows" | Distinct labels and dialogs; T17; visual check side by side |
| A fixed creature random source | Uses the existing parameter; the engine still decides arrival; captions make no species claim |
| DE/ZH drafts; the rest of the UI is English | Typed keys; M6 review |
| Sibling `inert` could touch third-party body nodes | Only nodes it set are restored; existing `inert` is left alone |

---

## 17. Decisions needed (WORK/PO) and items settled by approved scope

**Decision needed:**

- **D1 — Preserve accepted bytes before implementation removes anything.** The PO authorizes a baseline commit of accepted M1.1–M1.3 on the branch, or another explicit byte backup. *Recommended: commit.* This plan performs no Git action. Without D1, the old tutorial files stay dormant (§10 row 16, §15).

**Settled by the approved scope** (stated here for review; no PO choice requested):

| Item | Resolution | Authority |
| --- | --- | --- |
| Story ending | Replay, and Return to the opener (Welcome or the previous app view). The old step-4 "Start/Continue my real tree" is dropped, as part of the superseded four-step UI. | This task's instruction ("Replay and Return"; close returns to the previous page) |
| Surprises | The family reward fruit (granted, then picked). Dormant automatic special fruits and the redesign-hidden mystery card are excluded. | "Rewards/fruits/surprises must follow their actual earning or family-grant conditions" |
| SVG IDs | Per-instance `idPrefix` namespacing (§9) | Review-1 P1, within the approved minimal rendering-compatibility scope |
| Welcome wording and Story action | The approved M1.2-R1 wording is unchanged; "Discover the magic" → `MusicTreeStory`; the growth story gets a separate discreet "How your tree grows" control | The M1.2-R1 instruction; this task's instruction; review-1 P2 |
| Music friends | Show the engine's single visible arrival plus the owned count; no scripted Creature Home actions | Technical (Claude); leanest faithful option |

**Storyboard notes for WORK review** (within the approved concept; not new choices):

- Scene 3 contains two stage changes (1→2→3), because the real rules need about 11 pretend weeks of lessons.
- The friend arrives at the start of Scene 3, on pretend day 19, because the first friend needs 30 permanent leaves.

---

## 18. Handover

- **Cycle 2** corrected this plan per review-1:
  - **P1:** §7.2, §9, §10, §12, §13, §15, §16;
  - **P2:** §2, §7, §10, §11, §13, §17;
  - and reduced the PO decisions to D1.
- **Delivered:** this plan and `developer-result.json` (cycle 2). No source, test, asset, configuration, Git or other task-state file was changed. This task did not update `docs/ai/ACTIVE_TASK.md` (outside the include list).
- **Checks run in cycle 2:**
  - re-reading of the review, the M1.2-R1 instruction and the affected code;
  - a search of `src` for SVG fragment references;
  - the accepted-plan `sha256sum`;
  - `git status`;
  - a document whitespace check;
  - parsing of `developer-result.json`.

  No application tests were run (planning only, not authorized; the instruction excludes broad suite reruns).
- **Next:** independent WORK re-review (High risk, cross-model), the PO decision on D1, then PO acceptance of the plan. After that, a separate implementation task, sequenced after the accepted M1.2-R1.
