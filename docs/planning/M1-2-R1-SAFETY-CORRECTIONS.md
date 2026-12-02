# M1.2-R1 — Safety corrections addendum (guarded sign-in, confirmed-absence initialization, failed-load barrier)

- **Task:** `MUSIC-TREE-M1-2-R1-REVISION-001`, **planning only**, cycle 2 (rework of WORK review-1 of this task). Declared planning risk: **Medium**. The later implementation stays **High** (persistent child data), so an independent cross-model Work review is required before its acceptance.
- **Status:** Claude's proposed correction. Nothing here is implemented, tested, reviewed or accepted. WORK reviews this addendum independently; the PO accepts it or returns it. Implementation needs a new Task ID and separate authorization.
- **Relationship to the original plan:** `docs/planning/M1-2-R1-PLAN.md` is immutable and unchanged (SHA-256 `8ec013ed…f896`, identical to the hash recorded in both reviews). This addendum **replaces only**:
  - **§4.4** (in full; its first two bullets are restated unchanged in A.1);
  - **§8.1** (in full, by A.2 and A.3);
  - test **N1–N5** of §12 (replaced by N1–N9 below), and **adds G1–G9 and B1–B8** to §12; H1–H9, W, S and P tests stay as written;
  - risks **R3** and **R6** of §16;
  - the C2/C4 exit evidence of §14, only as far as it names the replaced tests.

  Everything else in the original plan — the winter Welcome design, approved wording and reference, Home/Continue preservation, the separate Story/tutorial contract, `idPrefix`, D1/D2 and the M1.3-R1 coordination — stays binding as written.
- **Accidental acceptance:** the predecessor's `report.json`/`completed.json` record acceptance. The PO has stated that acceptance was accidental. Those records are preserved as historical facts and not edited; they are **not** consent to the R3 data-loss exception or the §8.1 rename claim, and they do not authorize implementation. This addendum withdraws both.

