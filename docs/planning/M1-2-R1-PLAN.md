# M1.2-R1 — Winter Welcome, Back to Home and neutral guest start: detailed technical plan

- **Task:** `MUSIC-TREE-M1-2-R1-001`, **planning only**. The instruction declares the planning risk as **Medium**. The later implementation is reassessed as **High** in §15.
- **Deliverable status:** this is Claude's technical plan. Nothing in it is implemented, tested or released. WORK reviews the plan independently and the PO accepts it. Implementation needs its own Task ID and a separate authorization.
- **Planner:** Claude (Claude Code), launched through the existing workflow (launch record `78181084-…`, handover of the same ID). No other agent was launched.

**Evidence labels:**

- **Verified:** read directly from files or command output in this session.
- **Agent-reported:** a statement in another agent's record that was not re-run here.
- **Unknown:** not available.
- **Proposed:** this plan's design, not yet executed.

---

## 1. Authority, baseline and alignment

### 1.1 Sources read in this session (Verified)

- **Project rules:** `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`.
- **Shared rules:** `C:/Users/viven/Desktop/AI Programmer/AGENTS.md`, plus the responsibility, planning-task and implementation-task sections of its `docs/WORKFLOW_CONTRACT.md`.
- **Task records:**
  - this task's `instruction.json`, `report.json`, `review-policy.json`, launch record and handover;
  - `docs/ai/ACTIVE_TASK.md`.
- **Accepted history:**
  - `completed.json` for M1.1, M1.2 and M1.3 (`how: completed`);
  - summaries of M1.1 review-2, M1.2 review-2 and M1.3 review-1 (all Accept; their test counts are agent-reported);
  - the **accepted sibling plan** `docs/planning/M1-3-R1-PLAN.md`, whose `MUSIC-TREE-M1-3-R1-001/completed.json` is dated 2026-11-28T21:31. Its review-2 recommends Accept, and its §9 and §11 bind this plan.
- **PO authority:**
  - `PO-ROADMAP-DECISIONS.md`, searched for D6/D8, guest and Lucy;
  - the visual reference `docs/planning/inputs/m1-2-r1/welcome-visual-reference.png`, viewed as an image.
- **Docs:** `docs/guest-mode.md`, plus the release checks in `docs/local-data-isolation.md`.
- **Code** (all context-ref sources, plus the components and tests they depend on):
  - entry and guest: `GuestEntry`, `GuestApp`, `GuestStatus`, `saveTracker`, `WelcomeScreen`, `entry.css`, `guest.css`;
  - shell, auth and repository: `App.tsx` (state, topbar and render), `AuthenticatedApp`, `AuthGate` (signed-out and login branches), `RepositoryProvider`, `localRepository` (fresh state, load, persist, `updateChildProfile`), `scopedStorage`, `featureFlags`, `messages.ts` and its key test;
  - tree, story and creatures: `MusicTreeStory`, `MusicTree`, `TreeSceneCompanions`, `TreeLeaves`, `MusicLeaf`, `TreeStructure`, `ParentRewardFruits`, `MusicFriends`, `CreatureIllustration`, `creatures.css`;
  - CSS and avatars: the `index.css` base, scene and reduced-motion rules, and `avatarOptions`;
  - tests: the `ChildPage` story wiring, the case lists of `GuestApp.test.tsx`, `WelcomeScreen.test.tsx` and `MusicTreeStory.test.tsx`, the `populatedContexts` fixture exports and `staticAccess.test.ts`.

### 1.2 Baseline (Verified, read-only)

- **Checkout:** root `C:/Users/viven/Desktop/Music Tree`, branch `dev/music-tree-auth-001`, HEAD `496bf515413033f2fe6a7e8f7b6229e80e00a43c`.
- **Working tree:** 52 porcelain entries, the same count recorded by the M1.3-R1 plan. They are modified tracked files plus untracked `src/entry/`, `src/guest/`, `src/storage/`, `src/i18n/`, `src/tutorial/`, docs and `.ai/`. **The accepted M1.1–M1.3 code is uncommitted, and much of it is untracked.** The checkpoint is metadata-only and cannot restore these bytes (see §14 and D1).
- `docs/planning/M1-2-R1-PLAN.md` did not exist before this session. This session's only writes are this file and this task's `developer-result.json`.
- **Agent-reported:** 857 tests in 70 files passing (`npm test -- --maxWorkers=2`), plus lint and build, from the M1.3 review. This task re-ran nothing (planning only).

### 1.3 What the correction supersedes and what stays binding

- **Superseded (PO-approved correction):**
  - the S01 card layout and its wording ("Grow a tree with every practice", "Start my tree — free", "Already have an account? Sign in");
  - the guest view switch that unmounts the session when the view changes.
- **Binding:**
  - M1.1 scopes, so legacy keys are never written;
  - the single bounded entry probe;
  - D6, D7 and D8, the Not saved tracker semantics and the cross-tab pause;
  - recovery and session precedence in `AuthGate`;
  - `safeHold`, with DEV-only `guestMode` and `tutorial`;
  - no backend, identity or transfer work;
  - `MusicTreeStory` content and behavior;
  - the accepted M1.3 tutorial until M1.3-R1 replaces it;
  - the M1.3-R1 §9 and §11 contracts.

### 1.4 Alignment outcome for the later implementation task

**ALIGNED**, with the PO decisions in §16 still to confirm: D1 (baseline preservation) and D2 (exact neutral name). The design reuses existing components, engines and the dictionary pattern. It adds no dependency, artwork, backend, schema or persistence system.

**Long-term alignment cannot be fully verified** beyond the approved M1/V1 authority. Production release policy, shared Curigrove identity and M6 localization completeness are outside the verified authority.

---

## 2. Current interfaces that drive the design (Verified)

