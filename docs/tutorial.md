# Watch the Magic Unfold: the growth story (M1.3-R1)

Task `MUSIC-TREE-M1-3-R1-IMPL-001`. It implements the accepted plan [M1-3-R1-PLAN.md](planning/M1-3-R1-PLAN.md) (SHA-256 `99175a3c…b126`). The seven-scene animated story replaces the four-step M1.3 tutorial. `MUSIC-TREE-WELCOME-DEMO-REFINE-001` shortened autoplay to under 15 seconds and added large counters and one highlighted change per beat (below); the plan's one-minute timing is superseded only in that respect. It builds on [guest mode](guest-mode.md) and [local data isolation](local-data-isolation.md). Sign-in, sign-up, account entry and password recovery are unchanged; see [authentication](authentication.md).

**Status:** implemented locally, awaiting independent cross-model WORK review and PO acceptance. It is **not released**.

## Enablement and rollback

- `FEATURES.tutorial` (`src/featureFlags.ts`, unchanged) is `import.meta.env.DEV`. It is on only in the local Vite development server. Every production build compiles it off (`safeHold:!1,guestMode:!1,tutorial:!1` in the built bundle).
- **Entries:**
  - one small **Watch the Magic Unfold** button (labelled **How your tree grows** before the Growth Story UI Correction) in App's shared topbar, in the guest and registered Parent, Child and Teacher views;
  - one discreet text control on Welcome, between the storage notes and the sign-in line (**Discover the magic** was removed from Welcome by WELCOME-DEMO-REFINE-001).
- **Gating:**
  - The registered entry depends on `tutorial && !safeHold`, not on `guestMode`.
  - The Welcome and guest entries also need `guestMode`, because those surfaces do.
  - No entry exists on `BlockedScreen` (hold, storage or ownership), recovery, login, CloudGate loading, migration or conflict, the guest paused or blocked-load screens, or while signed out with the guest flag off. App or Welcome is not mounted on those screens.
- **Rollback:** set `tutorial: false`. Every entry disappears, and the optional props then receive `undefined`, which renders the earlier markup. Nothing persistent exists to recover.
  - The byte-preserving backup of the replaced four-step tutorial and the accepted pre-task sources is `.ai/workflow/tasks/MUSIC-TREE-M1-3-R1-IMPL-001/baseline/source-before-implementation.zip`. Its `manifest.json` has per-file SHA-256 hashes.
- **Known stale comment:** the `tutorial` comment in `src/featureFlags.ts` still says the tutorial is reachable only from Welcome. That file was excluded from this task ("no flag edits"), so the comment is left for a later authorized change. The flag values are unchanged.

## The story

