# Guest Mode (M1.2, corrected by M1.2-R1)

Task `MUSIC-TREE-M1-2-IMPL-001`, implementing section 6 of the accepted M1 plan (`docs/planning/inputs/music-tree-m1-1/ACCEPTED-M1-PLAN.md`). It builds on the M1.1 storage isolation described in [local data isolation](local-data-isolation.md). Sign-in, sign-up and password recovery are unchanged; see [authentication](authentication.md).

**M1.2-R1** (task `MUSIC-TREE-M1-2-R1-IMPL-001`) implements [the corrected plan](planning/M1-2-R1-PLAN.md) together with [its safety addendum](planning/M1-2-R1-SAFETY-CORRECTIONS.md), which overrides the plan's sections 4.4 and 8.1. It adds the winter Welcome, **Back to Home** with session preservation, guarded sign-in, neutral initialization of new guest trees and the failed-load barrier.

**Status:** implemented locally. M1.2-R1 is High risk and awaits independent cross-model WORK review and PO acceptance. It is **not released**.

## Enablement

- `FEATURES.guestMode` in `src/featureFlags.ts` is `import.meta.env.DEV`. It is on only in the local Vite development server (`npm run dev`). Every production build (`npm run build`, which the Pages deployment uses) has it off. Public enablement needs a separately authorized release that changes this value.
- `FEATURES.safeHold` always suppresses guest entry. With the hold on, or with the guest flag off, signed-out visitors see the M1.1 sign-in screen. With the flag off, the tests compare that markup byte for byte with the M1.1 `AuthGate` and check that no storage is touched. With the hold on, they check that no Welcome appears and no probe runs.
- **Rollback:** set `guestMode: false`. The guest scope stays on the browser, unused and not shown, and turning the flag back on shows it again.

## What a visitor sees