| Area | Observation |
| --- | --- |
| Guest host | `GuestEntry` (`src/guest/GuestEntry.tsx:28-56`) holds `entry` (one `checkEntry()` probe per mount) and `view: 'welcome' \| 'guest' \| 'tutorial'`. The guest view returns its own keyed `<Suspense key="guest">`, so **returning to `welcome` unmounts `GuestApp`**, including its tracker, scope, repository, App form drafts and any unsaved in-memory edits. No Home action exists today. |
| Guest session | `GuestApp` (`GuestApp.tsx:29-35`) creates `tracker` and `scope` in `useState`, then a `RepositoryProvider storage={scope}`. `GuestSession` listens to `storage` events and sets `paused`. Its paused screen (`:77-89`) replaces App. App is rendered as `<App key={generation} guestPanel=…/>`. |
| Shell | `App({ guestPanel? })` (`App.tsx:44`). One shared `<header className="topbar">` (`:277-294`) is rendered above the Parent, Child and Teacher views. `guestPanel` appears only in the parent view (`:296`). The app starts the leaf-loss lifecycle (`:95`). |
| Sign-in path | `AuthGate` (`AuthGate.tsx:187-197`) renders `renderSignedOut(showLogin)` only while `!loginRequested`. `showLogin` therefore **unmounts `GuestEntry` and any guest session**. `LoginReturn` ("Back to start") remounts GuestEntry, which runs a new probe. Recovery (`:185`) replaces everything before the signed-out branch. |
| Welcome | `WelcomeScreen.tsx:19-51` renders one `.entry-card` containing: a language select, the headline and lead, a D8 alert, the primary button (`continueTree`/`startTree`), the optional M1.3 `onTutorial` block, the `entry-note` info box and the sign-in line. |
| Story | `MusicTreeStory({ onClose })` (`MusicTreeStory.tsx:57-126`) behaves as follows: <ul><li>it uses native `<dialog>` with `showModal()`, or the `open` attribute as fallback;</li><li>it installs a document-level Escape and Tab trap and a body scroll lock;</li><li>it focuses Close on open and restores the previously focused element in cleanup;</li><li>the effect depends on `onClose`, so **an unstable callback re-runs the open/focus effect**;</li><li>the story language starts at `'en'` regardless of the Welcome locale.</li></ul> `ChildPage` opens it from a "Story" button. |
| Tree renderer | `MusicTree` draws its own pale-blue winter scene inside one 400×460 SVG: the snowbanks, snow and music sparkles, `TreeSceneCompanions` (the avatar figure, plus the snow buddy and treble ornament from stage 2), the structure and the leaves. With no select handlers, **leaves, flowers and fruits are not focusable** (`TreeStructure.tsx:79-96`, `MusicLeaf.tsx:36`). Creatures are drawn separately by `MusicFriends` (repository-bound, draggable) as `<img>` files through `CreatureIllustration`. Those images contain no in-document IDs. |
| SVG IDs | `MusicTree.tsx:33-56` defines the fixed IDs `trunkCrystal`, `treeAura`, `leafGlow` and `memoryGlow`. `MusicLeaf` defines `leaf-gradient-${id}`. `src/index.css` has **14** `url(#…)` references (counted with `grep -c` this session). |
| Fresh state | `createFreshState` hard-codes `childProfile.displayName: 'Lucy'` (`localRepository.ts:70`). `load()` writes `freshState()` when the snapshot is absent (`:230`). An invalid snapshot is backed up and replaced by defaults with a warning (`:236-244`). Accounts and guests share this path. `updateChildProfile` mutates the state and then calls `persist()` (`:413`). |
| Name in UI | Uses of the name: <ul><li>`ChildPage.tsx:80`: "Welcome back" / `{displayName}’s Music Tree`;</li><li>`App.tsx:441`: `Current profile: {displayName}`;</li><li>`App.tsx:516`: `{displayName} has grown 5 more leaves…` and `{displayName}’s tree has reached N leaves…`;</li><li>the profile editor input in Settings.</li></ul> |
| Dictionary | `messages.ts` defines `en` and derives the type `Messages`. `de` and `zh` must have the same keys, checked by TypeScript and `messages.test.ts:17`. |
| Static guards | `staticAccess.test.ts` forbids module-level `createLocalRepository(` calls and global storage access outside `scopedStorage.ts`. |
| Platform | React 19.2 (the boolean `inert` prop is supported) and jsdom 30. A global `prefers-reduced-motion` rule (`index.css:2340-2347`) shortens every animation and transition. |

---

## 3. Design summary (Proposed)

1. **One preserved guest session per entry mount.** Once a guest tree is opened, `GuestEntry` keeps `GuestApp` mounted for the life of that entry. **Home** hides the session (`hidden` + `inert` on a wrapper) and shows Welcome. **Continue** reveals the same session instance. There is no remount, no new persistence and no recovery store.
2. **Back to Home** is one optional `App` prop rendered in the shared topbar, so the Parent, Child and Teacher views get it together. The guest paused screen gets its own Home button.
3. **The full-page winter Welcome** is built from `MusicTree` with explicit sample props, plus decorative `CreatureIllustration`s. It is lazy-loaded and has a CSS-only page extension of the same winter palette. It uses the approved English wording, and **"Discover the magic" opens the existing `MusicTreeStory`**.
4. **SVG isolation:** the optional `idPrefix` mechanism defined in the accepted M1.3-R1 plan §9.2. M1.2-R1 introduces it first, and M1.3-R1 reuses it unchanged.
5. **Neutral start:** a guest tree that did not exist when the session opened is renamed once to a neutral guest name before App mounts. Existing guest trees, including those named Lucy, and every account are untouched.

---

## 4. Navigation and session preservation

### 4.1 GuestEntry state (Proposed)

```ts
type View = 'welcome' | 'guest' | 'tutorial'
const [entry] = useState(checkEntry)                      // unchanged: one probe per mount
const [tracker] = useState(createSaveTracker)             // lifted from GuestApp (see 4.4)
const [sessionOpen, setSessionOpen] = useState(false)     // true once GuestApp has been mounted
const [view, setView] = useState<View>('welcome')
const homeOpener = useRef<HTMLElement | null>(null)
const scrollY = useRef(0)
```

**Render order:**