It opens **paused on Scene 1**. A plain day indicator, “Day N”, and “Scene n of 7” stay visible throughout (Growth Story UI Correction: it replaced the dashed “Pretend story · day N · nothing is saved” label; Scene 1's caption still explains that the story is about six months of pretend practice). Beside the scene on wide screens (below it on narrow ones) sit two large counters, **Stage** and **Leaves** (visible leaves), one highlighted change and a one-line caption. The change compares the beat's frame with the previous beat's frame in story order: a new stage (“Stage 1 → 2”) first, then a new music friend (“Music friends +1”), then the visible-leaf difference (“Leaves +12”, “Leaves −5”, “Leaves unchanged”); the first beat reads “A brand-new tree”. A **More details** disclosure holds the facts line (stage, leaves, finished pieces, friends) and four requirement chips (days, practice days, lessons, pieces). All numbers sit outside the tree artwork; the tree draws none. Counters, change, caption and the drawn tree always show the same frame (`data-day`). The scene uses the existing `MusicTree`, `TreeStageTransition` and `CreatureIllustration` with the existing classes. No artwork, audio, font or dependency was added.

| # | Pretend days | Caption (EN source) | Engine evidence |
| --- | --- | --- | --- |
| 1 | 1 | Every Music Tree starts small. | Stage 1, 2 leaves, no friend |
| 2 | 1, 8, 18 | Practice waters the tree … / Leaves keep growing … / Practice alone isn't enough … | Water 3/3; leaves 3 → 15; still Stage 1 (Days 17/30, Lessons 0/4, Pieces 0/8) |
| 3 | 39, 41, 78 | A music friend has arrived! / … Stage 2! / Stage 3! | First friend on day 39 at 30 leaves; stage snapshots 1→2 and 2→3 |
| 4 | 123, 124, 125 | Stage 4! Finished pieces grow fruit on the tree. / Your family can add a reward fruit. / A surprise: {reward}! | 30 finished pieces (`fruitCount` 30); the tree draws only its 6 fixed Stage 4 fruit slots, with no numbered overflow fruit; family reward `available` → `claimed` |
| 5 | 135, 136 | 3 days without practice … / The tree lost 5 leaves. (“3 missed days → up to 5 leaves.”) | Ledger block of days 133–135; loss = applied-loss delta = `calculateLeafPunishmentLoss(…).actualLoss`; nibbler `watching` on day 135 (loss imminent), hidden on day 136 after the loss is applied |
| 6 | 141, 143 | On holiday the tree rests. / No leaves were lost. Practice starts again. | Holiday days 140–142; applied-loss delta 0 |
| 7 | 160, 179 | More practice, lessons and pieces… / Stage 5: Grand Memory Tree! | Snapshot 4→5; every Stage 4 requirement met |

- **Engine-fed only.** Captions use only frame values (repository getters) or the rule constants `LEAF_PUNISHMENT_INTERVAL`/`LEAF_PUNISHMENT_LOSS`. A caption that a frame does not support falls back to a neutral one; for example, no friend means no “arrived”. The stage name is the English blueprint data, marked `lang="en"`. No child name or profile is shown.
- **Rewards.** “Surprises” are the family reward fruit, granted by the family and then claimed by the child through public methods. The dormant special-fruit engine and the hidden mystery card are not used.
- **Ending.** **Replay** and **Back to my tree**; on Welcome the end action is **Back to start**.

## Timeline and engine fidelity (`src/tutorial/growthTimeline.ts`)

- **Fresh per run.** `createStorySession()` builds a new `createMemoryStorage()`, a new `createSimulatedClock('2026-03-02T12:00:00Z')` (day 1 is a Monday, UTC) and `createLocalRepository(memory, 'UTC', () => 0, clock)`. `() => 0` only fixes the friend's species; the creature engine still decides when a friend arrives.
- **Inputs only (plan §4.2).**
  - Practice on Mon, Tue, Thu, Fri and Sat: 20 minutes, focused, improvement `clear`.
  - Two piece homework items on day 19.
  - A Saturday lesson on days 20–174 that completes both items (score 80, `clear`), after which two new items are added.
  - The reward is granted on day 124 and claimed on day 125.
  - A holiday is added on day 139 for days 140–142.
  - Days 133–135 are missed on purpose; extra practices fall on days 136 and 143.
- **Real methods.** Everything runs through public repository methods. A beat shown at the start of a day first runs the public `reconcileLeafPunishment`, as the live lifecycle does. Practice saves reconcile on their own.
- **Verified with the real engines (C-R1-b, before any UI):** Stage 2/3/4/5 on days **41/78/123/179** (stage-entry snapshots), the friend on day 19 (day 39 since the 2-leaf start, below), 30 fruits at Stage 4, the reward flow, missed dates 133–135 with loss 5, holiday loss 0 with the holiday excluded from stage days, and all Stage 4 requirements met on day 179. The hand derivation matched, so no input changed.
- **Two initial leaves (MUSIC-TREE-INITIAL-TWO-LEAVES-IMPL-001, PO decision D1 = T2):** the story runs on a brand-new memory tree, so it starts with the new-tree default of **2 leaves** (it was 16). Inputs, schedule, stage days, the reward, the loss and the holiday are unchanged. The first friend now arrives on **day 39** at 30 leaves, so Scene 3's first beat moved from day 19 to day 39 to keep showing the arrival. Engine frames: day 1 → 2 (before) / 3 (after), days 8/18 → 8/15, day 39 → 30 with the friend, day 41 → Stage 2 with 32, day 78 → Stage 3 with 58, days 123–125 → 90–92, days 135/136 → 97/92 (−5), days 141/143 → 96/97, days 160/179 → 110 / Stage 5 with 123. Still 7 scenes and 16 beats, with unchanged scene durations.
- **Deviation from plan §4.1, for review: the leaf-loss ledger is switched on at the start of pretend day 127, not at creation.**
  - **Why:** the existing reconciliation re-reads every leaf award, building a new `Intl.DateTimeFormat` on each read (`localCalendarDate`). With the ledger on from day 1, a full run took about 10 s in Node. The domain and data modules are frozen for this task.
  - **Why it changes nothing:** before day 127 the schedule never has two consecutive non-practice days, so the rule cannot apply earlier. The loss is still capped at 5 with about 100 visible leaves.
  - **Evidence:** a test builds the whole story both ways and asserts that every frame is identical (record IDs normalized). It now takes about 1.8 s in Node in total, still above the plan's soft target of 100 ms per scene.
- **Responsiveness.** Scene 1 is built at open. All other scenes are then built in story order through one cancellable `setTimeout`, in slices of about 12 ms, so the page stays responsive (WELCOME-DEMO-REFINE-001: all of them, not only the next one). Autoplay starts only once every scene is ready; Play pressed earlier shows “Getting the whole story ready…” and waits on the current beat. If manual navigation reaches a scene that is not ready yet, the caption reads “Preparing the next scene…”, the counters show “…” and the last tree stays dimmed. Measured in headless Edge on the dev server: preparation 0.7–1.8 s after open (see the task's `visual/index.md`).

## Controls, motion and accessibility (`GrowthStory.tsx`, `growthStory.css`)

- **Controls.** Native buttons in a labelled nav: **Back**, **Play/Pause** (one button), **Next** and **Close**. The last beat replaces Play/Next with **Replay** and the end action.
  - Back at the start is `aria-disabled`.
  - Back and Next move beat by beat and pause playback.
  - Escape closes, through the dialog `cancel` event or the keydown fallback. A Tab trap applies when native modality is missing.
- **Focus.** Play (or Next under reduced motion) is focused on open. The last beat moves focus to Replay, and Replay moves it back to Play.
- **Autoplay.** At most one beat timer runs. Timing (WELCOME-DEMO-REFINE-001, `SCENE_DURATIONS_MS`, presentation only): 1.2 s for the opening beat and 850 ms for each later beat, so the final beat is due 13.1 s after Play (`AUTOPLAY_LIMIT_MS` = 15 s). Each beat is due at a fixed offset from the moment uninterrupted playback started, so render time does not accumulate; Pause, Back, Next, Replay, a hidden page or reduced motion end that run, and Play starts a new one. The last beat has no timer. Playback pauses when the page is hidden and never resumes on its own. All timers and listeners are cleared on pause, navigation, Replay and unmount.
- **Reduced motion** (`prefers-reduced-motion`, including a live change): no Play, no autoplay, no fade or animation; Back/Next still frames only. A change mid-story pauses playback.
- **Motion** is finite and CSS-only:
  - new leaves fade in (300 ms, opacity only, because a CSS transform would override the SVG transform attribute);
  - a stage change fades the new tree in on top (400 ms) while the old one stays solid underneath and fades out only from 300 ms to 600 ms, under a `TreeStageTransition` glow (600 ms), so the tree is never washed out or blank (WELCOME-DEMO-REFINE-001);
  - the friend uses the existing `creature-arrival` (no idle loop);
  - the reward fruit's inherited breathe animation is capped at two iterations and paused while the story is paused.
  - No transition is shorter than 300 ms, and nothing flashes.
- **Announcements.** One `role="status"` `aria-atomic` region reads “Scene n of 7. {caption}” on beat changes only. The scene is `aria-hidden` (the tree's own English label is not the description). A visually hidden list gives all six stage requirements.
- **Layout.** 44 px targets and a 3 px focus outline. At most 960 px wide, with the scene at most 60vh. Below 480 px the controls form a 2×2 grid; text wraps anywhere.
- **Localization.** 43 typed `growthStory*` keys in DE/EN/ZH. The EN text is the source; DE/ZH are drafts pending native review (M6). The old `tutorial*` keys were removed.

## Overlay, preservation and teardown (`GrowthStoryOverlay.tsx`)

- **Hosts.**
  - `App` takes an optional `growthStoryLocale`. `GuestSession` passes it with `tutorial && !safeHold`.
  - `CloudApp` takes an optional `locale` (forwarded by `AuthenticatedApp`) and passes it under the same condition.
  - `GuestEntry` keeps a `growthStoryOpen` flag over the still-mounted Welcome. The M1.3 `'tutorial'` view and `TutorialApp` are retired.
  - The story receives only the locale and callbacks; it never gets a repository.
- **The host stays mounted.** App, its provider and repository, role, drafts, settings, scroll position, background sync and the live leaf lifecycle are untouched while the story is open.
- **Overlay mechanics.**
  - A portal renders into its own container on `<body>`.
  - A native `<dialog>` uses `showModal()` when available, or the `open` attribute plus the Tab trap.
  - Every other body child that was not already inert is set `inert`, and only those are restored. Body scroll is locked and restored.
- **Focus return** only after an explicit close (Close, Escape, the end action). The host's effect focuses its opener once `inert` is gone. Unmount cleanup never moves focus.
- **Teardown.** A recovery event, logout, an A → B switch, a CloudGate conflict or ownership block, or a guest cross-tab pause unmounts App or Welcome, and the story with it. Its timers, listeners, portal and `inert` go too, no stale focus is restored, and its pretend session is never touched again.
- **SVG.** It reuses the M1.2-R1 `idPrefix` unchanged. Each overlay mount gets `growth-story-${mount}-`, and the two fade slots add `a-`/`b-`. A closed story's IDs are never reused, and the live App tree stays the only unprefixed instance. Shared tree components and `index.css` were not changed.

## Isolation

- `src/tutorial/**` uses no `localStorage`, `sessionStorage`, IndexedDB, cookie, `getBrowserStorage`, `createScopedStorage`, `fetch`, Supabase or cloud module, `useRepository`/`RepositoryProvider`, `setInterval`, `requestAnimationFrame`, fake timers or `Date` patching (static test).
- No progress, completion or locale marker is stored. Replay creates a new session, discarding the old one.
- Global time is never replaced. The live App keeps the system clock.

## Verification

- `src/tutorial/growthTimeline.test.ts` (T10, T11, C-R1-b; activation equivalence).
- `src/tutorial/simulatedClock.test.ts`: the pretend clock's whole-day advance and its guards (negative or fractional days, invalid start), restored from the retired tutorial test (review-1), plus no global time reads.
- `src/tutorial/GrowthStory.test.tsx`: T5–T9, T10 (UI numbers equal independently built frames at all 16 beats), T11 and T15c (fade slots, Replay, reopen). Only `setTimeout`/`clearTimeout` are faked.
- `src/tutorial/growthStory.integration.test.tsx`, through the real entry chain with populated G, A, B and L:
  - T1 (guest roles) and T2 (registered roles with `guestMode` off, plus entry locale);
  - T3 (Welcome, including quota and absent storage);
  - T4 (drafts, role, scroll, no App remount);
  - T12 (byte preservation, zero story-originated storage, cloud, Auth or network activity, and a with/without-story differential control);
  - T13 (system clock);
  - T14 (recovery, recovery callback, A → B, logout, CloudGate conflict, guest cross-tab pause, safe hold, flags off, ownership block);
  - T15d (live guest, Welcome plus a preserved hidden tree, registered);
  - T17 (Welcome has no Discover the magic; the Child Story and the growth story stay distinct);
  - root StrictMode.
- `src/tutorial/growthStoryStatic.test.ts` (T16): imports, banned APIs, timer pairing, and stylesheet rules.
- Updated for the replaced UI: `src/entry/WelcomeScreen.test.tsx` and `src/guest/GuestHomeSafety.test.tsx` (W6/P1). The old `TutorialApp`, `tutorialScript` and `tutorialStatic` tests were removed with the code; their isolation assertions (V30, V33, V24, V17) carry over into T3, T12 and T14.
- **Not captured:**
  - screenshots or reference-fidelity checks;
  - rendered-layout measurements at 390 and 1280 px (only jsdom was available; no headless browser is installed);
  - real paint of prefixed SVG references;
  - browser timing of scene builds;
  - a screen-reader walkthrough, native DE/ZH review and real-device testing.
- **Pending before any release:** independent cross-model WORK review, PO acceptance and a separately authorized enablement.