1. **Welcome (S01)** appears when nobody is signed in, after recovery and session restoration have been checked. Since M1.2-R1 it is a full-page winter scene, with no card or form. The original `MusicTree` (stage 2, explicit sample props, not interactive) and four decorative music friends (bird, sprite, chordling, moth) stand on a CSS-only snowy landscape. No image file, font or dependency was added. In DOM and keyboard order it offers:
   - the **Music Tree** brand and a language selector (Deutsch, English, 中文);
   - the heading “A Music Tree, waiting just for you” with the italic tagline “Let your music make it bloom.” directly below it (PO copy, Welcome Page Refinement; the earlier description paragraph was removed; App's own header is unchanged). The heading is sized to its column so it stays on one line in English, German and Chinese at normal mobile and desktop widths, and it wraps only on exceptionally narrow screens;
   - the storage-unavailable alert (D8) or, while a preserved session has a failed write, the **Not saved** alert;
   - one action group: **Grow my Music Tree** (or **Continue my tree** when this browser holds a guest tree or a session is preserved) and, beside it, **Create an account** as an outlined button of the same size and weight. The two sit side by side on wide screens and stack at full width at 480px and below. **Create an account** (account entry, `MUSIC-TREE-ACCOUNT-ENTRY-IMPL-001`, moved here by WELCOME-DEMO-REFINE-001) opens the same login card already in its existing **Create your account** mode, with **Back to start** (guarded while Not saved, below). It is rendered only when Welcome receives its callback, and it stays usable when storage is unavailable. Each of the two buttons has a small **i** information control beside it (a separate button, so it never triggers the action). The explanation appears as a tooltip on mouse hover, on keyboard focus of the button or its **i**, or when the **i** is tapped; Escape or a tap elsewhere hides it;
   - “Free to start · No account needed.” The guest button's tooltip reads “A guest tree is kept only in this browser on this device. Clearing browser data removes it. Nothing is sent to an account.” and the **Create an account** tooltip reads “Create an account to keep your account tree synced across devices. Guest progress is not transferred automatically.” Each tooltip also describes its button for screen readers. Nothing promises that guest data is moved, backed up or synced. The storage-unavailable and **Not saved** alerts are not tooltips and stay visible above the buttons;
   - **Already have a tree? Sign in.**, which opens the existing login form with a **Back to start** control (guarded while Not saved, below). There is no second account-creation link.

   **Discover the magic** was removed from Welcome by WELCOME-DEMO-REFINE-001; `MusicTreeStory` and the Child view's **Story** button are unchanged. No account is required. Welcome and its scene read no repository, profile or storage. With the tutorial flag on (local development only), Welcome also offers **Watch the Magic Unfold** (M1.3-R1; formerly **How your tree grows**) as one discreet text control after the notes. It opens the memory-only growth story as an overlay over the still-mounted Welcome, stays available when storage is unavailable, and is also offered while a guest session is preserved (its trees carry their own SVG ID prefixes). The guest App's topbar has the same control. Closing returns focus to the control; nothing is saved or copied into the guest tree. See [the growth story](tutorial.md). The legacy **Try the interactive tutorial** block and its **Start/Continue my real tree** step were retired.
2. **Guest tree (S04)** is the existing Music Tree app with the existing engines, running in the guest scope. `GuestApp` passes `hideDeveloperTools` to App (WELCOME-DEMO-REFINE-001), so the development build's **Developer preview** stage controls and hint are never rendered for guests, and no preview stage can override the real earned stage. Account views keep that DEV-only tooling unchanged. The parent view shows a **Guest mode** panel:
   - `role="status"`: “Saved on this browser only. Clearing browser data removes it.” This appears only after a successful write to the guest scope.
   - If a write fails, a persistent `role="alert"` appears: “Not saved — browser storage is full or unavailable.” It offers **Export current progress** and **Reload last saved**. Nothing says “saved” while it is shown.
   - Save state is tracked **per stored key**. Each key is written whole: the snapshot holds the complete tree, and the positions key holds every creature position. So a failure clears only when:
     - that same key is later written successfully; or
     - the user confirms **Reload last saved** (or **Reload latest**) and the reload succeeds, which explicitly discards this tab's unsaved copy.

     A successful write of a different key does not clear it. For example, a creature-position save after a failed snapshot save leaves the alert in place. Failures from the reload's own writes still count.
   - **Use an account instead** first shows the D6 warning: “Your guest tree stays on this browser and is not moved to the account.” **Continue to sign in** opens the existing login (guarded while Not saved, below). **Stay in guest mode** keeps the guest tree.

   The child and teacher views are unchanged apart from the shared **Back to Home** control.
3. **Back to Home (M1.2-R1)** is the first control in the shared App topbar, so the Parent, Child and Teacher views all have it. The paused and blocked screens have it too. Accounts never get it.
   - Home returns to the Music Tree Welcome inside this app. It is not registration and not an external page.
   - Once opened, the guest session stays mounted for the life of this entry. Home only hides it with `hidden` and `inert`, and **Continue my tree** reveals the same instance. The role, saved and unsaved records, form drafts, an open D6 warning, creature positions, the save tracker and a paused or blocked state are all preserved. No probe reruns, nothing is stored or copied, and no new store exists.
   - While Home shows, the session keeps working in the background exactly as when visible. Its cross-tab listener still pauses it, the leaf-loss lifecycle still runs, and their real writes still update Not saved.
   - Focus: Home focuses the Welcome heading. Continue focuses a paused or blocked screen's heading, or else the control that opened Home, and restores the scroll position.
   - Home does nothing while a dialog is open without native modality, so a hidden dialog can never keep its Escape/Tab handlers. With native `showModal`, the topbar is inert while a dialog is open.
4. **Guarded sign-in (addendum A.1).** One guest-local check guards Welcome's **Already have a tree? Sign in.**, the D6 **Continue to sign in** and Welcome's **Create an account**. With nothing unsaved, sign-in opens as before. While Not saved, an explicit confirmation appears first: “This tab has changes that are not saved on this browser. Signing in now closes the guest tree and discards them; they are not moved to the account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first.”
   - **Create an account** uses the same check with its own accurate text: “This tab has changes that are not saved on this browser. Creating an account now closes the guest tree and discards them; they are not moved to the new account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first.” The Sign in and D6 texts, callbacks and log-in mode are unchanged.
   - **Cancel** changes nothing: no storage call, no view change.
   - **OK** is an informed discard, not a transfer. The stored guest tree is the last successfully saved one.
   - The guard clears only through the existing tracker rules: a later successful write of the same key, or a confirmed, successful reload.
   - It does not cover recovery callbacks, stored-session restoration, another tab signing in, or closing/refreshing the tab. Those are shared AuthGate/session behavior and stay unchanged.

## Data rules

- **One guest tree per browser.** It lives under `music-tree:v2:guest/` with the same logical keys as an account scope. There is no guest ID, no pointer key and no new storage format.
- **Guest only ever uses the guest scope.** It reads and writes only through the guest-scoped adapter, so it cannot reach account scopes or legacy (unprefixed) keys. Every place that touches stored data stays in the guest prefix: practice, history, creature positions, the repository's load cache, invalid-snapshot backups, exports and imports. Guest never renders, exports or adopts another context's data.
- **No backend.** Guest uses no `CloudGate`, cloud repository, Supabase data call, backend identity, upload or product activation. It also works when Supabase is not configured.
- **Signing in does not move guest data.** The guest tree is not transferred, merged or offered to the account; transfer is a later milestone (M3). An account loads only its own scope and cloud tree. Logging out returns to Welcome without any cached account content.
- **Backups (D7).** **Settings → Data & Backup** exports and imports with the existing validation and replace confirmation, inside the guest scope only. The backup format is unchanged, so a guest backup is an ordinary Music Tree backup file.
- **Neutral start (M1.2-R1, addendum A.2).** A genuinely new guest tree is named **Little Musician** (D2) instead of the shared default “Lucy”. The avatar keeps its default.
  - “New” means the guest load's own first read of the snapshot returned nothing (`absent`), and the loaded profile is still the untouched factory profile. `hasGuestData` and the Welcome label are never used as evidence.
  - A new tree whose first load was blocked after that load had already stored the factory snapshot (for example, by a thrown first positions read) stays new. On **Try again**, it is renamed only if the snapshot read returns exactly the bytes that blocked attempt wrote. A changed snapshot, or a tree that already existed before the first attempt, is never renamed, even if it is named Lucy. (Review 1, `createGuestRepositoryOpener`.)
  - Existing guest trees are never renamed. That includes one deliberately named Lucy, a custom name, an invalid stored value (which keeps the existing backup and Lucy defaults) and a load whose presence was unknown.
  - `createFreshState`, `localRepository`, account defaults, formats and IDs are unchanged. It is implemented in `src/guest/guestRepository.ts`.
  - If the initial writes fail, the neutral name exists only in memory, and Not saved is shown truthfully.
- **Failed-load barrier (M1.2-R1, addendum A.3).** If the guest load cannot read stored data, no editable App mounts. That covers a thrown snapshot read, a thrown first creature-positions read or a throwing repository construction. Instead a static screen shows “Your guest tree could not be opened” with **Try again** and **Back to Home**.
  - It has no editing, export, import, settings, lifecycle, fallback name or tree. Nothing is written, and the stored snapshot, positions and backups stay as they were.
  - **Try again** is explicit only (no timer, retry loop or listener). It builds a new repository. A readable load then shows the real stored tree, and confirmed absence initializes as above. Home and Continue never retry implicitly.
  - **Reload last saved** and **Reload latest** first check that both loaded keys are readable. If not, this tab's copy stays (the existing “could not be loaded” message, still exportable). If the reload's own read fails after that check, the session moves to the blocked screen and that repository is never shown, exported or written again.
  - The first load attempt is opened once, even under React StrictMode's double-invoked initializers.

## Failure states (plan §6.5)

| State | Trigger | Behavior |
| --- | --- | --- |
| Storage unavailable at start (D8) | Storage is absent, or the probe fails when a guest tree is opened: storage is blocked, refuses writes or reads back a different value | Welcome shows a `role="alert"` explanation and disables Start/Continue. No guest app mounts, so nothing can look saved. Sign-in and recovery still work. |
| Mid-session “Not saved” | A guest-scope write fails after start | The action shows the existing repository error. The persistent alert offers Export and Reload. It clears only when the failed key is saved, or after a confirmed, successful reload. Existing repository semantics are unchanged. |
| Isolation failure | `safeHold` on (or an account scope contradiction) | No Welcome and no guest or growth story entry. Accounts follow the M1.1 `BlockedScreen` behavior. This is distinct from D8. |
| Unreadable guest load (M1.2-R1) | The load's snapshot read, its first positions read or the repository construction throws | The blocked screen with **Try again** and **Back to Home** only. No App, export or write. Welcome shows **Continue my tree** without a Not saved alert. |

- **The entry probe** sets, reads and removes only `music-tree:v2:probe`. That key lies outside every context prefix, and the probe never leaves it behind when it succeeds. It runs only when the visitor opens a guest tree from Welcome (PO decision 2026-12-07, § 25 TDDDG). Welcome itself only reads whether a guest tree exists. (The Supabase SDK runs its own short write test, `lswt-…`, when its module loads.) Returning to an open session and the growth story never run it.
- **Another tab** changing this guest scope, or clearing all storage, pauses editing in this tab with “Music Tree changed in another tab”. Two actions are offered: **Reload latest** (after a confirmation) and **Export this tab's copy**, which exports this tab's in-memory tree. Changes in account scopes, legacy keys, the probe key and the Supabase session key are ignored. Pausing writes nothing and makes no copy, so repeated events cannot grow storage. The M1.1 account cross-tab behavior is unchanged.
- **Another tab signing in** switches this tab to that account, following the existing session behavior. The guest scope is left untouched.

## Guest data can be lost

- Guest progress exists only in this browser on this device.
- Clearing site data, private/incognito windows, browser storage limits or a different browser or device all mean the guest tree is not available.
- Anyone using the same browser profile can open it.
- Export a backup to keep a copy.
- Signing in to an account does not copy the guest tree into that account. Creating an account does not either: the new account starts in its own scope.

## Localization and accessibility

- The new strings exist in English, German and Simplified Chinese in `src/i18n/messages.ts`. TypeScript and a test check that every language has every string.
- The locale comes from the selector or the browser languages, falling back to English. It is kept in memory only; no locale key is stored.
- The new surfaces set `lang`. The rest of the app stays English until the full translation milestone (M6). Native-speaker review is still pending.
- Controls are native buttons, a select and a labelled nav. Focus is visible (3px outline). The Welcome keyboard order is language, primary, its **i** information control, **Create an account**, its **i**, (**Watch the Magic Unfold**,) sign-in (WELCOME-DEMO-REFINE-001 and the Welcome Page Refinement; a disabled primary is skipped, its **i** stays reachable). Opening either account entry moves no focus (unchanged; plan D2 option a). The scene is one labelled image with nothing focusable. The D6 warning takes focus, and **Stay** returns focus to the button that opened it.
- Save state uses `role="status"`; Not saved, storage unavailable, the pause message and the blocked message use `role="alert"`.
- Welcome uses one column below 900px and, from 900px, a grid with the tree near the middle and the words and the action group in a wider left column (`minmax(300px, 1.3fr) minmax(0, 520px) minmax(80px, 0.7fr)` since WELCOME-DEMO-REFINE-001, so the two actions fit side by side; the tree sits about 95px right of the page center at 1280px). Both widths were captured in a browser for that task (`.ai/workflow/tasks/MUSIC-TREE-WELCOME-DEMO-REFINE-001/visual/`). Touch targets are at least 44px, long words wrap and no fixed width exceeds 390px. Animations follow the existing reduced-motion rules.
- The new M1.2-R1 strings have DE/EN/ZH parity. The English text is the approved wording. The German and Chinese texts are provisional until native-speaker review (M6), and the story still starts in English. The confirmation's button labels come from the browser.
- **SVG namespacing:** `MusicTree` takes an optional `idPrefix`, with the same mechanism as the accepted M1.3-R1 plan §9.2. Welcome uses `welcome-scene-`. The live App tree, visible or hidden, stays the only unprefixed instance. Default markup is byte-identical; `index.css` uses `var(--mt-…, url(#…))` fallbacks.

## Verification

- `src/guest/GuestApp.test.tsx` runs the full entry chain with populated A, B, guest and legacy fixtures. It covers V21–V28, plus the M1.2 parts of V17 (recovery precedence) and V24.
- The other test files are:
  - `src/entry/WelcomeScreen.test.tsx` (V29);
  - `src/i18n/messages.test.ts`;
  - the probe tests in `src/storage/scopedStorage.test.ts`;
  - the hook precedence tests in `src/auth/AuthGate.test.tsx`.
- `src/storage/staticAccess.test.ts` (V18) now lists exact base-storage mutation sites: the two prefixed adapter writes, plus the probe's writes to its own key.
- **M1.2-R1:**
  - `src/guest/GuestHomeSafety.test.tsx` runs H1–H9, G1–G9, N1/N3/N5–N8, B1–B8, W6/P1 and two StrictMode cases through the real entry chain;
  - `src/guest/guestRepository.test.ts` covers N9 (observer and pin), N1–N6 and the barrier helpers;
  - `src/entry/WelcomeScreen.test.tsx` and `src/entry/WelcomeScene.test.tsx` cover W1–W5;
  - `src/components/tree/treeIdPrefix.test.tsx` covers S2.
  - The default-tree snapshots (S1) passed with no snapshot or assertion change.
  - The test results for this implementation are recorded in the task's `developer-result.json`.
- **Account entry** (`MUSIC-TREE-ACCOUNT-ENTRY-IMPL-001`, mocked Auth only):
  - `src/guest/GuestHomeSafety.test.tsx` S1–S4: Cancel keeps the same session, drafts, D6 warning, unsaved data and positions with no storage call; OK opens sign-up with guest bytes unchanged and nothing copied; Sign in and D6 keep their text and log-in mode; with nothing unsaved (also storage unavailable or a blocked load) no confirmation;
  - `src/guest/GuestApp.test.tsx`: sign-up with a returned session mounts only that account and logout returns to Welcome; the confirmation-required path; not configured; flags off and the safe hold show no control;
  - `src/entry/WelcomeScreen.test.tsx` W1–W3 (baseline markup without the prop, placement, keyboard order, static CSS) and `src/i18n/messages.test.ts` I1.
  - The new English strings are the plan's wording. The German and Chinese strings are provisional until native-speaker review (M6). The login card itself stays English-only.
  - Not captured: rendered layout, screenshots and a screen-reader walkthrough (no permission granted).
- **Not captured:** screenshots, rendered-layout measurements at 390px and 1280px, browser paint resolution of the namespaced SVG references, contrast measurements and a screen-reader walkthrough. The layout rules are checked statically from the CSS, and the visual quality of the winter Welcome is **unverified**. Visual and browser evidence needs separate PO permission.
- **Pending before any release:** the M1.1 release checks R1–R4 (see [local data isolation](local-data-isolation.md)) and a separately authorized guest enablement.