1. **The guest host,** when `sessionOpen && entry.available && entry.base`:

   ```tsx
   <div className="guest-session-host" hidden={view !== 'guest'} inert={view !== 'guest'} ref={hostRef} tabIndex={-1}>
     <Suspense key="guest" fallback={…loadingGuest…}>
       <GuestApp base={entry.base} tracker={tracker} locale={locale} onUseAccount={onShowLogin} onHome={goHome} />
     </Suspense>
   </div>
   ```

   - The host has **no CSS `display` rule**, so the `hidden` attribute is always effective.
   - The `Suspense` key and position are static, so React never remounts the session on view or locale changes.
2. **Welcome,** when `view === 'welcome'`, receives:
   - `guestExists={entry.guestExists || sessionOpen}`;
   - `saveFailed`, from `useSyncExternalStore(tracker.subscribe, tracker.get) === 'failed'`;
   - `onStart={continueOrStart}`;
   - `onTutorial` only when `tutorialEnabled && !sessionOpen` (§4.6).
3. **The tutorial,** when `view === 'tutorial' && tutorialEnabled`: unchanged M1.3 code. It is reachable only while no session is preserved.

**Actions:**

- `continueOrStart()`: if storage is unavailable, do nothing (the primary button is already disabled). Otherwise call `setSessionOpen(true)` and `setView('guest')`. The M1.3 `startRealTree` uses the same function.
- `goHome()`:
  1. If the host contains an open dialog (`hostRef.current?.querySelector('dialog[open]')`), return without acting. This is a fallback-only guard (§4.3).
  2. Store `homeOpener = document.activeElement` and `scrollY = window.scrollY`.
  3. Call `setView('welcome')`.

### 4.2 Why this preserves everything

All of the following stay **mounted and unchanged** while Welcome is shown, because the React subtree is only hidden:

- the tracker, including outstanding failures;
- the scope and repository, including in-memory state that never reached storage;
- App state: role, form drafts, settings state, the D6 confirmation, the developer preview;
- `MusicFriends` creature positions;
- the `generation` counter.

Background behavior keeps running exactly as it does while the session is visible:

- The cross-tab listener stays registered. A change in another tab while Home is shown sets `paused`, and **Continue** then reveals the paused screen.
- The leaf-loss lifecycle keeps running, and its writes and failures update the tracker. Welcome therefore stays accurate.
- Confirmed **Reload last saved** and **Reload latest** (with `discardBefore`), export and D7 import are untouched.

No probe re-runs and no storage is read or written by Home or Continue. **Welcome, Story and the illustrative scene read no repository and no storage.**

### 4.3 Keyboard, focus and dialogs

| Moment | Behavior |
| --- | --- |
| Back to Home | Welcome mounts and an effect focuses the Welcome `h1`. The `h1` has `tabIndex={-1}` and a focus style; focus moves there only when arriving from Home, never on the first load. |
| Continue | A host effect runs after `hidden`/`inert` are removed. It focuses `homeOpener` if that element is still connected and inside the host. If the session paused meanwhile, the old opener is gone, so it focuses the paused screen's `h1` (`tabIndex={-1}`). Otherwise it focuses the host wrapper. Then it restores `scrollY`. |
| Modal dialogs open (Parent Settings, Child Story, reward dialogs) | With native `showModal`, the topbar is inert, so Home cannot be activated. The user closes the dialog first (Close or Escape), and focus returns to its opener as today. The `dialog[open]` guard covers the fallback path without `showModal`. In that case Home does nothing, which prevents a hidden dialog from keeping its document-level Escape/Tab handlers active behind Welcome. |
| D6 inline warning open | No modal, so Home is allowed. The warning state is preserved and shown again after Continue. |
| Story opened from Welcome | `MusicTreeStory` manages its own modality, Escape and focus return to "Discover the magic". The hidden host is already `inert`. |

**Home never navigates through sign-up, login or any external Curigrove page.** It is a React state change inside `GuestEntry`.

### 4.4 Save state on Welcome; sign-in from Welcome

- **Tracker ownership:** the tracker moves from `GuestApp` to `GuestEntry`.
  - `saveTracker.ts` is a small module with no App code, so the entry bundle stays light.
  - `GuestApp` receives the tracker as a prop, and its scope still calls `tracker.record`.
  - The semantics are unchanged: per-key failures, `mark` and `discardBefore`.
- **Not saved on Welcome:** when `saveFailed` is true, Welcome shows a compact `role="alert"` directly above the primary action. It reuses `statusNotSaved` and `statusNotSavedHelp`, so Not saved is never hidden by the new style. The primary action then reads **Continue my tree**, and Export and Reload remain one click away in the session.
- **Sign-in with a preserved session:** "Already have a tree? Sign in." keeps the existing `onShowLogin`. As with today's D6 path, `AuthGate` unmounts `GuestEntry`, and the session ends.
  - **Saved progress is unaffected:** it stays in the guest scope, and Continue works after "Back to start".
  - **Unsaved in-memory edits** (only possible while Not saved is shown) are lost on that path, exactly as with D6 today.
  - The visible alert discloses this, and no new confirmation dialog is added (minimum scope). §16 R3 records this residual risk.

### 4.5 Paused and error surfaces

- `GuestSession`'s paused screen gains a **Back to Home** button in its existing `.guest-actions`, after Reload latest and Export.
- `reloadError` already renders inside the paused screen.
- Home from the paused screen leaves `paused` true. Continue therefore returns to the paused screen, and nothing is overwritten.

### 4.6 Coexistence with the accepted M1.3 tutorial

- **Legacy tutorial entry:** the M1.3 entry ("Try the interactive tutorial", the `onTutorial` prop) is kept, restyled as one compact tertiary control in Welcome's support area. It keeps `tutorialTryNote` through `aria-describedby`, shown as small text.
  - This preserves accepted M1.3 behavior until M1.3-R1 replaces it, which matches M1.3-R1 §11 item 3, first branch.
  - It is visually subordinate to "Discover the magic", so the page has no two competing Discover actions.