**Evidence labels:** **Verified** (read directly this session), **Agent-reported** (another agent's record, not re-run), **Unknown**, **Proposed** (not executed).

### Cycle 2 changes (review-1 of this task, Request Changes, one P1)

- **Finding (agent-reported by WORK, consistent with source read here):** after the repository's first snapshot read throws, `load()` returns fresh defaults in memory. The cycle-1 design blocked the rename but still mounted the editable App against that fallback. WORK reproduced in memory that a later ordinary `updateChildProfile` persisted the fallback and reduced stored `practiceRecords` from 1 to 0. That is confirmed data loss. Cycle 1 wrongly framed it as a pre-existing risk for a PO choice (R-P/D4) and wrongly concluded there was no blocker.
- **Correction:** new **A.3 failed-load barrier**. An unreadable load never reaches App. A guest-local blocked screen offers Try again and Back to Home only, with no editing, export or fallback tree. It also covers the same fallback inside a mid-session **Reload** (verified: `reload()` calls the same `load()`, `localRepository.ts:349-355`) and an unreadable creature-positions read.
- **Updated:** A.2 (the observer now also counts read failures), the case table, N4/N5 (now B tests), new B1–B8, §3 files, stop conditions, R-P (resolved for guests; D4 withdrawn) and the blocker conclusion. A.1 (sign-in guard) and the confirmed-absence rule are kept as designed and as passed by review-1.

---

## 1. Baseline and findings (Verified, read-only)

- **Root and Git:** `C:/Users/viven/Desktop/Music Tree`, branch `dev/music-tree-auth-001`, HEAD `496bf515413033f2fe6a7e8f7b6229e80e00a43c`. `git status --porcelain` shows 52 entries, the count recorded by the original plan and both reviews. The accepted M1.1–M1.3 code is still uncommitted/untracked; checkpoints are metadata-only (original D1 still open).
- **Records read:** this task's `instruction.json`, `report.json`, `review-policy.json`, `review-1.json`, `rework-1.json`, launch record and handover; `docs/ai/ACTIVE_TASK.md`; the predecessor's `instruction.json`, `developer-result.json`, `review-1.json` (Request Changes, two P1), `report.json` (`accepted`) and `completed.json`; `MUSIC-TREE-M1-3-R1-001/completed.json` (`how: completed`).
- **Rules read:** `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, `C:/Users/viven/Desktop/AI Programmer/AGENTS.md` and the responsibility/planning/implementation/safeguard sections of its `docs/WORKFLOW_CONTRACT.md`. No nested rule files apply to the touched paths.
- **Code read:** `GuestEntry.tsx`, `GuestApp.tsx`, `GuestStatus.tsx`, `saveTracker.ts`, `WelcomeScreen.tsx`, `scopedStorage.ts`, `RepositoryProvider.tsx`, `localRepository.ts` (load, positions load, persist, CAS reads, reload, profile), `leafPunishmentLifecycle.ts` (start/check), `AuthGate.tsx` (signed-out/login branches), `App.tsx` (lifecycle effect, load-warning notice), `cloud/BlockedScreen.tsx` (existing static blocked pattern), `messages.ts` (guest keys), `staticAccess.test.ts`, the V25 cases of `GuestApp.test.tsx` and `createRecordingStorage` in `populatedContexts.ts`. `M1-3-R1-PLAN.md` adds no sign-in path or naming rule (searched).

### 1.1 Finding 1 — unguarded sign-in during Not saved (predecessor review-1 P1 #1)

- `AuthGate.tsx:43,194-195` (and the not-configured branch at `:182-183`): `showLogin` sets `loginRequested`, after which the signed-out subtree is no longer rendered, so `GuestEntry`, `GuestApp`, the repository and every unsaved in-memory edit are unmounted.
- Original §4.4 wires Welcome's "Already have a tree? Sign in." directly to `onShowLogin` while a preserved session may hold Not saved changes, and treats the Not saved alert as disclosure.
- `statusNotSavedHelp` (`messages.ts:29`) says "Your latest changes exist only in this tab. Export them now, or reload the last saved progress." It says nothing about sign-in discarding them, so it is **not discard consent**.
- The existing D6 path (`GuestStatus.tsx:46-57` → `onUseAccount` → `onShowLogin`) has the same gap: its warning (`useAccountWarning`) only says the guest tree is not moved to the account.

### 1.2 Finding 2 — absence not confirmed before rename (predecessor review-1 P1 #2)

- `hasGuestData` (`scopedStorage.ts:88-94`) returns `false` both when the snapshot is absent and when `getItem` throws.
- `createLocalRepository`'s `load()` (`localRepository.ts:226-246`) then reads the snapshot again. If that second read succeeds, it parses the existing tree and leaves `getLoadWarning()` `null`.
- So all three original §8.1 conditions can hold for an **existing** guest named Lucy, and the rename would overwrite it. Predecessor review-1 reproduced this with the real helpers in synthetic memory. That reproduction is **evidence of the defect only**, not proof that the fix below works.
- **Also verified:** on the present path `load()` always re-writes the migrated snapshot (`:235`). The original N2 claim "no extra write occurs before user action" is therefore wrong and is corrected in N2 below.

### 1.3 Finding 3 — editable fallback after an unreadable load (this task's review-1 P1)

- `load()`'s read catch (`localRepository.ts:229`) sets the storage warning and returns `freshState()` **without writing**. The stored snapshot, positions and backups are untouched at that moment.
- `loadCreaturePositions()` (`:248-256`) also catches a thrown read and returns `{}`.
- App's mount effect starts the leaf-punishment lifecycle (`App.tsx:95`). Its activation write is blocked by the CAS check (`:293`) because `storedSnapshot` is unknown. That is agent-reported by WORK and consistent with the source read here. **Every other ordinary write path calls `persist()`** (`:265-270`), which writes the whole in-memory fallback over the stored tree. WORK reproduced this with `updateChildProfile`.
- `reload()` (`:349-355`) calls the same `load()` and `loadCreaturePositions()`. A thrown read during a confirmed reload therefore silently swaps the tab's state for the fallback, does not throw, and the existing `reloadSaved` would then remount App on it.
- **Conclusion:** the fallback tree must never become editable in the guest session. This is achievable entirely in guest code (A.3), so **no shared-module change and no blocker** is needed.

---

## A.1 Replacement for §4.4 — Save state on Welcome; guarded sign-in (Proposed; unchanged from cycle 1)

**Retained unchanged from the original §4.4:**

- **Tracker ownership:** the tracker moves from `GuestApp` to `GuestEntry`. `GuestApp` receives it as a prop, and its scope still calls `tracker.record`. Semantics are unchanged: per-key failures, `mark`, `discardBefore`.
- **Not saved on Welcome:** when the tracker state is `failed`, Welcome shows the compact `role="alert"` above the primary action with `statusNotSaved` and `statusNotSavedHelp`. The primary action reads **Continue my tree**.

**Replaced — sign-in while a session holds Not saved changes:**

One guest-local function in `GuestEntry` guards every guest-initiated sign-in:

```ts
// GuestEntry: the only place guest code asks AuthGate to show the login form.
const requestSignIn = () => {
  // Nothing unsaved: ordinary sign-in, exactly as today.
  if (tracker.get() !== 'failed') { onShowLogin(); return }
  // Not saved: an explicit, accurate discard choice. Cancel changes nothing.
  if (window.confirm(t.signInDiscardConfirm)) onShowLogin()
}
```

- **Wired to both guest transition callbacks:**
  1. Welcome's `onSignIn` ("Already have a tree? Sign in."), the route this milestone newly exposes while a session is preserved;
  2. `GuestApp`'s `onUseAccount`, which the D6 "Continue to sign in" button calls. The D6 warning (`useAccountTitle`/`useAccountWarning`, "Stay in guest mode") is unchanged and still comes first. The discard confirmation appears only after "Continue to sign in" and only while Not saved.
- **Cancel:** returns without any state change. No storage read or write, no tracker call, no view change. The repository, tracker, App state, creature positions, an open D6 warning and the current view (Welcome or the session) all stay as they were. Export stays reachable: in the session it is the existing "Export current progress" button next to the Not saved alert; from Welcome it is one **Continue my tree** away.
- **Proceed (OK):** calls `onShowLogin`. `AuthGate` unmounts the guest session, so this tab's unsaved changes are discarded, exactly as the confirmation says. The guard itself writes nothing, so storage holds the last successfully saved guest snapshot. "Back to start" remounts `GuestEntry` with a new probe, and Continue loads that saved tree.
- **When the guard clears:** only through existing tracker semantics: a later successful write of the **same** key that failed, or a confirmed, successful **Reload last saved** (`discardBefore`). A successful write of another key does not clear it (`saveTracker.ts:1-10`).
- **Why `window.confirm`:** it is the existing pattern for the other destructive guest choice (`reloadConfirm`, `GuestApp.tsx:59`), it adds no component, style or layout decision, and the existing tests already stub it. Browsers label its buttons in their own language; the text below refers to "Cancel" generically.
- **New dictionary key** `signInDiscardConfirm` (EN proposed for PO confirmation, D3; DE/ZH provisional under M6, like the other guest strings):

  | Locale | Text |
  | --- | --- |
  | EN | This tab has changes that are not saved on this browser. Signing in now closes the guest tree and discards them; they are not moved to the account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first. |
  | DE | Dieser Tab enthält Änderungen, die in diesem Browser nicht gespeichert sind. Wenn du dich jetzt anmeldest, wird der Gast-Baum geschlossen und diese Änderungen gehen verloren; sie werden nicht in das Konto übertragen. Dein zuletzt gespeicherter Gast-Fortschritt bleibt in diesem Browser. Wähle Abbrechen, um sie zu behalten und zuerst zu exportieren. |
  | ZH | 此标签页中有尚未保存在此浏览器中的更改。现在登录会关闭访客树并丢弃这些更改，它们不会转移到账户。你上次保存的访客进度会保留在此浏览器中。选择“取消”可保留这些更改，并先将其导出。 |

- **Not guarded, and unchanged:** recovery callbacks and stored-session restoration (AuthGate precedence, P1), another tab signing in (existing V22 case), `LoginReturn`, the tutorial and its `onStartRealTree`, and page refresh/close. These are not guest-initiated sign-in requests, or they belong to shared AuthGate/session behavior that this task must not change (see R3′).
- **Blocked session (A.3):** no write ever happened, so the tracker is not `failed` and sign-in proceeds without the confirmation (B7).
- **No transfer, no draft store:** the guard never copies, saves, uploads or merges guest data, and adds no persistence, flag or recovery system.

---

## A.2 Replacement for §8.1 — Read observation and confirmed-absence initialization (Proposed; guest code only)

**Read observer.** `GuestApp` wraps the existing guest scope in a small pass-through adapter before handing it to `createLocalRepository`. The adapter:

- classifies the snapshot as `'present' | 'absent' | 'unknown'` from **the repository's own first read of the snapshot key** (the read `load()` uses to choose between fresh defaults and the stored tree);
- records whether the first read of the **positions** key threw;
- counts every thrown read of either key, so a later fallback inside `reload()` is detectable (A.3).

There is no separate pre-read, and `hasGuestData`'s boolean is never used as evidence of absence.

```ts
type Presence = 'present' | 'absent' | 'unknown'
const LOADED_KEYS = [STORAGE_KEY, CREATURE_POSITIONS_STORAGE_KEY]   // imported constants; localRepository unchanged

// Guest-local. Delegates every call to the guest scope unchanged (so the
// tracker still records every write) and only observes read outcomes.
function observeReads(scope: ScopedStorage) {
  let snapshot: Presence = 'unknown'
  let positionsReadFailed = false
  const seen = new Set<string>()
  let failures = 0
  const storage: StorageLike = {
    getItem: (key) => {
      if (!LOADED_KEYS.includes(key)) return scope.getItem(key)
      const first = !seen.has(key)
      seen.add(key)
      try {
        const value = scope.getItem(key)
        if (first && key === STORAGE_KEY) snapshot = value === null ? 'absent' : 'present'
        return value
      } catch (error) {
        failures += 1                                 // first snapshot read failing leaves 'unknown'
        if (first && key === CREATURE_POSITIONS_STORAGE_KEY) positionsReadFailed = true
        throw error                                   // propagates unchanged into load()'s existing catch
      }
    },
    setItem: (key, value) => scope.setItem(key, value),
    removeItem: (key) => scope.removeItem(key),
  }
  return { storage, snapshot: () => snapshot, positionsReadFailed: () => positionsReadFailed, failures: () => failures }
}
```

**Confirmed-absence rule (unchanged from cycle 1):**

- **Only `'absent'` initializes.** `'absent'` means the read that made `load()` create fresh defaults returned `null` without throwing: positive confirmation, from the same read, that no snapshot existed. `'present'` (any non-null value, valid or invalid) and `'unknown'` never rename.
- **Unknown stays unknown.** Within one load attempt, later reads are never classified, and a later successful read is never treated as proof of earlier absence. A new attempt exists only through an explicit **Try again** (A.3), and that attempt's own load read classifies itself. If it returns `null`, the scope really holds no snapshot at that moment, so initializing it overwrites nothing.
- **No time-of-check gap.** The classification is the load's own read, so another tab cannot create a tree between the check and the load.
- **Initial-write failure on confirmed absence still renames in memory.** No existing data can be affected, and the per-key tracker reports the outcome accurately (table below).
- **Unchanged:** `hasGuestData`, `scopedStorage.ts`, `createFreshState` (still `Lucy`), `createLocalRepository`, `RepositoryProvider`, stored formats, account paths and profiles. No migration, persistence flag, schema field or blanket rename. `entry.guestExists` from `checkEntry` stays a Welcome **label only** (Grow vs Continue) and is never passed to initialization.
- **Coupling, pinned by test:** the observer relies on `load()` reading `STORAGE_KEY` first and `loadCreaturePositions()` reading the positions key at construction and in `reload()` (Verified, `localRepository.ts:228,250,355`). N9 pins this. If a later `localRepository` change breaks it, that is a stop condition, not a reason to edit `localRepository`.
- **Static guard:** `createLocalRepository(` stays inside a function called from a component state initializer or event handler, and no global storage identifier is referenced (`staticAccess.test.ts` V18 unchanged).

---

## A.3 Failed-load barrier (Proposed; new in cycle 2; guest code only)

**Rule:** a guest repository whose load could not read stored data is **never provided to App, never exported and never written through**. The session shows a static blocked screen until an explicit, successful **Try again** produces a new repository from a readable load.

### A.3.1 Opening the repository

```ts
type Opened =
  | { kind: 'ready'; id: number; repository: LocalRepository; reads: ReturnType<typeof observeReads> }
  | { kind: 'blocked'; id: number }

let attempts = 0   // per GuestApp instance (held in a ref in the component)
function openGuestRepository(scope: ScopedStorage): Opened {
  const id = ++attempts
  const reads = observeReads(scope)
  let created: LocalRepository
  try { created = createLocalRepository(reads.storage) }
  catch { return { kind: 'blocked', id } }               // e.g. an existing LeafPunishmentDataError: nothing mounted
  // Unreadable snapshot or positions: drop the fallback instance. It holds only
  // in-memory defaults, registered no timer or listener, and wrote nothing.
  if (reads.snapshot() === 'unknown' || reads.positionsReadFailed()) return { kind: 'blocked', id }
  const profile = created.getChildProfile()
  if (reads.snapshot() === 'absent' && profile.id === 'child_001' && profile.displayName === 'Lucy') {
    try { created.updateChildProfile({ displayName: NEUTRAL_GUEST_NAME, avatarId: profile.avatarId }) }
    catch { /* write failed: neutral in memory; the tracker shows Not saved */ }
  }
  return { kind: 'ready', id, repository: created, reads }
}
```

`GuestApp`:

```tsx
const [opened, setOpened] = useState(() => openGuestRepository(scope))
const retry = () => setOpened(openGuestRepository(scope))   // explicit user action only; never automatic
if (opened.kind === 'blocked') return <GuestLoadBlocked locale={locale} onRetry={retry} onHome={onHome} />
return <RepositoryProvider key={opened.id} repository={opened.repository}>
  <GuestSession … reads={opened.reads} onLoadBlocked={() => setOpened({ kind: 'blocked', id: opened.id })} />
</RepositoryProvider>
```

- **Nothing editable mounts while blocked.** The App and its leaf-punishment lifecycle (`App.tsx:95`) do not mount, and no `GuestPanel`, Export, import, settings or form is rendered. Focus, visibility, timer and `storage` events therefore reach no repository code. The `GuestSession` cross-tab listener is not registered either, and there is nothing to pause.
- **Construction writes nothing in the blocked cases** (Verified from source; agent-reported by WORK in memory): a thrown snapshot read returns defaults without a write (`:229`), and a thrown positions read returns `{}` (`:252-254`). A present snapshot with a thrown **positions** read has already been re-written with its own migrated content (`:235`) before the positions read. That is the existing non-destructive migration write of the stored tree's own data, not fallback data (B2 asserts the snapshot's content is unchanged).
- **Try again** builds a new observer and repository. It is never automatic: no timer, retry loop or listener. If the read succeeds, the real tree mounts normally: `present` keeps the stored name, history and positions; `absent` initializes as A.2. If it fails again, the screen stays blocked and still nothing is written. `RepositoryProvider` is keyed by attempt so each mount uses its own repository.
- **Home** calls the existing `onHome` (original §4.1). Welcome shows **Continue my tree**, and Continue returns to the same blocked screen. Nothing is retried implicitly.

### A.3.2 The same fallback during a mid-session reload

`GuestSession.reloadSaved` (used by **Reload last saved** and the paused **Reload latest**) gains two guest-local checks around the existing `repository.reload()`:

```ts
if (!window.confirm(t.reloadConfirm)) return false
const mark = tracker.mark()
// 1. Pre-check: both loaded keys readable now. Otherwise keep this tab's copy (existing reloadFailed path).
try { scope.getItem(STORAGE_KEY); scope.getItem(CREATURE_POSITIONS_STORAGE_KEY) }
catch { setReloadError(t.reloadFailed); return false }
const failuresBefore = reads.failures()
try { repository.reload() } catch { setReloadError(t.reloadFailed); return false }   // unchanged
// 2. The reload's own read failed after the pre-check: the repository now holds fallback defaults.
if (reads.failures() > failuresBefore) {
  tracker.discardBefore(mark)   // the user confirmed replacing this tab's copy; that copy no longer exists
  onLoadBlocked()               // this repository is never shown, exported or written again
  return false
}
// … existing success path (discardBefore, setReloadError(''), generation + 1)
```

- **Persistent unreadability** (the common case) is caught by the pre-check, before `reload()` touches state. The tab's copy stays in memory and exportable, with the existing, accurate `reloadFailed` text ("This tab's copy is unchanged; export it to keep it.").
- **A transient failure between the pre-check and `reload()`'s own read** is caught by the failure count. The user had already confirmed replacing the tab's copy, so its loss matches that confirmed choice. The stored data is untouched (`load()` does not write on a read failure), and the session moves to the blocked screen instead of remounting App on defaults.
- The pre-check reads go to `scope` directly, not through the observer, so they are not counted.

### A.3.3 Blocked screen (existing styles; three new strings)

`GuestLoadBlocked` mirrors the existing paused screen's markup and classes (`guest-screen`, `guest-card`, `guest-actions`, `guest-primary`; `GuestApp.tsx:77-89`). It follows the static intent of `cloud/BlockedScreen.tsx`, but offers retry and Home because guest data has no account copy:

```tsx
<main className="guest-screen" lang={LANG_ATTRIBUTE[locale]}>
  <section className="guest-card" aria-labelledby="guest-load-blocked-title">
    <h1 id="guest-load-blocked-title" tabIndex={-1}>{t.loadBlockedTitle}</h1>
    <p role="alert">{t.loadBlockedBody}</p>
    <div className="guest-actions">
      <button type="button" className="guest-primary" onClick={onRetry}>{t.retryLoad}</button>
      <button type="button" onClick={onHome}>{t.backToHome}</button>
    </div>
  </section>
</main>
```

- **Focus:** when the screen first appears, and on Continue while blocked (extending original §4.3's paused rule), focus goes to its `h1`. After a failed Try again, focus stays on Try again.
- **No Export and no tree content:** there is nothing loaded to export, and the fallback defaults are never presented as the user's tree.
- **Strings** (EN proposed under D3; DE/ZH provisional, M6). The body is cause-neutral, so it stays accurate for a read failure and for a construction throw. No existing key is accurate: `reloadFailed` refers to a tab copy that does not exist here, and `storageUnavailable` describes the D8 probe failure.

  | Key | EN | DE (provisional) | ZH (provisional) |
  | --- | --- | --- | --- |
  | `loadBlockedTitle` | Your guest tree could not be opened | Dein Gast-Baum konnte nicht geöffnet werden | 无法打开你的访客树 |
  | `loadBlockedBody` | Music Tree could not load the saved guest tree on this browser, so it is not shown and nothing was changed. Try again, or go back to Home. | Music Tree konnte den gespeicherten Gast-Baum in diesem Browser nicht laden. Er wird daher nicht angezeigt, und nichts wurde geändert. Versuche es erneut oder kehre zur Startseite zurück. | Music Tree 无法在此浏览器中加载已保存的访客树，因此不会显示它，也没有做任何更改。请重试，或返回首页。 |
  | `retryLoad` | Try again | Erneut versuchen | 重试 |

### A.3.4 What is read, stored and displayed in each case

Failed reads and failed writes are distinct:

| Case | Observation | Existing `load()` behavior | Rename | Stored after construction | Displayed |
| --- | --- | --- | --- | --- | --- |
| Empty guest scope, writes succeed | absent | writes fresh defaults | yes | snapshot with `NEUTRAL_GUEST_NAME` (two writes of the same key) | neutral name; Saved |
| Empty scope, **write fails** (defaults and rename) | absent | defaults in memory; storage warning | yes, in memory only | no snapshot | neutral name; **Not saved** alert with Export/Reload; parent "Saved data notice" with the existing storage-unavailable text |
| Empty scope, defaults write fails, rename write succeeds | absent | storage warning | yes | neutral snapshot | Saved (same key succeeded later); the existing load notice still shows, because `loadWarning` is sticky (existing behavior) |
| Existing valid tree (Lucy, custom name, history) | present | parses, re-writes the migrated snapshot | **no** | same content | stored name and history |
| Invalid stored value | present | backs up the raw value, writes Lucy defaults, warning | **no** | backup key + defaults (existing fallback) | Lucy; existing "could not be loaded" notice |
| The load's snapshot **read throws** | unknown | defaults in memory, warning, **no write** | **no** | **nothing written** | **blocked screen** (A.3); no App, no export |
| Snapshot present, **positions read throws** | present + positions failed | snapshot migrated re-write; positions `{}` in memory | **no** | snapshot content unchanged; positions key untouched | **blocked screen** |
| Repository construction throws (e.g. existing punishment data error) | — | throws | **no** | as far as the existing load got; no guest write after it | **blocked screen** |
| Entry presence read (`hasGuestData`) throws, load read succeeds (predecessor counterexample) | present | parses the existing tree | **no** | same content | stored name; Welcome had shown "Grow my Music Tree" (label only, R9) |
| Mid-session reload: pre-check read throws | — | `reload()` not called | — | nothing | session stays; existing `reloadFailed`; tab copy exportable |
| Mid-session reload: `reload()`'s own read throws | failures + 1 | state replaced by defaults in memory, no write | **no** | **nothing written** | **blocked screen**; the confirmed-discarded tab copy is gone, stored data intact |

**Rejected alternatives:** a tri-state `hasGuestData` or a read-failure flag in `scopedStorage.ts`/`localRepository.ts` (edits frozen shared modules); a read-only App mode (App has no such mode, and adding one changes shared UI); automatic retry or polling (hidden storage activity and no explicit user choice); exporting the fallback (presents defaults as the user's tree).

---

## 2. Test additions and replacements (Proposed; none executed)

**Fixtures:** existing `createRecordingStorage` (its `getItem` is already a `vi.fn`, so a test can throw once or N times for one physical key with `mockImplementation`), `seedContext`/`populatedSnapshot`, sentinels, `positionsJson`, `guestPrefix`, the existing `window.confirm` spy, Vitest fake timers and the mocked auth/flags of `GuestApp.test.tsx`. Synthetic data only; no fixture file change is expected.

### 2.1 Guarded sign-in (added to §12; checkpoint C2; unchanged from cycle 1 except G9)

| ID | Trace | Assertion |
| --- | --- | --- |
| **G1** | Failed write → Home → Sign in → **Cancel** | After a saved start, snapshot writes fail; a practice, a reward and a creature move are made; Not saved shows. Home → Welcome shows the Not saved alert → "Already have a tree? Sign in." → `confirm` returns false. Then: `confirm` was called once with exactly `signInDiscardConfirm`; the login form was not shown; Welcome is still shown; no storage call happened during the guard (recording-storage call counts unchanged); Continue → the unsaved practice/reward are in the repository and UI, the position is unchanged, Not saved is still shown, `createLocalRepository` was called once. |
| **G2** | Deliberate continue | Same setup → Sign in → `confirm` true → login form shown, guest session unmounted. The stored guest snapshot equals the last successfully saved value byte for byte (the unsaved edit is absent, as the confirmation says). Back to start → Continue → the last saved tree loads; account scopes and legacy keys unchanged; no backend call. |
| **G3** | Export stays reachable | After G1's cancel: Continue → "Export current progress" → the download contains the unsaved edits; the tracker is still `failed`, so Sign in still asks. |
| **G4** | Same-key save clears the guard | Snapshot write fails → storage recovers → a later snapshot save → Saved → Home → Sign in → `confirm` not called; login shown. |
| **G5** | Unrelated successful write does not clear it | Snapshot write fails → a successful positions write → still Not saved → Sign in → `confirm` called (cancel → unchanged as G1). Converse: a failed positions write followed by successful snapshot writes still asks. |
| **G6** | D6 compatibility | Not saved → "Use an account instead" → the D6 warning shows unchanged text → "Continue to sign in" → `confirm` called; cancel → the D6 warning, panel, Export and Reload are still there and data is intact; confirm → login shown. With no failure, D6 → "Continue to sign in" shows login with `confirm` never called (existing V22 assertions unchanged). |
| **G7** | Ordinary sign-in unchanged | No session; a saved session; and storage unavailable (D8): Welcome Sign in → login shown immediately, `confirm` never called. |
| **G8** | Confirmed reload discards the guard | Not saved → confirmed, successful "Reload last saved" → Sign in → `confirm` not called. |
| **G9** | Paused session and precedence | Not saved, then a guest-scope `storage` event pauses the session → paused Back to Home → Sign in → `confirm` called; cancel → Continue shows the paused screen, no write. Recovery and stored-session precedence (V17, V22 other-tab, V26–V28) stay green with no guard. |

### 2.2 Neutral initialization (replaces N1–N5; checkpoint C4)

| ID | Trace | Assertion |
| --- | --- | --- |
| **N1** | Confirmed empty scope | Empty guest scope → Grow my Music Tree → stored `childProfile.displayName === NEUTRAL_GUEST_NAME` (D2); Child banner and reminder text interpolate it; Saved shown. |
| **N2** | Existing valid Lucy | Seeded guest snapshot named Lucy with practice history, rewards and a positions key → Continue → `childProfile`, history and rewards deep-equal the seed, positions key byte-identical. The only construction write is the existing migrated snapshot re-write (corrects original N2). |
| **N3** | Predecessor counterexample | Seeded valid Lucy snapshot; `getItem` throws **once** for the guest snapshot key during `checkEntry`'s `hasGuestData` → Welcome shows "Grow my Music Tree" → start → the load read succeeds → name stays Lucy, history intact, no `updateChildProfile` write. |
| **N4** | Custom name and positions | Seeded G sentinel profile, history and positions → unchanged after Continue and after Home/Continue. |
| **N5** | Invalid stored value | An unparsable guest snapshot → `present` → existing backup + Lucy defaults + warning; no rename; App mounts (invalid data is not a read failure). |
| **N6** | Write failures on confirmed absence | Empty scope with guest writes failing → neutral name in memory, Not saved alert, no snapshot stored, never Saved. Variant: only the first snapshot write fails → the rename write succeeds → Saved and a neutral snapshot stored. |
| **N7** | Retry confirms absence | Empty scope; the first load read throws → blocked → Try again with reads working → `absent` → neutral initialization exactly as N1. |
| **N8** | Accounts untouched | Original N5, unchanged: A/B profiles, histories, positions, caches and backups byte-identical before and after guest use; `createFreshState()` still returns Lucy. |
| **N9** | Observer unit test | `observeReads`: `null` → absent; a value (valid or not) → present; a throw → unknown, counted and rethrown; only the first `STORAGE_KEY` read is classified; a first positions throw sets `positionsReadFailed`; other keys and all writes pass through to the scope, so the tracker records them. A pin test asserts that constructing a real repository through the observer performs its first `STORAGE_KEY` read before any write, and reads the positions key once. |

### 2.3 Failed-load barrier (new; checkpoint C4)

Common seed for B1–B6: a guest snapshot with a custom sentinel name, one practice record and a parent reward; a positions key (`positionsJson('G')`); and one `music-tree:mvp:v1:invalid:<ts>` backup key. `before = base.keysWithPrefix(guestPrefix())`, and guest write calls are counted on `setItem`/`removeItem`.

| ID | Trace | Assertion |
| --- | --- | --- |
| **B1** | Entry chain: failed load → mount → events → attempted editing | Welcome (entry read succeeds: **Continue my tree**) → Continue with `getItem` throwing for the guest snapshot key during `load()` → the blocked screen shows `loadBlockedTitle`/`loadBlockedBody`, and its `h1` has focus. **No** `.topbar`, `GuestPanel`, Export/import, settings, practice form, textbox, spinbutton or tree is in the document, and neither the sentinel name nor "Lucy" is rendered. Then dispatch `focus`, `visibilitychange` and a guest-scope `storage` event, and advance fake timers by 48 h. Attempted editing: no edit control exists to activate, and keyboard Tab cycles only through Try again and Back to Home. **Zero guest `setItem`/`removeItem` calls**; `base.keysWithPrefix(guestPrefix())` deep-equals `before` (snapshot, positions and backup byte-identical). |
| **B2** | Positions read fails | The snapshot read succeeds, and the first positions read throws → blocked screen; the positions key and backup are byte-identical; the snapshot parses to content deep-equal to the seed (only the existing migrated re-write occurred); no other guest write. |
| **B3** | Retry still failing | From B1, Try again while reads still throw → still blocked, focus on Try again, zero guest writes, data byte-identical. No automatic retry: with fake timers advanced and no click, `getItem` call counts do not grow. |
| **B4** | Successful retry loads the original tree | From B1, the reads recover → Try again → App mounts with the original sentinel name, practice record, reward and creature position. **No rename** (`present`), no `updateChildProfile`; the snapshot content deep-equals the seed; the positions and backup keys are byte-identical. `createLocalRepository` was called twice (the blocked instance was dropped). |
| **B5** | Home and Continue while blocked | From B1: Back to Home → Welcome shows **Continue my tree** without a Not saved alert → Continue → the same blocked screen with focus on its `h1`; `getItem` was not called again (no implicit retry); zero writes. Welcome Sign in → login shown without `confirm` (tracker not failed). |
| **B6** | Mid-session reload race | A normal session; after an unsaved edit (Not saved) the user confirms **Reload last saved**; the pre-check reads succeed, then `reload()`'s snapshot read throws → blocked screen; no App; zero guest writes during and after; data byte-identical to what was stored; Try again (reads OK) → the stored tree loads. |
| **B7** | Reload pre-check fails | As B6, but the pre-check read throws → the existing `reloadFailed` alert; App stays mounted with the unsaved edit; Export contains it; the tracker is still `failed`; zero additional writes. The paused **Reload latest** path behaves the same. |
| **B8** | Construction throws | A seeded snapshot whose leaf-punishment ledger fails validation, so `load()` rethrows `LeafPunishmentDataError` (`localRepository.ts:238`, `leafPunishmentLedger.ts:43`) → blocked screen, no App, no guest write, stored bytes unchanged. Today's behavior for this case in the guest session is Unknown (no existing test was found). |

---

## 3. Minimum affected files for the later implementation

| File | Change for this addendum |
| --- | --- |
| `src/guest/GuestEntry.tsx` | `requestSignIn` guard; pass it as Welcome `onSignIn` and GuestApp `onUseAccount`; Continue focus on the blocked `h1` (tracker lift already in original §4.4) |
| `src/guest/GuestApp.tsx` | `observeReads`, `openGuestRepository`, the blocked/ready state with keyed `RepositoryProvider repository={…}`, `GuestLoadBlocked`, `reloadSaved` pre-check and failure check |
| `src/i18n/messages.ts` | `signInDiscardConfirm`, `loadBlockedTitle`, `loadBlockedBody`, `retryLoad` in EN/DE/ZH (the key parity test enforces all three) |
| `src/guest/GuestApp.test.tsx` | G1–G9, N1–N9, B1–B8 (or a sibling guest test file) |

**Not changed by this addendum:** `GuestStatus.tsx`, `saveTracker.ts`, `guest.css` (existing classes reused), `WelcomeScreen.tsx` beyond the original plan, `App.tsx` beyond the original plan's optional Home prop, `AuthGate.tsx`, auth/session/recovery code, `CloudGate`/`CloudApp`/`BlockedScreen`/cloud sync, `localRepository.ts`, `leafPunishmentLifecycle.ts`, `RepositoryProvider.tsx`, `scopedStorage.ts`, domain rules, account profiles, fixtures, dependencies and build files. No new framework or dependency.

**Blocker assessment:** none. Every requirement of the review is met in guest code by not mounting App on an unreadable load. No shared-module change is needed, so no expanded scope is requested.

---

## 4. Checkpoints, stop conditions and rollback

**This planning task:** K1 baseline and the three findings re-verified from source (§1); K2 guarded-transition design (A.1); K3 initialization and failed-load barrier design (A.2, A.3); K4 test/acceptance trace (§2) and handover (§7).

**Later implementation** (inside the original C1–C5; C1/D1 byte preservation must be re-checked first, and source/default safety re-verified against the then-current files):

- **C2** additionally implements A.1; exit evidence adds G1–G9.
- **C4** implements A.2 and A.3 instead of original §8.1; exit evidence is N1–N9 and B1–B8.

**Stop conditions (added to original §14):**

- any need to change `AuthGate`, auth/session/recovery, cloud, `localRepository`, `leafPunishmentLifecycle`, `scopedStorage` or account defaults;
- a guard or blocked screen that would write, copy, export or transfer guest data;
- any rename when the observation is not `absent`;
- App mounting, or any guest write, while a load attempt is blocked;
- the observer's pin test (N9) failing because `load()` or `reload()` read order changed;
- a requirement for automatic retry or a new draft/recovery store.

Each returns to WORK and the PO.

**Rollback:** all changes are guest-local and behind the DEV-only `guestMode` flag. Reverting `GuestEntry.tsx`/`GuestApp.tsx`/`messages.ts` removes them (needs the D1 byte baseline, because these files are untracked). No data is migrated or deleted. A neutral-named tree is ordinary editable data, and the blocked screen writes nothing.

---

## 5. Later verification (not run for this addendum)

```text
npx vitest run src/guest src/entry src/storage src/i18n
npx vitest run src/auth src/cloud src/data/contextIsolation.integration.test.tsx src/data/leafPunishmentApp.test.tsx src/tutorial
npm test -- --maxWorkers=2     # full suite at implementation acceptance
npm run lint
npm run build
git diff --check -- <changed tracked files>   # plus a read-only whitespace scan of changed untracked files
```

The **857 tests / 70 files** figure is **historical evidence** from the M1.3 review on the unchanged baseline. The cycle-2 developer-result records a focused run of the **existing, unchanged** guest/storage tests as baseline evidence. Neither result is evidence for the proposed code, which does not exist yet. This task ran no application, fixture experiment, browser or live check.

---

## 6. Risks and decisions (replaces R3 and R6; other risks unchanged)

- **R3′ — Sign-in during Not saved (replaces R3).** The data-loss exception is **withdrawn**. Guest-initiated sign-in while Not saved requires an explicit, accurate discard confirmation; cancel preserves everything. **Residual (outside this task's authority):** sign-ins or recovery triggered outside guest code (another tab's sign-in, a recovery callback) and closing/refreshing the tab still end the session without a guest prompt. Changing that needs shared AuthGate/session work, which is excluded.
- **R6′ — New-guest start writes (replaces R6).** Two writes of the snapshot key happen **only on confirmed absence**; the tracker reports the final outcome per key. The reproduced existing-tree rename can no longer occur.
- **R-P′ — Unreadable load (replaces cycle-1 R-P; D4 withdrawn).** For the guest session, A.3 removes the reproduced overwrite: the fallback tree is never mounted, exported or written, including after a reload. **Residual:**
  - invalid (unparsable) positions still fall back to `{}`, and a later creature move overwrites them. This is existing invalid-data behavior, not a read failure; the snapshot's invalid path keeps its existing backup;
  - account contexts share `localRepository`'s fallback but use the separate cloud path, which this task does not assess or change;
  - in the B6 race, the tab's unsaved copy is lost only after the user confirmed replacing it.
- **R9 — Welcome label after a thrown entry read.** `checkEntry` may show "Grow my Music Tree" for an existing tree when its read throws. Label only; initialization never uses it (N3).
- **R10 — Confirmation dialog and blocked screen.** `window.confirm` button labels come from the browser; the DE/ZH text is provisional (M6). Rendered and screen-reader behavior is Unknown until separately authorized evidence (original §13).
- **R11 — Observer coupling.** A.2/A.3 depend on which keys `load()`/`reload()` read and in which order. This is pinned by N9 and is a stop condition if it changes.

**Decisions:**

- **D1, D2:** unchanged from the original plan, still open.
- **D3 (PO):** confirm the English text of `signInDiscardConfirm` (A.1) and of `loadBlockedTitle`/`loadBlockedBody`/`retryLoad` (A.3.3), or provide replacements with the same meaning.
- **D4:** withdrawn. The failed-load overwrite is now prevented in scope, not left for a PO choice.

**Alignment:** within the approved M1.2-R1 objective (preserve all guest progress, neutral start without touching accounts). No welcome redesign, product scope, account architecture or transfer is added. The blocked screen is a necessary preservation surface using existing styles. **Long-term alignment cannot be fully verified** beyond the approved M1/V1 authority.

---

## 7. Handover

- **Written (cycle 2):** this file and `.ai/workflow/tasks/MUSIC-TREE-M1-2-R1-REVISION-001/developer-result.json` only. `docs/ai/ACTIVE_TASK.md`, the original plans, review records and all accepted records are unchanged.
- **Agents:** developer Claude (launch `9b48352b-…`, rework via console). No other agent or reviewer was launched.
- **Tests:** see the cycle-2 developer-result (document checks and a focused baseline run of existing tests only).
- **Next:** WORK independently reviews this addendum; the PO decides D1–D3 and accepts or returns it. Implementation of M1.2-R1 (before M1.3-R1) needs a new Task ID and separate authorization; it remains High risk with cross-model review.