- **Hidden while a session is preserved:** the entry is offered only while `!sessionOpen`. The tutorial's `ChildPage` renders an unprefixed `MusicTree`, and a hidden live guest tree would then be a second unprefixed instance (§5). A page reload restores the entry.
  - This is a small, disclosed restriction on a DEV-only feature, and M1.3-R1 removes it (its overlay uses prefixed trees).
- **Room for M1.3-R1:** the Welcome support/navigation area reserves space for M1.3-R1's optional `onGrowthStory` control (§11).

---

## 5. SVG definition isolation (shared mechanism)

**The issue:** with a preserved hidden guest session, the live `MusicTree` (Parent or Child view) and the Welcome scene tree coexist in one document, with identical fixed IDs.

- `url(#trunkCrystal)` and the other references resolve to the **first** element with that ID in document order.
- The hidden session renders before Welcome, so the Welcome tree's trunk fill, aura, leaf glow and memory glow would resolve into a `display:none` subtree.
- Browsers may then fail to paint those paint servers and filters. Browser behavior is **to be confirmed with browser evidence**, but the duplicate IDs themselves are invalid HTML.
- This is the demonstrated shared-renderer compatibility issue that the instruction allows a minimal optional change for.

**The change:** exactly the accepted M1.3-R1 §9.2 mechanism, introduced here first.

- `MusicTree` gets the optional `idPrefix?: string`, default `''`. A non-empty prefix must match `^[a-z][a-z0-9-]*-$`; anything else throws, because all callers are internal.
- When the prefix is non-empty:
  - the four definition IDs and the inline `url(#…treeAura)` are prefixed;
  - the root `<svg>` gets `style={{ '--mt-trunk-fill': …, '--mt-memory-glow': …, '--mt-leaf-glow': … }}`;
  - `idPrefix` is threaded through `TreeLeaves` to every `MusicLeaf`, including the cluster singleton, as `${idPrefix}leaf-gradient-${id}`.
- `src/index.css`: each of the 14 values becomes `var(--mt-…, url(#…))`. Line 1428 becomes `filter: var(--mt-leaf-glow, url(#leafGlow)) drop-shadow(0 0 5px #ffffff)`.
- An empty prefix adds no attribute, and every CSS fallback equals today's value, so **default markup is byte-identical**.
- **The Welcome scene uses `idPrefix="welcome-scene-"`.** The live App tree stays the only unprefixed instance. That is the invariant M1.3-R1 §9.1 relies on.
- **Evidence:** `stageTwoRendering.test.tsx` (SHA-256 of the default markup at stages 1–5) and `treeRendering.integration.test.tsx` must pass **without snapshot or assertion updates**. jsdom does not resolve paint servers through custom properties, so paint correctness needs browser evidence (§13).

---

## 6. Full-page winter Welcome

### 6.1 Composition (Proposed; the reference image is a visual reference only)

The reference shows the existing app's tree panel at about stage 2:

- the pale-blue gradient, the snow and music sparkles;
- the central crystal tree, with the avatar figure and snow buddy at its foot;
- four music friends around the crown: the bird, the sprite, the chordling and the moth.

The Welcome reproduces this **from runtime components**, not from the PNG:

- **`WelcomeScene.tsx` (new, about 50 lines; lazy-loaded by WelcomeScreen).**
  - **Tree:** `<MusicTree treeState={SAMPLE_TREE} stage={2} idPrefix="welcome-scene-" />`, with no select handlers or `parentRewards`, so the tree is non-interactive. `SAMPLE_TREE` is a frozen module constant: `{ ...createInitialTreeState(), stage: 2, leafCount: <sample within stage-2 slots>, flowerCount: 2, fruitCount: 0, glowLevel: 2, creatureState: 'hidden' }`. It is explicit sample props: no repository, storage, profile or account data.
  - **Creatures:** four `<CreatureIllustration decorative idle creatureId=… />` in absolutely positioned slots, using percentages of the scene box. They reuse `creatures.css` and its idle animations, which the global reduced-motion rule already stops.
  - **Accessibility:** the scene wrapper is `role="img"` with `aria-label={t.welcomeSceneLabel}`. Its content is presentational, and nothing inside is focusable.
- **Page extension (CSS only, `entry.css`).**
  - `.entry-screen` becomes a full-viewport scene: `min-height: 100dvh`, the same gradient stops as `body` (`#dfeeff → #b8d4ff → #f5f0ff`) and a soft radial highlight behind the tree.
  - Two full-width bottom bands use the existing snowbank fills (`rgba(220,235,248,.42)` distant, `rgba(246,251,255,.78)` near). They are made with gradient layers whose top edge meets the tree SVG's own banks, so the landscape continues past the SVG edges.
  - Sparse snow dots are drawn with `radial-gradient` layers in the existing sparkle color.
  - No image file, no redrawn tree or creature, no font and no dependency.
- **Removed from Welcome:** the `.entry-card` box, the `♫` mark and the `entry-note` information box. Nothing in the Welcome markup becomes a card or registration form.

### 6.2 Content and order (approved wording)

DOM order equals reading and tab order at both widths:

1. **Top bar** (`<header>`): the "Music Tree" brand at the left (`lang="en"`, unchanged) and the language select at the right, with its label kept as visually hidden text.
2. **Intro** (`<div className="entry-intro">`):
   - `h1` "Let their love of music grow." (`tabIndex={-1}` for Home focus);
   - subtitle "Make everyday practice a little more magical.".
3. **Scene** (`WelcomeScene`; the fallback is an empty `aria-hidden` box of the same aspect ratio, so the layout does not shift).
4. **Actions** (`<div className="entry-actions">`):
   - the D8 alert when storage is unavailable, or the Not saved alert when the session has a failure;
   - the primary button: **"Grow my Music Tree"**, or **"Continue my tree"** when `guestExists || sessionOpen`. It is disabled when storage is unavailable, with `aria-describedby` set to the alert or the storage note;
   - the secondary **"Discover the magic"**, which opens `MusicTreeStory`;
   - support text "Free to start · No account needed.";
   - a compact storage note: the existing `localOnlyBody` ("…kept only in this browser on this device. Clearing browser data removes it. Nothing is sent to an account."). This is small text, not a box, and it claims no backup or durability;
   - the legacy M1.3 tutorial control, when present (§4.6);
   - the sign-in control: **"Already have a tree? Sign in."**, one link-styled native `<button>` whose accessible name is the full sentence.

**Story wiring:**

- `WelcomeScreen` holds `storyOpen` state.
- `const closeStory = useCallback(() => setStoryOpen(false), [])` gives `MusicTreeStory` a stable `onClose`, so tracker or locale re-renders never re-run its open/focus effect.
- The story is rendered as `{storyOpen && <MusicTreeStory onClose={closeStory} />}`.
- `MusicTreeStory` is not modified. Its content, its English start and its language buttons stay as they are.
- The story stays enabled when storage is unavailable.

### 6.3 Responsive layouts

| Width | Layout |
| --- | --- |
| **≥ 900 px (checked at 1280)** | A grid with columns `minmax(260px, 1fr) minmax(0, 560px) minmax(120px, 1fr)` and areas `"bar bar bar" / "intro scene ." / "actions scene ."`. The tree column is centered on the page. The intro and actions sit in the left negative space, vertically centered against the crown. They never overlap the scene box, and creature slots stay inside it. The top bar spans the full width, and the snowbanks run edge to edge behind everything. |
| **< 900 px (checked at 390)** | One column: bar → intro (centered text) → scene (`width: min(100%, 380px)`) → actions (full-width stacked buttons, 44 px minimum) → support → note → sign-in. |

**Rules for every width:**

- no fixed width above 390 px outside `min()`/`max()`, matching the existing static test;
- `overflow-wrap: anywhere`;
- `overflow-x: clip` already applies to `body`;
- text color `#16314a` on the pale gradient;
- the primary button keeps `#286358` with white text;
- focus ring `3px solid #286358`.

These rules are scoped to `.entry-screen` descendants, so account screens are not restyled.

---

## 7. Back to Home control

**App prop** (`App.tsx`, additive and optional):

```ts
type HomeNavigation = { label: string; onHome: () => void }
function App({ guestPanel, homeNavigation }: { guestPanel?: ReactNode; homeNavigation?: HomeNavigation } = {})
```

- **Rendering:** inside `<header className="topbar">`, before the title block: `{homeNavigation && <button type="button" className="app-home-button" onClick={homeNavigation.onHome}><span aria-hidden="true">← </span>{homeNavigation.label}</button>}`.
- **Scope:** one topbar serves the Parent, Child and Teacher views, so all three get the control. It is the first control in the topbar's tab order.
- **Accounts:** CloudApp does not pass the prop, so the account markup is unchanged.
- **Independence from M1.3-R1:** this prop and M1.3-R1's later `growthStoryLocale` are independent (M1.3-R1 §11 item 5).
- **Where the values come from:** `GuestSession` passes `homeNavigation={{ label: t.backToHome, onHome }}`, so App needs no i18n. Its style is `.app-home-button` in `guest.css`, which only guest code imports.
- **What Home is not:** Home means Music Tree Welcome inside this SPA. It is not an external Curigrove link and not registration.

---

## 8. Neutral initialization for genuinely new guest trees

### 8.1 Mechanism (Proposed; guest code only)

`GuestApp` builds its repository itself and hands it to the already supported `RepositoryProvider repository={…}` prop. `createFreshState`, `createLocalRepository`, `RepositoryProvider` and every account path stay unchanged.

```ts
const [isNewTree] = useState(() => !hasGuestData(base))      // read-only presence check, before construction
const [scope] = useState(() => createScopedStorage(base, GUEST, tracker.record))
const [repository] = useState(() => {
  const created = createLocalRepository(scope)               // unchanged load: writes fresh defaults when absent
  if (isNewTree && created.getLoadWarning() === null && created.getChildProfile().displayName === 'Lucy') {
    try { created.updateChildProfile({ displayName: NEUTRAL_GUEST_NAME, avatarId: created.getChildProfile().avatarId }) }
    catch { /* the in-memory name is neutral; the tracker already shows Not saved */ }
  }
  return created
})
```

**Why this is safe:**

- **The rename runs only for a tree that did not exist when this session opened.** All three conditions must hold:
  - there was no guest snapshot before construction;
  - the load raised no storage warning, so the load did not fail on a read error and an existing snapshot can never be overwritten;
  - the profile still has the factory value.
- **Existing guest trees are never renamed,** including a deliberately chosen "Lucy" and the fallback that replaces an invalid snapshot with defaults (`hasGuestData` is true there). There is no migration and no heuristic.
- **It runs before App's first render,** because the repository is created in `GuestApp`'s state initializer. App reads the profile once at mount, so it shows the neutral name without a flash of "Lucy".
- **Failure behavior:** two writes to the same snapshot key result (the fresh defaults, then the renamed snapshot). Under the per-key tracker, the final state reflects the latest write, so a failure is reported as Not saved and never as Saved. A failed first write still shows Not saved immediately, as the existing test checks.
- **Accounts are never affected.** `CloudApp` never reaches this code, and there is no shared default change.
- **Static guard:** `createLocalRepository(` runs inside a component state initializer, which `staticAccess.test.ts` allows.

**Rejected alternative:** an optional fresh-name parameter on `createLocalRepository`. It would make one write instead of two, but it changes a shared high-risk data module for a guest-only need.

### 8.2 Neutral name and how it reads (D2)

The recommendation is **`NEUTRAL_GUEST_NAME = 'Little Musician'`**: gender-neutral and not a real child's name. It is stored English data, like every other App string until M6.

| Location | Rendered |
| --- | --- |
| Child view banner (`ChildPage.tsx:80`) | "Welcome back" / "Little Musician’s Music Tree" |
| Reward reminder (`App.tsx:516`) | "Little Musician has grown 5 more leaves. …" / "Little Musician’s tree has reached 30 leaves. …" |
| Settings (`App.tsx:441`) | "Current profile: Little Musician"; the editor pre-fills it, so the family can rename at any time |

- **Other names considered:** "Your child" reads wrongly in the Child view ("Your child’s Music Tree" shown to the child). "My" breaks the possessive. The PO confirms the exact string (D2).
- **Avatar:** the default avatar (`ice_princess`) is kept, because no approved decision covers it. Changing it would be a separate PO choice.

---

## 9. Dictionary changes (`src/i18n/messages.ts`)

**Changed values for existing keys** (English approved verbatim):

| Key | EN (approved) | DE (provisional) | ZH (provisional) |
| --- | --- | --- | --- |
| `welcomeTitle` | Let their love of music grow. | Lass ihre Liebe zur Musik wachsen. | 让孩子对音乐的热爱生长。 |
| `welcomeLead` | Make everyday practice a little more magical. | Mach das tägliche Üben ein bisschen zauberhafter. | 让每天的练习多一点魔法。 |
| `startTree` | Grow my Music Tree | Meinen Musikbaum wachsen lassen | 种下我的音乐树 |
| `continueTree` | Continue my tree (unchanged) | unchanged | unchanged |

**New keys:**

| Key | EN | DE (provisional) | ZH (provisional) |
| --- | --- | --- | --- |
| `discoverMagic` | Discover the magic | Entdecke den Zauber | 发现其中的魔法 |
| `welcomeSupport` | Free to start · No account needed. | Kostenlos starten · Kein Konto nötig. | 免费开始 · 无需账号。 |
| `welcomeSignIn` | Already have a tree? Sign in. | Schon einen Baum? Anmelden. | 已经有一棵树了？登录。 |
| `backToHome` | Back to Home | Zurück zur Startseite | 返回首页 |
| `welcomeSceneLabel` | A Music Tree with music friends in a snowy garden | Ein Musikbaum mit Musikfreunden in einem verschneiten Garten | 雪中花园里的音乐树和音乐小伙伴 |

**Retired keys:**

- `signInPrompt` and `signIn` become unused once Welcome uses `welcomeSignIn` (Verified: `WelcomeScreen.tsx` is their only consumer).
- `localOnlyTitle` is no longer rendered.

They are removed in all three languages, and the key test continues to enforce parity.

`welcomeSceneLabel` is necessary alt text, not product copy. The DE and ZH texts are **provisional and pending native-speaker review** under M6, as the existing guest strings are. The App remains English apart from the new surfaces.

---

## 10. File-level plan (later implementation; nothing is changed now)

| # | File | Change | Interface impact |
| --- | --- | --- | --- |
| 1 | `src/guest/GuestEntry.tsx` | `sessionOpen`, hidden/inert host, lifted tracker, `goHome` with dialog guard, focus/scroll restore, `continueOrStart`, `saveFailed` subscription, tutorial entry only while `!sessionOpen` | Internal; `GuestEntryProps` and `LoginReturn` unchanged |
| 2 | `src/guest/GuestApp.tsx` | Props gain `tracker` and `onHome`; it builds its repository with neutral initialization (§8); `GuestSession` passes `homeNavigation`; the paused screen gets Back to Home and `h1 tabIndex={-1}` | Internal default export; its only caller is GuestEntry |
| 3 | `src/guest/guest.css` | `.app-home-button` and `.guest-session-host` (no `display` rule) | Guest-only |
| 4 | `src/App.tsx` | Optional `homeNavigation` prop and one topbar button | **Additive optional prop**; omitted means unchanged markup |
| 5 | `src/entry/WelcomeScreen.tsx` | Full-page composition (§6.2), story state, new props `saveFailed?: boolean`, Home-arrival focus prop `focusHeading?: boolean`, lazy `WelcomeScene` | Props: `onTutorial` kept; `saveFailed` and `focusHeading` additive |
| 6 | `src/entry/WelcomeScene.tsx` (new) | Sample-prop tree with `idPrefix` and decorative creatures | — |
| 7 | `src/entry/entry.css` | Winter page, grid areas, responsive rules, compact alerts, text-button sign-in; `.entry-card` rules removed | Scoped to `.entry-screen` and `.entry-return` |
| 8 | `src/i18n/messages.ts` | §9 | Typed dictionary |
| 9 | `src/components/tree/MusicTree.tsx` | Optional `idPrefix` (§5) | **Additive**; default byte-identical |
| 10 | `src/components/tree/TreeLeaves.tsx`, `MusicLeaf.tsx` | Thread `idPrefix` | Additive; default byte-identical |
| 11 | `src/index.css` | 14 `url(#…)` values become `var(--mt-…, url(#…))` | Computed values unchanged for unprefixed trees |
| 12 | Tests (§12) | `WelcomeScreen.test.tsx` (updated), `GuestApp.test.tsx` (extended), new `src/components/tree/treeIdPrefix.test.tsx`, `messages.test.ts` (unchanged unless key lists are asserted) | — |
| 13 | `docs/guest-mode.md`; `docs/tutorial.md` (one note on the compact Welcome entry) | Behavior, wording, Home, neutral start, evidence status | — |

**Justification for items 9–11** (outside the instruction's expected area): the duplicate-ID issue in §5 is a direct consequence of the preservation requirement. The mechanism is already accepted in M1.3-R1 §9.2, so introducing it here avoids two designs.

**Not changed:**

- `localRepository.ts`, `createFreshState`, `RepositoryProvider` and `scopedStorage.ts`;
- `AuthGate`, `AuthenticatedApp`, `CloudApp`, `CloudGate` and sync;
- `MusicTreeStory`, `ChildPage`, `MusicFriends`, `TreeSceneCompanions` and `TreeStructure`;
- domain engines, artwork, `featureFlags.ts` values, package and build files.

---

## 11. Coordination with M1.3-R1 (accepted plan)

- **Sequence:** serial. M1.2-R1 is implemented, reviewed and accepted first. Shared files: `App.tsx`, `GuestEntry.tsx`, `GuestApp.tsx`, `WelcomeScreen.tsx`, `entry.css`, `messages.ts`, `MusicTree.tsx`/`TreeLeaves.tsx`/`MusicLeaf.tsx`, `index.css`, `docs/guest-mode.md` and `docs/tutorial.md`.
- **What this plan provides for M1.3-R1's §11 contract:**
  - "Discover the magic" → `MusicTreeStory`, unchanged (item 1);
  - a compact support area with room for one discreet `onGrowthStory` control (item 2);
  - the legacy `onTutorial` kept in compact form, for M1.3-R1 to replace (item 3);
  - Welcome/Home/preservation logic that M1.3-R1 only extends with its `growthStoryOpen` flag (item 4);
  - independent optional App props (item 5);
  - the shared `idPrefix` mechanism, with Welcome prefixed and the live App tree unprefixed (item 6).
- **Overlay compatibility:** the M1.3-R1 overlay marks the other `body` children `inert`. That covers Welcome and the hidden session host without changing their markup. The host's own `inert` stays as it is, because the overlay only removes attributes it added.
- **Stop:** if the implementation finds a conflict with this contract, it returns to WORK and the PO.

---

## 12. Tests (Proposed; none executed)

**Fixtures:** `populatedContexts.ts`:

- `seedContext` for A, B and G;
- `seedLegacy` for L-A and L-pos;
- `createRecordingStorage`, `createMemoryCloud`;
- the mocked auth and flags already used by `GuestApp.test.tsx`;
- synthetic sentinels only, with no private or live data.

| ID | Trace | Assertion |
| --- | --- | --- |
| **H1** | Parent → Home → Continue | After practice-form edits, a saved practice, an open D6 warning and a selected role, Continue shows the same role, field values, D6 state and records. `createLocalRepository` was called exactly once. The probe key was written once per entry mount. |
| **H2** | Child → Home → Continue | Creature position after a keyboard move, the child view and the tree state are unchanged. No new repository. |
| **H3** | Teacher → Home → Continue | Same, for the Teacher view. |
| **H4** | Failed save is preserved | A failed snapshot write is injected (recording storage). Then: Not saved is shown → Home shows the Welcome Not saved alert and "Continue my tree" → Continue shows the in-memory edit still present and Not saved still shown → Export contains the unsaved edit → a successful same-key write clears it, as in existing V25 semantics. |
| **H5** | Paused while on Home | On Home, a guest-scope `storage` event arrives → Continue shows the paused screen → its Back to Home returns to Welcome → Continue shows the paused screen again. No write, and storage size does not grow (existing V23 rules). |
| **H6** | Ordinary persistence | Practice → Home → unmount (refresh) → new mount → "Continue my tree" → the record is loaded from the guest scope. |
| **H7** | Focus | Home focuses the Welcome `h1`. Continue focuses the original Back to Home button. After a pause, focus goes to the paused `h1`. Tab order at Welcome is language → primary → Discover → (tutorial) → sign-in. |
| **H8** | Dialog guard | With Parent Settings open in the fallback path (`showModal` stubbed absent), Home does nothing. After Close, Home works. |
| **H9** | No duplicate IDs | With the session preserved and Welcome shown, every `[id]` in the document is unique, and the Welcome SVG IDs carry `welcome-scene-`. |
| **N1** | New guest is neutral | Empty guest scope → Grow my Music Tree → the stored snapshot's `childProfile.displayName === 'Little Musician'` (per D2). The Child banner reads "Little Musician’s Music Tree", and the reminder text interpolates correctly. |
| **N2** | Existing "Lucy" unchanged | A seeded guest snapshot with a Lucy profile and history, after Continue, keeps the byte-identical profile and no extra write occurs before user action. |
| **N3** | Custom guest name unchanged | The seeded G sentinel name is unchanged. |
| **N4** | Invalid snapshot | The existing fallback keeps "Lucy" defaults plus the warning, with no rename. |
| **N5** | Accounts untouched | A/B signed in with populated profiles and histories → profiles, histories, positions, caches and backups are byte-identical before and after guest use with neutral initialization. `createFreshState()` still returns Lucy. |
| **W1** | Wording | Exact EN strings. The primary label is correct for new, existing and session-open states. |
| **W2** | Story | Discover opens the `MusicTreeStory` dialog with the existing English title and text. Escape and Close return focus to Discover. A tracker update while the story is open does not re-run its effect (Close keeps focus). |
| **W3** | Isolation of Welcome | Rendering Welcome and Story, and switching language, performs **no storage reads or writes** beyond the one probe. There is no `createLocalRepository`, no cloud or Supabase data call, and no `fetch`. |
| **W4** | D8 | Storage unavailable: the alert is visible, the primary is disabled, Discover and sign-in work, and no session can mount. |
| **W5** | Static layout | The existing `entry.css`/`guest.css` static rules keep 44 px targets, wrapping and the 390 px fixed-width limit. A new rule checks that `.guest-session-host` has no `display` declaration. |
| **W6** | Legacy tutorial | With the flag on: the compact entry appears without a session, is absent once a session is preserved, and "Start/Continue my real tree" still opens the guest path. |
| **S1** | SVG defaults | The `stageTwoRendering` and `treeRendering.integration` snapshots pass unmodified. |
| **S2** | Prefix | Prefixed definitions, inline references and custom properties stay local to the instance. An invalid prefix throws. A fixed `index.css` text check confirms 14 `var(--mt-…, url(#…))` and no bare `url(#…)` left for those three IDs. |
| **P1** | Precedence and flags | Existing V17, V22 and V26–V28 stay green: recovery replaces a preserved session, as with any guest use. Flags off give exactly the M1.1 entry. `safeHold` shows no Welcome. Account App markup has no Home button. |

### 12.1 Commands at implementation acceptance (not run now)

```text
npx vitest run src/guest src/entry src/components/child/MusicTreeStory.test.tsx src/i18n src/storage
npx vitest run src/components/tree src/domain/stageTwoRendering.test.tsx src/data/treeRendering.integration.test.tsx
npx vitest run src/auth src/cloud src/data/contextIsolation.integration.test.tsx src/tutorial
npm test -- --maxWorkers=2        # baseline last observed 857/70 (agent-reported); parallel timing issues disclosed
npm run lint
npm run build                     # production build keeps guestMode/tutorial off (featureFlags unchanged)
git diff --check -- <changed tracked files>
```

`git diff --check` does not cover untracked files such as `src/entry/` and `src/guest/`. Their whitespace is checked with a read-only scan of the changed untracked paths. No staging is done.

---

## 13. Visual, accessibility and motion evidence (later; needs separate PO permission)

Source inspection and jsdom **cannot** prove rendering. The implementation task plans the following evidence and claims none of it without a separately authorized browser session or a PO-performed manual check:

- **At 390×844 and 1280×800, Welcome:**
  - a coherent full-page winter landscape with snowbanks continuous past the tree;
  - the original tree and four creatures recognizable;
  - the approved wording;
  - no control overlaps the tree;
  - no horizontal scroll (`scrollWidth <= innerWidth`);
  - the primary label correct in the new and continue states.
- **At both widths, flows:** Story, sign-in, start and continue work; Back to Home works from Parent, Child, Teacher and paused.
- **Paint resolution:** the Welcome tree's trunk gradient and glow filters paint correctly while a hidden session exists. This is the browser check for §5.
- **Accessibility and motion:**
  - a keyboard-only pass and visible focus;
  - contrast of headline, subtitle, support and alert text against the gradient (target WCAG AA 4.5:1);
  - reduced motion stops snow, sparkle and creature animation.

---

## 14. Checkpoints, sequence and rollback (later implementation)

| Checkpoint | Content | Exit evidence |
| --- | --- | --- |
| **C1 Baseline and interfaces** | Resolve D1 (byte preservation of the uncommitted accepted M1.1–M1.3 code). Record branch, HEAD and dirty state. Re-run the baseline suite. Introduce `idPrefix` (§5) | Baseline counts recorded; S1/S2 pass with no snapshot change |
| **C2 Navigation and preservation** | GuestEntry host, Home/Continue, tracker lift, App prop, paused Home, guest.css | H1–H9, P1 |
| **C3 Welcome composition** | WelcomeScene, WelcomeScreen, entry.css, dictionary | W1–W6 |
| **C4 Neutral initialization** | GuestApp repository construction (§8), after D2 | N1–N5 |
| **C5 Evidence and handover** | Docs, full regression, lint, build, diff hygiene; visual evidence only if authorized | §12.1 outputs; §13 marked pending or captured |

**Stop conditions:**

- any change needed in `localRepository`, `AuthGate`, `CloudGate` or `CloudApp`;
- a default `MusicTree` snapshot change;
- a write from Welcome, Story or Home;
- any rename of an existing tree;
- a conflict with M1.3-R1 §11;
- any material deviation from the approved wording or storyboard.

**Rollback:**

- `guestMode` remains DEV-only, so production is unaffected.
- Reverting the files restores the M1.2 Welcome and view switch. That needs the D1 byte-preservation baseline, because the accepted code is untracked.
- **No guest data is deleted or migrated.** A neutral-named guest tree is ordinary valid data whose name the family can edit. The `idPrefix` change is inert when unused.

**Effort:** about 4–6 engineer-days plus review.

---

## 15. Risk assessment

- **Planning task:** Medium (declared).
- **Later implementation: High** under the project policy. It changes guest persistent-data initialization, which writes a child profile, and the preservation of unsaved child practice data in the guest session. Both fall under *persistent user data / child data protection*. An independent cross-model (ChatGPT Work) review is therefore required before acceptance.
- **WORK** should confirm this classification when it authorizes the implementation task.

---

## 16. Risks, decisions and open items

**Decisions (PO):**

- **D1 — Baseline preservation before implementation.** The accepted M1.1–M1.3 code is uncommitted or untracked, and checkpoints are metadata-only. Before C1, the PO authorizes a preservation method (for example a commit on this branch, or a byte copy outside the repo). Claude does not commit without explicit authorization.
- **D2 — Neutral guest name.** The recommendation is "Little Musician" (§8.2). The avatar stays unchanged unless the PO decides otherwise.

**Settled by approved scope (not PO choices):**

- the wording;
- Story wiring;
- Home semantics;
- no transfer;
- DEV-only flags;
- reuse of the `idPrefix` mechanism.

**Risks:**

- **R1 — Hidden session cost.** App, its lifecycle and listeners keep running while Welcome shows. This is the same work as when the session is visible. Accepted, because preservation requires it.
- **R2 — Browser paint resolution of `var(--mt-…)` paint servers.** Mitigated by unprefixed fallbacks. Needs browser evidence (§13).
- **R3 — Sign-in from Welcome during Not saved.** As with today's D6 path, `AuthGate` unmounts the session and unsaved in-memory edits are lost. They are disclosed by the visible alert. A confirmation step would be a scope expansion for WORK and the PO.
- **R4 — Legacy tutorial entry hidden while a session is preserved** (§4.6). This is a DEV-only restriction until M1.3-R1.
- **R5 — Provisional DE/ZH strings.** Native review is pending (M6). The story language still starts in English.
- **R6 — Two writes on new-guest start** (§8.1). Accurate tracker outcome; no data risk.
- **R7 — Bundle size.** `WelcomeScene` is lazy-loaded, so the account bundle does not gain the tree renderer at first paint. The build output is checked at C5.
- **R8 — Parallel test timing.** Known flakiness at default concurrency; acceptance uses `--maxWorkers=2`.

**Unknown:** rendered layout, paint, contrast and screen-reader behavior (no browser evidence was authorized), and the production release policy.

---

## 17. Handover

- **Approved task and scope:** planning only. Two files were written: this plan and `.ai/workflow/tasks/MUSIC-TREE-M1-2-R1-001/developer-result.json`.
- **Agents:** the developer is Claude. No other agent or reviewer was launched.
- **Tests:** none run (planning only). The baseline is agent-reported as 857/70.
- **Not updated:** `docs/ai/ACTIVE_TASK.md`, which is outside this task's write scope.
- **Next action:** WORK independently reviews this plan, and the PO decides D1 and D2 and accepts or returns the plan. Implementation then needs a new Task ID with separate authorization, and the High implementation risk requires cross-model review.
