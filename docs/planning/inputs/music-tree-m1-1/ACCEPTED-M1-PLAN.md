# M1 — Simplified technical plan: account/mode isolation, Guest Mode, isolated tutorial

- Planning task: `CURIGROVE-UX-001-PLAN-REVISION-001` (developer cycle 2). Parent milestone: M1 / `CURIGROVE-UX-001`. Risk: **High**. M1.1 is **P0 security work**.
- **Cycle 2 correction (review-1 [P1]):**
  - The scoped owner-contradiction check now runs **before** any repository, sync controller or cloud adapter is constructed (§4.4 #1, #5, #6, #8, #11).
  - A contradiction renders a dedicated static `BlockedScreen` with no repository, content access, export, import, retry or hydration. Ordinary trusted cloud errors keep their existing export and retry.
  - V07 is extended accordingly.
  - R2 and the authorization note for the rollout procedure are tightened (§3.3).
  - The architecture is otherwise unchanged.
- Author: Claude Code. This is a planning document only. Status: **PROPOSED — awaiting independent WORK review (manual OpenAI/WORK cross-model path) and PO acceptance.** Nothing here is implemented, executed or accepted.
- **Predecessor:** `docs/account-architecture/M1-TECHNICAL-PLAN.md`, plan version 2, SHA-256 `a8e6054d6d2b82a65e8b08aa1c468ad2f6d33e0433edaaaf269db107ba60649d` (rechecked 2026-11-27). Task `CURIGROVE-UX-001-PLAN` was recorded completed at 2026-11-27T08:30:08.261Z after review-2 recommended Accept. The predecessor, its instruction, reviews and completion record are historical and unchanged. This plan supersedes version 2 **for later implementation planning only**.
- **Governing decisions:** ROADMAP.md, “PO decisions and proportionality update — 2026-11-27” (D1–D8, minimum scope, proportionality, preservation caveat, stage boundaries), and the 2026-11-27 revision boundary in `M1-CLAUDE-PLANNING-BRIEF.md`.

> **P0 security gate.** Guest Mode must not be enabled in code, build, configuration or deployment until the **M1.1 implementation** has passed an **actual independent WORK security review** and **explicit PO acceptance**. Acceptance of this plan, a Claude self-check, a completed marker or an override without the §4.8 evidence does **not** satisfy this gate. M1.3 waits for accepted M1.2 and continuing M1.1 regressions. Each stage needs its own Task ID and separate PO authorization.

Accepting this plan closes only `CURIGROVE-UX-001-PLAN-REVISION-001`. It authorizes no implementation, experiment, configuration change, release or deployment.

---

## 1. Context, authority and evidence (M1-P01)

### 1.1 Roots and baseline (read-only observations, 2026-11-27)

| Item | Observation |
| --- | --- |
| Planning workspace | `C:/Users/viven/Desktop/Website Curigrove` (CherishClimb/curigrove-site), branch `dev/curigrove-music-tree-link-001`, HEAD `86cbf643f81a7e0b7c804e3086e8db402489b9df`. It has no root `AGENTS.md`/`CLAUDE.md`. The pre-existing changes are modified `README.md`, `index.html`, `styles.css` and `images/**`, plus untracked `.ai/`, `design-assets/`, `docs/` and new `images/ink-wash/*.webp`. All are preserved and none were written by this task. |
| Application subject (read-only) | `C:/Users/viven/Desktop/Music Tree`, origin `https://github.com/CherishClimb/music-tree.git`, branch `dev/music-tree-auth-001`, HEAD **`496bf515413033f2fe6a7e8f7b6229e80e00a43c`**. This is the accepted M0 baseline, with no new commits. The working tree is unchanged since review-2: modified `src/domain/specialFruitEngine.ts` (+1 blank line, ownership unknown), and untracked `.ai/`, `AGENTS.md`, `CLAUDE.md`, `docs/ai/ACTIVE_TASK.md`, `docs/planning/`. A future implementation task must attribute and preserve these before editing. |
| Workflow authority | `C:/Users/viven/Desktop/AI Programmer/AGENTS.md` and `docs/WORKFLOW_CONTRACT.md` (current versions, read). They set the schema-v1 `developer` role, separate planning and implementation Task IDs, WORK independent review and PO-only acceptance. No new workflow infrastructure is added here. |
| Music Tree rules | `AGENTS.md` points to `docs/ai/DEVELOPMENT_WORKFLOW.md`, which `CLAUDE.md` imports. Persistent user data, authentication and child data are High risk, so an independent Work review is required before acceptance. `MUSIC-TREE-AUTH-001` (password recovery) is recorded completed and must not be reopened. |
| V1 reference | `inputs/Curigrove_User_Journey_V1.html`, SHA-256 `ce17c2c237e535425a00f6573059e6c5488f8f3b3dc84eff2ae9cf504fa61ca4` (**verified**, matches PROVENANCE and ROADMAP). |

### 1.2 Reused versus rechecked evidence

- **Reused** (verified in predecessor cycles and in review-1/review-2, still at the same baseline): the storage inventory, the F1–F9 findings and the list of repository consumers (predecessor §2). They are summarized in §2 and not re-audited.
- **Rechecked now, read-only:** `src/data/cloudSync.ts` (`installCloud`, `load`, `initialize`, `pauseForExternalChange`), `src/data/cloudLocalCache.ts`, `src/cloud/CloudGate.tsx`, `src/cloud/CloudApp.tsx`, `src/auth/AuthenticatedApp.tsx`, `src/auth/AuthGate.tsx` (logout and render), `src/main.tsx`, `src/data/localRepository.ts` (storage writes, `loadSnapshot`, `restoreBackupJson`, positions, singleton), `src/components/parent/ParentDataTools.tsx`, `bootstrapCloudForAuthenticatedUser`, `leafPunishmentLifecycle.ts` cleanup, and the `localRepository` importers (13 source files, about 30 test files).
- **Not read by design:** `.env*`, secrets, tokens, private records, production Supabase, SDK internals.

### 1.3 Evidence limits

- No application test, lint, build or runtime command was run. Every command and matrix row below is **proposed**.
- The three-user count is **PO-reported sizing context**. It is not an account inventory and does not prove that every device is cloud-synced.
- Whether each user's devices hold local-only or unsynced data is **unknown**, and an agent cannot check it without private-record access. §3 turns this into concrete pre-rollout evidence.
- Live schema, RLS, grants, session policy and hosting are unverified (unchanged from M0). M1 adds no cloud surface.
- Long-term architecture beyond V1 and the roadmap cannot be fully verified. M2 and M3 contracts are not defined yet.

---

## 2. Baseline facts that drive the design (baseline `496bf51`)

The entry chain is `main.tsx` → `AuthenticatedApp` → `AuthGate`, which handles recovery first and then the Supabase session. It then renders `<Fragment key={user.id}>` → lazy `CloudApp` → `CloudGate` → `App`. There is no guest, tutorial, router or i18n layer.

**Storage:** every key below lives in `window.localStorage` and is global to the browser.

| Key | Content |
| --- | --- |
| `music-tree:mvp:v1` | Active snapshot. `load()` normalizes and rewrites it on every start. |
| `music-tree:creature-positions:v1` | Creature positions. Not in the snapshot, the backups or the cloud. |
| `music-tree:cloud-owner:v1` | Last writer only. |
| `music-tree:cloud-safety:v1:<uuid>`, `music-tree:cloud-safety-latest:v1` | Safety copies and the latest pointer. They record no owner. |
| `music-tree:mvp:v1:invalid:<ts>` | Invalid-snapshot backups. |

`export const localRepository = createLocalRepository(window.localStorage)` is a module singleton that survives the `key={user.id}` remount.

**Findings fixed by M1.1** (full text in the predecessor §2.3):

| ID | Finding |
| --- | --- |
| F1 | B can export A's previous local tree through “Export previous local copy”. |
| F2 | B can export A's in-memory tree through “Export local backup”. |
| F3 | B is offered A's local tree through “Use this device's existing Music Tree”. |
| F4 | Creature positions are global. |
| F5 | Backups carry no owner. |
| F6 | Legacy bytes are rewritten on every load. |
| F7 | Positions are not watched across tabs. |
| F8 | Logout gives no warning about unsynced changes. |
| F9 | The marker is a hint, not proof: `cloudSync.ts:85-89` writes the snapshot and the marker in separate steps, and `loadSnapshot` never reassigns positions. |

**Proportionality fact (new, verified at `cloudSync.ts:80-110`, `cloudLocalCache.ts:15-22`):**

- When an account has valid cloud state, the baseline treats cloud as authoritative on **every start**. Any differing local snapshot goes into a safety copy and the cloud state is loaded.
- Local edits that are unsynced when the tab closes are therefore already displaced from the active view at the next start. Today they are reachable only through “Export previous local copy”, which shows only the *latest* pointer and only in the non-ready CloudGate phases.
- Isolating account scopes therefore **does not change what a cloud-backed user sees**.
- The real preservation exposure is narrower:
  - (a) a device whose tree was never migrated to the cloud, because the baseline `migration` phase disappears for legacy data under D1/D3;
  - (b) unsynced edits that were archived into legacy safety copies, which are no longer exportable in-app;
  - (c) creature positions, which reset to defaults under D4.

Section 3 covers these.

**Baseline behavior preserved unchanged:** sign-in-gated editing; read-only bootstrap; INSERT-only initial state with owner check; conditional `updated_at` updates; conflict stop with no merge; offline retry; `beforeunload` guard; generation tickets; recovery precedence and fail-closed recovery; logout with `scope: 'local'` and no storage clearing; snapshot `version: 1` and `schema_version: 1`; all IDs; domain formulas and assets.

---

## 3. Applied PO decisions and preservation (M1-P03)

### 3.1 D1–D8 as applied

| Decision | Plan consequence |
| --- | --- |
| **D1 Option B** | **No in-app legacy claim, adoption, claim lock, claim record or migration wizard.** None of them is built. Legacy keys are never rendered, exported, restored, copied, cleared or overwritten by M1 code. An exported backup file can be restored only through the existing validated import, under a reviewed procedure for a real case (§3.3). |
| D2 | Legacy snapshots, safety copies, the latest pointer and invalid backups stay **untouched in place**. There is no archive, index, browser or recovery tool. |
| D3 | The different-account local adoption path is removed. An account scope can only ever hold its own cloud state, its own edits and its own explicit imports. |
| D4 | Legacy positions stay untouched. Every account scope starts with default positions. |
| D5 | Logout with unsynced changes asks for a simple confirmation. The edits stay in that account's scope. |
| D6 (M1.2) | The guest action “Use an account instead” warns: “Your guest tree stays on this browser and is not moved to the account.” |
| D7 (M1.2) | Guest export and import use the existing `ParentDataTools` behavior (validation, then a replace confirmation), within the guest scope only. |
| D8 (M1.2/M1.3) | Storage unavailable at start: guest start is disabled with an explanation. Sign-in and recovery are unchanged. The memory-only tutorial is available when enabled. This is distinct from an isolation failure and from the mid-session “Not saved” state (§6.5). |

**Ownership rule:** marker equality, child IDs (`child_001` is constant) and content overlap never grant ownership. An account's data comes only from its own cloud state through the unchanged bootstrap, from edits made in its own scope, or from a file the signed-in user explicitly imports.

### 3.2 Preservation invariants

| ID | Invariant |
| --- | --- |
| P1 | Accounts, passwords, Supabase user UUIDs, tree IDs, record links and cloud rows are untouched. M1 makes no Auth, schema, RLS or data change. |
| P2 | All legacy keys stay byte-identical. M1 code cannot address them except through one read-only presence check (§4.4 #5). |
| P3 | Snapshot and export formats are unchanged. A backup exported before rollout imports after rollout. |
| P4 | Cloud validation, the bootstrap choices, conditional writes, offline retry, conflict handling and recovery ordering keep the same logic and tests. |
| P5 | No rollback or fallback deletes, renames, merges or uploads local data, or exposes another context's data. The vulnerable baseline is never a fallback (§4.7). |

### 3.3 Pre-rollout preservation evidence (concrete blocker for the M1.1 release, not for implementation)

After an M1.1 rollout no in-app path reads legacy data, by design under D1 Option B. Local-only or unsynced history must therefore be secured **before** the release, using only features that already exist in the deployed app. The procedure is not software. WORK reviews it and the PO records the outcome per account and device as yes/no confirmations. No learning data is collected, and no agent inspects records or accounts.

| Ref | Evidence needed before the M1.1 release | Why |
| --- | --- | --- |
| R1 | For each of the three accounts, the owner confirms that signing in reaches the normal app (cloud tree exists), not “No cloud Music Tree exists yet”. | Under D1/D3 an account with no cloud state can no longer attach a legacy tree. |
| R2 | For each browser/device the user has used: either the current app shows the **normal app view (`ready` phase)** with no “Saving to cloud…”, offline, error or conflict message immediately before the switch, **or** the owner, signed in to their own account in that `ready` view, uses the existing “Export complete backup” and keeps the file. A missing saving indicator in the loading, setup, error or conflict screens is **not** evidence of sync. | Unsynced edits otherwise remain only in untouched legacy keys, unreachable in-app. |
| R3 | Any device that currently shows the `migration` phase (“This device has an existing Music Tree”): the owner either completes the existing migration in the current app **only if they confirm it is their own tree**, or exports “Export local backup” and keeps the file. | This is the only remaining path from local-only data into the cloud without new machinery. |
| R4 | The users are told that creature positions start at defaults after the update (D4) and that older data on the browser is kept, not deleted. | Expectation and preservation: users should not clear their browser data. |

- R2 and R3 deliberately avoid “Export previous local copy”. Its content may belong to another account (F1), and D1 forbids exposing ambiguous data to create a backup.
- **If R1–R3 cannot be confirmed for a device, the M1.1 release is blocked for review.** Building claim or migration infrastructure is not an alternative.
- R1–R4 and §3.3a are **proposed evidence and procedure only**. Any real migration, export, import or account action, and any agent assistance with one, needs its own separate authorization and an ownership review for that case. This plan authorizes none, and no user records were inspected.
- After the release, a restore uses only the §3.3a procedure.

**§3.3a — Restoring an exported backup (procedure, reviewed per case):**

1. The owner signs in.
2. If the account has no cloud state, the owner chooses the existing “Create a new Music Tree”.
3. The owner uses “Import JSON backup” with their own file. The existing validation runs, then the existing replace confirmation.
4. The owner waits for “Saved”. `restoreBackupJson` → `persist` → `notifyPersistence` → conditional cloud update (verified `localRepository.ts` restore/persist path).

This procedure is tested as V13. No new UI is involved.

**Residual risk (disclosed for PO acceptance):**

- Legacy safety copies that hold earlier unsynced edits stay retained and unreachable in-app.
- Legacy positions are not restored.
- Any later recovery of either needs a separately reviewed procedure. It is not part of M1.

---

## 4. M1.1 — Account/mode isolation and legacy preservation (P0 security)

### 4.1 Scope

- Context-scoped storage, and one repository per context with no singleton.
- Account-scoped cloud cache, safety copies, positions, exports and imports.
- Scope-filtered cross-tab events, and late-work containment.
- The D3 removal and the D5 logout warning.
- Corrected `empty`-phase copy.
- One tested fail-closed safe hold, and a pre-construction ownership block. Both use one static `BlockedScreen`.
- Synthetic guest and tutorial **fixtures** for tests only.

These fix F1–F9.

### 4.2 Non-scope

- Guest or tutorial UI and entry, the welcome screen and i18n.
- Any legacy claim, archive, index, inspection classifier or recovery UI.
- Formula, artwork, Supabase or Auth changes; cloud migration; deleting, renaming or clearing keys; dependencies.

### 4.3 Storage model

```ts
// src/storage/scopedStorage.ts (new, ~60 lines)
export type StorageContext =
  | { kind: 'account'; userId: string }   // Supabase user UUID; strict format check, else fail closed
  | { kind: 'guest' }                     // one guest scope per browser (M1.2)
  | { kind: 'tutorial' }                  // memory only (M1.3)
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type ScopedStorage = StorageLike & { ownsPhysicalKey(key: string | null): boolean }
export function getBrowserStorage(): Storage | null            // the ONLY window.localStorage reference in src/
export function createScopedStorage(base: Storage, context: Exclude<StorageContext, { kind: 'tutorial' }>,
  onWrite?: (ok: boolean) => void): ScopedStorage            // onWrite used by M1.2 save state
export function createMemoryStorage(): StorageLike            // tutorial and tests
export function hasLegacyData(base: Storage): boolean         // getItem('music-tree:mvp:v1') !== null; no parse, no content
export function hasOwnerContradiction(scope: ScopedStorage, userId: string): boolean
  // reads ONLY the scoped 'music-tree:cloud-owner:v1'; true iff it exists and !== userId.
  // Missing marker (first use) or marker === userId => false. No other key is read; nothing is written.
```

| Context | Physical key | Logical keys inside the scope |
| --- | --- | --- |
| Account U | `music-tree:v2:account:<uuid>/` + logical | Unchanged existing keys: `music-tree:mvp:v1`, `music-tree:creature-positions:v1`, `music-tree:cloud-owner:v1`, `music-tree:cloud-safety:v1:<uuid>`, `music-tree:cloud-safety-latest:v1`, `music-tree:mvp:v1:invalid:<ts>` |
| Guest (M1.2) | `music-tree:v2:guest/` + logical | The same logical keys. No cloud keys are written. |
| Tutorial (M1.3) | none (memory) | — |
| Legacy | Existing unprefixed keys | **Never written.** Read only by `hasLegacyData`. |

- **Why this is enough:** a scoped adapter can only produce physical keys under its own prefix, so legacy keys and other scopes cannot be addressed by construction.
- `getBrowserStorage` is the single place `window.localStorage` appears. A static test enforces that.
- Repository and cache internals keep their logical keys, so the changes to `localRepository.ts` and `cloudLocalCache.ts` are minimal.
- Isolation is proven by the populated-fixture tests in §7, not by key names.

### 4.4 File-level steps (Music Tree, future task)

| # | File | Change |
| --- | --- | --- |
| 1 | `src/storage/scopedStorage.ts` (new) | §4.3, including `hasOwnerContradiction`. Strict UUID check: a non-UUID, `/` or `:` throws, and the caller renders `BlockedScreen` (`ownership`). |
| 2 | `src/data/localRepository.ts` | **Delete the module-level singleton** and its `browserStorage` import-time load and write. Keep the `createLocalRepository(storage, timeZone, creatureRandom)` signature and all behavior. Export `type LocalRepository = ReturnType<typeof createLocalRepository>`. |
| 3 | `src/data/RepositoryProvider.tsx` (new) | `RepositoryProvider({ storage, children })` creates one repository per mount (`useState(() => createLocalRepository(storage))`). The parent keys it by context. `useRepository()` throws outside a provider; there is no fallback singleton. |
| 4 | `src/App.tsx`, `src/pages/TeacherPage.tsx`, `src/pages/ChildPage.tsx`, `src/components/creatures/MusicFriends.tsx`, `src/components/parent/ParentDataTools.tsx`, `src/components/parent/VacationManager.tsx`, `src/components/parent/ParentStageProgress.tsx`; `src/data/leafPunishmentLifecycle.ts` (type only) | Mechanical substitution with `useRepository()`. The module-level `punishmentSnapshot` in `App.tsx` moves inside the component. No UI or behavior change. |
| 5 | `src/cloud/CloudApp.tsx` | **Strict order; each step stops on failure, before any repository exists:**<br>1. If `FEATURES.safeHold` is set, render `<BlockedScreen reason="hold"/>` (§4.7).<br>2. Get the base storage. If it is null, render `<BlockedScreen reason="storage"/>`.<br>3. `scope = createScopedStorage(base, { kind: 'account', userId })`. If it throws, render `<BlockedScreen reason="ownership"/>`.<br>4. **Pre-construction ownership check:** if `hasOwnerContradiction(scope, userId)`, render `<BlockedScreen reason="ownership"/>`. No `RepositoryProvider`, `createLocalRepository`, `createCloudSync` or cloud adapter is created, so the repository's `load()` never reads, normalizes, rewrites or backs up the inconsistent snapshot.<br>5. Only then render `<RepositoryProvider storage={scope}><CloudGate scope={scope} legacyPresent={hasLegacyData(base)} onOwnershipContradiction={block}><App/></CloudGate></RepositoryProvider>`.<br><br>`block` sets component state that replaces the whole provider subtree with `<BlockedScreen reason="ownership"/>`, which unmounts the provider and the sync controller. The block is cleared only by a remount (sign-out/sign-in or page reload), which re-runs step 4. The existing `key={user.id}` remount stays. |
| 6 | `src/data/cloudSync.ts` | Receives the scoped storage, so the cache, safety copies, latest pointer and owner marker become per-account with unchanged logic.<br><br>**Mid-session re-check:** `load()` (start, reload latest, retry load) and `pauseForExternalChange()` first call `hasOwnerContradiction(storage, userId)`. On `true` the controller runs its existing `stop()` and calls `onOwnershipContradiction()`. It publishes no phase and does not bootstrap, install, call `preserveLocalCopy` or write anything.<br><br>No new key: this reuses the existing marker, now scoped. A missing marker is the normal first-use path, and the existing bootstrap writes the marker for `userId` in `installCloud`. **Ordinary cloud errors** (network, validation, conflict) keep the existing `error`/`conflict` phases with their export and retry controls. |
| 7 | `src/data/cloudLocalCache.ts` | `preserveLocalCopy` skips Fresh State (`!isMeaningfulLocalState`). Without this, every first sign-in on a device would create a pointless safety copy and an “Export previous local copy” button. |
| 8 | `src/cloud/CloudGate.tsx` | Required `scope` prop. The repository comes from `useRepository()`, so the `localRepository` default and the `window.localStorage` default are removed. The storage-event filter becomes `scope.ownsPhysicalKey(event.key) \|\| event.key === null`, which covers positions (F7). **Remove** the different-owner warning, so `migration` keeps its meaning only for this scope's own data (D3). **`empty` copy:** remove “open that device first … to move your existing tree”, which can no longer work for legacy data. Show “No cloud Music Tree exists yet for this account.” and, when `legacyPresent`, the neutral line “Earlier Music Tree data on this browser is kept unchanged. It is not attached to any account automatically.” No preview, no export of it. Both export buttons now read only the scope (F1/F2 fixed by construction). New required prop `onOwnershipContradiction`, passed to `createCloudSync`. The ownership state is **never** rendered inside CloudGate's setup view, so its unconditional “Export local backup” and “Export previous local copy” buttons cannot appear for it. |
| 9 | `src/auth/AuthGate.tsx` (D5, minimal) | Add a small context, `LogoutGuardContext`, exposing `register(check: () => boolean)`. `CloudGate` registers `() => (phase === 'ready' && saveStatus !== 'saved') \|\| phase === 'conflict'`, the same condition as the existing `beforeunload` guard plus conflict. `logout()` calls `window.confirm('Some changes are not saved to the cloud yet. They stay on this device for this account. Log out anyway?')` when the check returns true. Cancel changes nothing. Recovery code paths are untouched. |
| 10 | `src/featureFlags.ts` (new) | `export const FEATURES = { safeHold: false } as const`. M1.2 and M1.3 add their own flags here. No environment variable. |
| 11 | `src/cloud/BlockedScreen.tsx` (new) | One static component, `reason: 'hold' \| 'ownership' \| 'storage'`, with copy only:<br>- `hold`: “Music Tree is temporarily unavailable. Your data is kept on this device and in your account.”<br>- `ownership`: “Music Tree data for this account on this browser looks inconsistent, so it is not shown. Nothing was changed or deleted.”<br>- `storage`: “This browser is not allowing Music Tree to use its storage.”<br><br>Logout stays available through `AuthGate`. It takes no repository, storage or sync props, and has **no export, import, retry, reload or hydration control**. It makes no cloud call and no storage write. |
| 12 | Tests (new) | `src/storage/scopedStorage.test.ts`; `src/storage/staticAccess.test.ts`, which reads the `src/**` text and asserts `localStorage` appears only in `scopedStorage.ts` and that no module exports a repository instance; `src/data/contextIsolation.integration.test.tsx`, covering A/B accounts plus synthetic guest scope and tutorial memory contexts through `RepositoryProvider` with no UI entry; `src/cloud/CloudGate.isolation.test.tsx`; and a shared `src/test/fixtures/populatedContexts.ts`. |
| 13 | Tests (updated) | About 30 tests that mock or import the singleton render inside a provider with memory storage. Their assertions are unchanged. `AuthGate`/`PasswordRecovery` storage-preservation assertions are re-pointed to the legacy keys (byte-identical) and the account scope. |
| 14 | Docs | `docs/local-data-isolation.md` (new): the key scheme, invariants, legacy rule, the safe hold, and the §3.3a restore procedure. Update the storage sections of `docs/cloud-persistence.md`. |

### 4.5 Dependencies and checkpoints

**Prerequisites:**

- This plan accepted, referenced by path and hash.
- A new Task ID (e.g. `MUSIC-TREE-M1-1-IMPL-001`) separately authorized, with Music Tree as the workspace.
- The `specialFruitEngine.ts` change attributed.
- Music Tree HEAD rechecked against `496bf51`. If it changed materially, stop and revise.

**Checkpoints.** Each ends with focused proposed checks and a progress note.

1. **C1.1-a** — Scoped and memory storage, plus their unit tests and the static access test.
2. **C1.1-b** — Singleton removal, the provider and the consumer substitution. The full existing suite passes with unchanged assertions before any behavior change.
3. **C1.1-c** — Scoped `CloudApp`/`CloudGate`/`cloudSync`: the D3 removal, `empty` copy, the pre-construction ownership check with `BlockedScreen` and the mid-session re-check (V07), the Fresh-State skip, and the legacy byte-identity fixtures.
4. **C1.1-d** — Cross-tab, late-work and D5 logout tests.
5. **C1.1-e** — The safe hold, with its populated-fixture tests.
6. **C1.1-f** — Full verification, the evidence bundle, docs and `developer-result`.

### 4.6 Proposed verification (not executed)

- **Focused:** `npm test -- src/storage src/data/contextIsolation.integration.test.tsx src/cloud/CloudGate.isolation.test.tsx`
- **Auth, cloud and recovery regressions:** `npm test -- src/auth/RecoverySdkOrdering.test.tsx src/auth/PasswordRecovery.test.tsx src/auth/AuthGate.test.tsx src/cloud/CloudGate.test.tsx src/data/cloudSync.test.ts src/data/cloudMusicTreeRepository.test.ts src/data/cloudState.test.ts`
- **Domain regressions:** `npm test -- src/domain src/data`
- **Gate:** `npm test`, `npm run lint`, `npm run build`, `git diff --check`.
- **Evidence:** every §7 row labelled `1.1` or `1.1s`. Guest and tutorial rows run only as synthetic contexts, with no entry code, UI or clock. Rows for later stages are reported as **not applicable yet**, never as passed.

### 4.7 Fallback and rollback (M1.1): one safe hold, never the baseline

- **Reverting to `496bf51` is not a fallback.** It restores F1–F3, makes every v2 scope invisible, and rewrites `music-tree:mvp:v1` on load. The deployed baseline is current state, not a rollback target.
- **The single fallback is `FEATURES.safeHold = true`.** Turning it on is a code change and needs a separately approved release.
  - `AuthGate`, sign-in, logout and password recovery are unchanged.
  - After sign-in, only `BlockedScreen` (`hold`) renders, before any repository is created.
  - No learning data is read, rendered, exported, imported or synced.
  - App code makes zero storage mutations. The Supabase SDK session key keeps its existing behavior.
  - Guest and tutorial are forced off in later stages.
- **Roll-forward:** a corrected build with `safeHold: false` reads the retained v2 scopes again, including any unsynced v2 edits. Each account sees only its own scope.
- **Why one flag and not a hold framework:** with no claim machinery left, the only fallback needed is “stop showing data, keep everything, keep sign-in and recovery”. It ships inside M1.1 and is tested before acceptance (V15).

### 4.8 Exit gate and required security evidence

1. The passing proposed suites, with commands, counts and commit/diff identity.
2. Evidence for every §7 row labelled `1.1`/`1.1s`. Later-stage rows are listed as not applicable yet.
3. Legacy byte-identity across the full suites, the static access test, and no remaining legacy mutator.
4. F1–F9 resolutions mapped to rows. Absence tests for the removed D1/D3 paths: no claim UI, no “Use this device's existing Music Tree” offer from foreign or legacy data.
5. The safe hold tested (V15). The ownership block tested before repository construction and mid-session, with legitimate first-use and same-owner bootstrap still working (V07).
6. Auth, recovery, cloud and domain regressions unchanged.
7. WORK's **independent** High-risk security review, with an explicit verdict.
8. Explicit PO acceptance of the M1.1 implementation task.

The **M1.1 release** additionally requires the §3.3 R1–R4 evidence. WORK records the items 7–8 artifacts as `contextRefs` for any M1.2 instruction.

### 4.9 Effort and stop conditions

**Effort:** **6–9 engineer-days** plus review and rework. The largest uncertainty is the setup churn of about 30 tests during singleton removal.

**Stop and report if any of the following happens:**

- HEAD or the working tree differ materially from §1.1.
- Any step needs a schema, RLS or Auth change, a cloud migration, or a write or delete of a legacy key.
- Any path would place legacy or foreign data in a scope.
- The safe hold or the ownership block cannot be made mutation-free and repository-free.
- A recovery regression cannot be fixed within scope.
- A domain formula would change.

---

## 5. Removed versus essential complexity

| Version-2 element | Now | Reason |
| --- | --- | --- |
| D1 claim (`claimUnownedLegacySnapshot`), Web Locks arbitration, `legacy-claim` record and pending/complete ledger, the `legacy-claim` phase, X24/X25/X41/X42 | **Removed** | D1 Option B. |
| `legacyVault.ts`: SHA-256 inspection, `LegacyClass` classification, `legacy-archive:<sha>` copies, `legacy-index` | **Removed** | Untouched legacy keys already preserve the bytes. An extra copy adds quota pressure and adds no preservation. The only remaining read is a boolean presence check. |
| Hold modes `off` / `claims-off` / `maintenance` | **Reduced** to one `safeHold` boolean | No claim left to disable. One tested fail-closed fallback is kept, as proportionality requires. |
| `scope-meta` owner key | **Removed** | The existing cloud-owner marker, now scoped, provides the same contradiction check. |
| Throwing guarded base-storage proxy | **Replaced** by by-construction prefixing, a single `window.localStorage` access point, a static test and populated byte-identity tests | Same invariant, less runtime machinery. |
| Guest UUID and the `guest-current` pointer | **Removed** | One guest tree per browser (V1: “belongs to this browser”). |
| Runtime isolation self-check over synthetic scopes | **Removed**. M1.2 keeps only a storage probe | It duplicates unit tests and cannot detect a real defect. Isolation failure is now a concrete scope contradiction (§4.4 #6) or the safe hold. |
| Persisted UI locale key, `?tutorial=1` deep link | **Removed** | Not required by V1 for M1. Fewer global keys and entry paths. |
| Matrix X01–X45 | **Consolidated** into V01–V33 | Same coverage classes, merged fixtures. |

**Essential and retained:**

| Element | Security or preservation need |
| --- | --- |
| Scoped storage and per-context repository | F1, F2, F4, F5, late work |
| Scoped cloud cache and safety copies | F1, F5 |
| Scope-filtered storage events | F7 |
| Owner-contradiction fail-closed check, run before repository construction, with the static `BlockedScreen` | Detects a prefix or hydration bug without reading, rewriting or exporting the inconsistent data. One component also serves the safe hold and storage-unavailable account states. |
| D5 logout confirmation | F8 |
| Corrected `empty` copy and neutral legacy line | Prevents false instructions and accidental clearing of retained data |
| Fresh-State safety-copy skip | Avoids misleading backups and wasted quota |
| Safe hold | A fallback that is not the baseline |
| Pre-rollout evidence R1–R4 | Preservation caveat |

A small user base does not relax any isolation test.

---

## 6. M1.2 — Guest Mode

### 6.1 Prerequisites (hard)

- M1.1 implemented, with an **actual independent security review passing and explicit PO acceptance**. WORK verifies those artifacts, not a marker.
- A new Task ID (e.g. `MUSIC-TREE-M1-2-IMPL-001`) separately authorized.
- All `1.1`/`1.1s` rows rerun at the start and end of M1.2.

### 6.2 Scope and non-scope

- **Scope:**
  - S01 welcome without a forced login.
  - S04 real, persistent local guest practice: the existing `App` and engines running in the guest scope.
  - Local-only and save-state warnings.
  - D6, D7 and D8.
  - Existing sign-in, sign-up and recovery reachable unchanged.
  - DE/EN/ZH for the new strings; keyboard and mobile access.
- **Non-scope:**
  - Backend or anonymous identities, and any guest upload.
  - Guest-to-account transfer (M3/S09), S05–S08, full-app translation (M6).
  - Production or build-variable changes.

### 6.3 File-level steps (Music Tree, future task)

| # | File | Change |
| --- | --- | --- |
| 1 | `src/featureFlags.ts` | Add `guestMode: false`. Only the separately authorized enablement sets it to `true`. |
| 2 | `src/storage/scopedStorage.ts` | Add `probeStorage(base): 'available' \| 'unavailable'`. It runs set/get/remove on `music-tree:v2:probe` only. A throw or mismatch returns `unavailable`. |
| 3 | `src/auth/AuthGate.tsx` | Optional `renderSignedOut?: (showLogin: () => void) => ReactNode`. The default stays `LoginScreen`. Recovery and session restoration are evaluated first, so a recovery callback or stored session never shows guest UI. |
| 4 | `src/auth/AuthenticatedApp.tsx` | Pass `renderSignedOut` only when `guestMode && !safeHold`. It renders `WelcomeScreen` or `GuestApp`. The account branch is unchanged. `main.tsx` is unchanged. |
| 5 | `src/entry/WelcomeScreen.tsx` (new, S01) | “Start my tree — free”, or “Continue my tree” when the guest scope exists. “Try the interactive tutorial” appears only with the M1.3 flag. “Already have an account? Sign in”. A local-only notice and a language selector. No modal and no forced sign-up. With an `unavailable` probe, Start is disabled with a `role="alert"` explanation (§6.5). |
| 6 | `src/guest/GuestApp.tsx` (new) | `createScopedStorage(base, { kind: 'guest' }, onWrite)` → keyed `RepositoryProvider` → `<App mode="guest"/>`. It has no `CloudGate`, no cloud repository and no Supabase data calls. **Cross-tab:** a storage event for a guest-scope key, or a `null` key, pauses the app with “Music Tree changed in another tab” and two actions: **Reload latest** and **Export this tab's copy** (existing `exportBackupJson`). No new storage is added. |
| 7 | `src/guest/GuestStatus.tsx` (new, S04) | Shows “Saved on this browser only. Clearing browser data removes it.” Save state comes from `onWrite`. After a failed write it switches to a persistent `role="alert"` **“Not saved — browser storage is full or unavailable”**, with Reload last saved (`repository.reload()`) and Export current progress. That state clears only after the next successful write. |
| 8 | `src/App.tsx` | Optional `mode: 'account' \| 'guest'` (default `'account'`). Guest mode shows `GuestStatus` and **“Use an account instead”** (D6 warning, then `showLogin`) in the parent area. `ParentDataTools` is unchanged (D7, guest scope). The child view is unchanged. |
| 9 | `src/i18n/messages.ts` (new) | A typed `de`/`en`/`zh` dictionary for the new M1 strings only. Locale comes from the S01 selector or `navigator.language`, fallback `en`. It sets `lang` on the new surfaces. No dependency. |
| 10 | `src/entry/entry.css`, `src/guest/guest.css` | Existing tokens, stacked controls on narrow screens. |
| 11 | Tests | `src/entry/WelcomeScreen.test.tsx`, `src/guest/GuestApp.test.tsx`, and an extension of `AuthGate.test.tsx` for precedence and flags-off identity. An i18n completeness test. Reruns of all `1.1` rows. |
| 12 | Docs | `docs/guest-mode.md`, linked from `docs/authentication.md`. |

### 6.4 Checkpoints, verification, rollback, gate, effort

**Checkpoints:**

- **C1.2-a** — The AuthGate hook with flags off; zero behavior change is proven.
- **C1.2-b** — The guest scope and app, with persistence.
- **C1.2-c** — Warnings, the probe, write failure and cross-tab.
- **C1.2-d** — i18n, accessibility and mobile.
- **C1.2-e** — Full verification. Visual evidence only with separate PO permission.

**Proposed commands:**

- `npm test -- src/entry src/guest src/auth/AuthGate.test.tsx src/data/contextIsolation.integration.test.tsx`
- The §4.6 regressions.
- Then `npm test`, `npm run lint`, `npm run build`.

**Evidence:** rerun all `1.1` rows, then the `1.2` rows with the real guest UI.

**Rollback:** set `guestMode: false` (a separately approved release). The guest scope stays dormant and unexposed, and entry returns to the M1.1 account experience. Re-enabling restores the guest data.

**Gate:** independent WORK review and PO acceptance of M1.2 before any M1.3 execution, with the M1.1 rows still passing.

**Effort:** **4–6 engineer-days** plus review.

**Stop if:**

- Guest needs a backend call, an identity or a schema change.
- Recovery precedence would require changing the accepted recovery logic.
- Any guest path can read an account scope or a legacy key.

### 6.5 Transitions and the three distinct failure states

**Transitions:**

| From | Event | Result |
| --- | --- | --- |
| Any state | Recovery callback | The existing recovery UI, always first. |
| Any state | Stored valid session | The account app (J06). |
| Guest | “Use an account instead” | The D6 warning, then `LoginScreen`. The guest subtree unmounts and the guest scope is untouched. The account loads only its own scope and cloud. Guest data is not offered or imported. |
| Account | Log out | D5 confirmation if unsynced, then Welcome. No cached account view remains. |
| Guest tab | Another tab signs in | Keyed switch to the account. The guest scope is untouched. |

**The three failure states:**

| State | Trigger | Behavior |
| --- | --- | --- |
| **Isolation failure** (fail closed) | The safe hold is on, or an account scope contradiction (§4.4 #5, #6) | `BlockedScreen` renders with no repository, export, import or retry. Data is retained byte-identical. Guest and tutorial entries are not rendered while the hold is on. Ordinary cloud errors are **not** isolation failures and keep their existing export and retry. |
| **Storage unavailable at start** (D8; not an isolation failure) | `probeStorage` is `unavailable` | Welcome renders. Start is disabled with “This browser is not allowing Music Tree to save, so guest progress cannot be kept here. You can sign in, or change your browser's storage settings.” No guest app mounts, so nothing can look saved. Sign-in and recovery are unchanged. The tutorial is available when its flag is on (memory-only). |
| **Mid-session “Not saved”** | A write fails after a successful start | The action reports the existing repository error. `GuestStatus` shows the persistent alert with Reload and Export. No “saved” text appears until a successful write. Repository semantics are unchanged (known limitation in `docs/MVP_V1_KNOWN_LIMITATIONS.md` §4). |

---

## 7. Verification matrix (M1-P05) — PROPOSED

### 7.1 Fixtures

All fixtures are synthetic and shared through `src/test/fixtures/populatedContexts.ts`.

- **Populated A, B and G:** each has at least five practice dates, leaf events, a punishment ledger with an applied loss, a vacation period, rewards, owned creatures **with positions**, at least one safety copy and at least one invalid backup.
- **Sentinels:** each context embeds unique sentinel strings in the child name, a parent note and a reward title. Tests check for them in the DOM, JSON/CSV downloads and safety-copy contents.
- **Legacy bundle L** (unprefixed keys):
  - L-A: snapshot with an A marker.
  - L-V: another account's marker.
  - L-U: no marker.
  - L-stale: A marker on B's snapshot, the result of an interrupted hydration.
  - L-pos: A's positions with a B marker.
  - L-F3: B marker on a `keepLocal`-adopted tree.
  - Legacy safety copies, the latest pointer and invalid backups.
- **T:** tutorial on memory storage.

### 7.2 Stage labels

| Label | Meaning |
| --- | --- |
| `1.1` | Account flows on M1.1 code. |
| `1.1s` | Synthetic guest or tutorial contexts through `RepositoryProvider` only. |
| `1.2` / `1.3` | Needs that stage's code. |

Every later stage reruns all earlier rows. An unimplemented row is reported “not applicable yet”.

### 7.3 Rows

| ID | Stage | Condition / action | Required assertions |
| --- | --- | --- | --- |
| V01 | 1.1 | A ↔ B: B signs in after A in the same tab, and in a fresh tab | No A sentinel in B's DOM, downloads or safety copies. A's scope is byte-identical. (F1, F2) |
| V02 | 1.1 | B's cloud is empty while A's scope and bundle L are populated | B sees `empty` with the neutral legacy line. No “Use this device's existing” offer. Nothing is uploaded. (F3, D3) |
| V03 | 1.1 | “Export local backup”, “Export previous local copy” and data-tools JSON/CSV in each phase (`migration`, `empty`, `error`, `conflict`, `ready`) | The output contains only the current scope's data, or is absent. No L content. (backup leak) |
| V04 | 1.1 | Positions with L-pos and A's scoped positions present; B signs in and moves creatures | B starts at defaults. A and L positions are not rendered and are unchanged. (F4, D4) |
| V05 | 1.1 | Full A and B flows with bundle L: hydration, edits, import, conflict reload, logout | **Every L key byte-identical.** Nothing from L is rendered, exported, restored or copied. L-A grants A nothing. (P2, D1, D2) |
| V06 | 1.1 | Stale marker / interrupted hydration: L-stale and L-F3 as A and as B; plus an injected scoped quota failure between `loadSnapshot` and the marker write, then a restart | Neither account sees a foreign or legacy pair. After restart, the existing cloud-authoritative path runs. The scope holds only the account's own cloud data. |
| V07 | 1.1 | Scope contradiction, in three parts.<br>**(a) At start:** A's *physical* scope is seeded with marker B plus a distinguishable foreign snapshot (sentinels), foreign positions, a foreign safety copy with latest pointer, and an invalid backup; A signs in.<br>**(b) Mid-session:** A is `ready`, then A's scoped marker is set to B, followed by a storage event, “Reload latest version” and “Retry”.<br>**(c) Controls:** a missing marker (first use) and marker = A; a network error with a trusted marker. | **(a)** Only `BlockedScreen` (`ownership`). Spies show `createLocalRepository`, `createCloudSync` and the cloud adapter **never constructed**. Zero `setItem`/`removeItem` on the base. No `URL.createObjectURL` or download. No sentinel in the DOM. No Export, Import or Retry control. Every A-scope key and every L key byte-identical.<br>**(b)** The controller stops and the provider unmounts to `BlockedScreen`. No `preserveLocalCopy`, install or write after detection.<br>**(c)** Normal bootstrap and hydration run; a missing marker is written for A only by `installCloud`. The generic error phase keeps its existing Export and Retry. |
| V08 | 1.1 | Late results: A's pending save, A's bootstrap and A's leaf-lifecycle timer or focus event all resolve after a switch to B | B's scope, view and cloud calls are unchanged. A's late work touches at most A's scope. |
| V09 | 1.1 | Cross-tab: another tab switches the session A → B; another tab writes a snapshot or position key in this scope; writes in another scope or in L; a `null`-key clear | Remount to B. In-scope and `null`-key writes pause with a safety copy (existing semantics). Writes in other scopes and in L are ignored. (F7) |
| V10 | 1.1 | Mixed versions: a baseline tab writes L while an M1.1 tab is open | The M1.1 tab is unaffected and never renders L. M1.1 never writes L. |
| V11 | 1.1 | Unsynced logout (D5): A is offline with unsaved edits | A confirmation appears. Cancel: still signed in, nothing changed. Confirm: signed out, edits kept in A's scope. On A's next sign-in the existing cloud-authoritative path runs, and the edits are reachable only by A. B never sees them. (F8) |
| V12 | 1.1 | Offline, retry, then a stale-device conflict | Existing behavior, with archives only in A's scope. (J14) |
| V13 | 1.1 | Import and restore: A imports JSON, cancels, then accepts. §3.3a: empty cloud → Create new → import a baseline-format file | Cancel: no change. Accept: only A's scope is replaced, followed by a conditional cloud save. File IDs are preserved. Other scopes and L are unchanged. |
| V14 | 1.1 | Quota: the scope write fails during the first hydration | `error` phase with the existing message. L and other scopes are unchanged. No partial foreign data. A retry succeeds once space is available. |
| V15 | 1.1 | Safe hold: populated A and B scopes with unsynced edits, plus bundle L; `safeHold` on, then off | On: sign-in, logout and recovery work; only `BlockedScreen` (`hold`) shows; the repository factory is never constructed; zero app storage mutations; no learning data in the DOM or downloads. Off (roll-forward): each account sees only its own scope, including its unsynced edits. L is intact. |
| V16 | 1.1s | Synthetic guest scope and T on a browser with A, B and L populated | Guest and T start Fresh. Writes go only to the guest prefix or to memory. T makes zero `window.localStorage` mutations. No cloud repository is constructed. A ↔ guest remount shows only the current context. |
| V17 | 1.1 → 1.2 → 1.3 | Recovery: `?auth=recovery` or `PASSWORD_RECOVERY` (1.1: account code; 1.2: guest flag on; 1.3: tutorial flag on) | The recovery UI is first. No data, guest or tutorial mount. Local data is untouched. |
| V18 | 1.1 | Static access | `localStorage` appears only in `scopedStorage.ts`, and no exported repository instance exists. |
| V19 | 1.1 | Compatibility | Snapshot `version` and `schema_version` are unchanged. Export bytes are identical to the baseline for the same state. Tree, record and user IDs are unchanged after hydration. (P3) |
| V20 | every stage | Existing domain, auth, cloud, recovery and rendering suites | Pass with unchanged assertions. |
| V21 | 1.2 | Guest persistence: practice, refresh, reopen | Persists in the guest scope. Zero network or Supabase calls. No backend identity. |
| V22 | 1.2 | Guest ↔ A/B with real UI: guest use with A, B and L present; A signs in after guest; A logs out → Continue guest | Guest starts Fresh. The D6 warning is shown. A is unaffected and guest data is not offered. Only G is rendered afterwards. |
| V23 | 1.2 | Two guest tabs edit | The second tab pauses with Reload and Export-this-tab. No silent overwrite after detection. |
| V24 | 1.2 (tutorial part 1.3) | The probe is `unavailable` at start (D8) | Start is disabled with an alert. No guest mount and no “saved” text. Sign-in and recovery work. The tutorial is available only when its flag is on. |
| V25 | 1.2 | A mid-session write failure | The persistent “Not saved” alert with Reload and Export. No “saved” until a successful write. Other scopes are unchanged. |
| V26 | 1.2 | Isolation failure: `safeHold` on, or the guest flag off | No Welcome and no guest or tutorial entry; the M1.1 account experience. Its text and behavior are distinct from V24. |
| V27 | 1.2 | Guest import/export (D7) with cancel and accept | Validation and confirmation as today. Only the guest scope changes. |
| V28 | 1.2 | Entry precedence and flags off | A stored session goes to the account app. Flags off gives the same entry as M1.1. |
| V29 | 1.2 / 1.3 | i18n, accessibility, mobile | All new keys exist in DE/EN/ZH. Roles are `status` and `alert`. Focus order is correct. Touch targets are at least 44 px. No horizontal scroll at 390 px. |
| V30 | 1.3 | Full tutorial, reset, exit mid-step, refresh, with G, A, B and L populated | Zero `window.localStorage` mutators. Zero network calls. G, A, B and L are byte-identical. Reset gives a fresh simulation. |
| V31 | 1.3 | Simulated three non-holiday missed days, with a holiday | The loss equals `calculateLeafPunishmentLoss`. Holidays are not counted. Global `Date` is untouched. |
| V32 | 1.3 | Clock-injection default | Existing domain and repository suites pass with the default clock. |
| V33 | 1.3 | Tutorial under the probe `unavailable` and under the safe hold | Available when storage is unavailable (memory-only). Hidden under the safe hold. |

**Retained regressions:** all existing auth and recovery suites (SDK ordering, invalid or expired links, sign-out after update), cloud bootstrap, sync, conflict and offline suites, and the leaf punishment, reward, water, health, growth and rendering suites.

---

## 8. M1.3 — Isolated interactive tutorial

### 8.1 Prerequisites, scope and non-scope

**Prerequisites:**

- Accepted M1.2: independent review and PO acceptance.
- The M1.1 and M1.2 rows still passing.
- A new Task ID and separate authorization.

**Scope:** S03, a resettable simulation using the existing engines, components and assets with an injected clock. Its steps:

1. Sample practice.
2. Growth and awards.
3. Missed practice and the holiday freeze: three non-holiday missed days give −5 leaves via the existing ledger.
4. Start the real tree.

**Non-scope:**

- Formula or threshold changes; new artwork.
- `resetDemoData`/`clearStoredData`. Resetting the live repository is not isolation.
- Persisting tutorial completion.
- Any guest, account or cloud access.

### 8.2 File-level steps (Music Tree, future task)

| # | File | Change |
| --- | --- | --- |
| 1 | `src/data/localRepository.ts` | Optional `clock: { now(): Date }` parameter, defaulting to the system clock, used by `now()` and `today()`. Identical behavior when omitted. |
| 2 | `src/tutorial/simulatedClock.ts` (new) | `createSimulatedClock(start)` with `advanceDays(n)`. It never touches global `Date`. |
| 3 | `src/tutorial/tutorialScript.ts` (new) | Steps that call only public repository methods at simulated dates. The numbers shown are read from getters, not hard-coded. |
| 4 | `src/tutorial/TutorialApp.tsx` (new, S03) | `createMemoryStorage()` plus the simulated clock go into a `RepositoryProvider` keyed by a session counter. It renders the existing tree, creature and child components. The banner reads “Tutorial — pretend practice only. Your real tree is unaffected.” It shows “Step n of 4”, Reset (new key and new memory storage) and Exit / Start my real tree. It has no `CloudGate`, data tools or real leaf lifecycle. |
| 5 | `src/featureFlags.ts`, `src/entry/WelcomeScreen.tsx` | Add `tutorial: false` and a tutorial entry, shown only when `!safeHold`. It is also available when the probe is `unavailable`. |
| 6 | `src/tutorial/tutorial.css`, `src/i18n/messages.ts` | DE/EN/ZH tutorial copy. Reduced motion is respected. |
| 7 | Tests | `src/tutorial/TutorialApp.test.tsx` (V30, V31, V33) and the clock-default regression (V32). |
| 8 | Docs | `docs/tutorial.md`. |

### 8.3 Checkpoints, verification, rollback, gate, effort

**Checkpoints:**

- **C1.3-a** — Clock injection with zero behavior change (full domain suite).
- **C1.3-b** — The script and simulation.
- **C1.3-c** — UI, reset, exit, accessibility and i18n.
- **C1.3-d** — Full verification and evidence.

**Proposed commands:**

- `npm test -- src/tutorial src/data/contextIsolation.integration.test.tsx`
- The §4.6 regressions.
- Then `npm test`, `npm run lint`, `npm run build`.

**Evidence:** rerun all `1.1` and `1.2` rows, then the `1.3` rows.

**Rollback:** `tutorial: false`. Nothing persistent exists to recover.

**Gate:** independent WORK review and PO acceptance.

**Effort:** **4–7 engineer-days** plus review.

**Stop if** the simulation needs a rule change, global time mocking in production code, or any persistent write.

---

## 9. Scenario mapping (M1-P06)

| Reference | M1 coverage | Stage |
| --- | --- | --- |
| S01 Welcome | `WelcomeScreen` | M1.2 (tutorial button M1.3) |
| S03 Tutorial | `TutorialApp`, V30–V33 | M1.3 (V16 synthetic in M1.1) |
| S04 Guest progress | Guest scope and `GuestStatus`, V21–V27 | M1.2 (isolation in M1.1) |
| J01 Direct visit, no forced sign-up | Welcome and guest without a gate | M1.2 (Music Tree only) |
| J02 Tutorial play and reset | V30–V31 | M1.3 |
| J03 Guest refresh, storage unavailable | V21, V24, V25 | M1.2 |
| J06 Existing account retained, recovery works | V01–V15, V17, V19, existing suites, the §3.3 R1–R4 rollout evidence | M1.1 (rechecked each stage) |
| J14 Offline, failed sync, retry | V11, V12 | M1.1 |
| J17 DE/EN/ZH, mobile, keyboard, screen reader | V29, new surfaces only | M1.2 / M1.3 |
| J18 Free core, no forced activation | Guest fully usable; no checkout or paywall | M1.2 |

**Outside M1:**

- S02 and Go (M4).
- SSO, shared identity and S05–S08 (M2).
- Guest-to-cloud transfer and S09 (J04/J05, M3).
- Central callbacks (J12, M2).
- Cross-product sign-out (J15, M2/M4).
- Production changes; any new Curigrove account, migration, shared authentication or product activation.

M2-F stays queued and independent.

---

## 10. Accessibility, localization and visual evidence (M1-P07)

- **Accessibility:**
  - Native buttons and links, visible focus and logical order.
  - `role="status"` for save state; `role="alert"` for “Not saved”, storage unavailable and isolation errors.
  - A heading per screen.
  - The tutorial announces steps through a polite live region and has no timed steps.
  - Reduced motion is respected.
  - Existing creature keyboard movement is kept.
- **Mobile:** stacked controls below about 480 px, touch targets of at least 44 px, no horizontal scroll on S01, S03 or S04.
- **Localization:**
  - A typed DE/EN/ZH dictionary for new strings only, with a completeness test.
  - The M1.1 copy changes (`empty`, D5, safe hold) stay English like the existing UI.
  - Native-speaker review before release (M6).
- **Visual evidence (later; needs separate PO permission for screenshots or Computer Use):**
  - Captures at 1280 px and 390 px of S01, S03 (each step) and S04 (normal and storage unavailable) in EN/DE/ZH.
  - A comparison with the V1 wireframes.
  - Keyboard walkthrough notes.
  - None was captured in this planning task.

---

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| Local-only or unsynced legacy history becomes unreachable in-app after rollout | §3.3 R1–R4 before the release. The bytes stay untouched. A failed confirmation blocks the release, not the data. |
| Singleton removal breaks many tests | C1.1-b is a mechanical checkpoint with unchanged assertions. |
| Quota pressure: v2 scopes add one copy next to the untouched legacy data | No archive copies. Fresh-State safety copies are skipped. The existing quota stop keeps the local state (V14). |
| Mixed-version tabs during rollout | M1.1 never reads or writes L for content (V10). Cloud conditional writes protect the shared cloud row. |
| Users notice creature positions reset (D4) | R4 communication. The legacy bytes are retained. |
| Recovery regression from the AuthGate changes | Optional props and context with defaults. Recovery suites run at every checkpoint. |
| A shared device shows the guest tree to anyone using the browser | V1 design (“belongs to this browser”). Stated in the S04 notice. |
| Live RLS and schema unverified | M1 adds no cloud surface. |

---

## 12. File inventory (future implementation; nothing changed now)

| Stage | New | Modified |
| --- | --- | --- |
| M1.1 | `src/storage/scopedStorage.ts`, `src/data/RepositoryProvider.tsx`, `src/featureFlags.ts`, `src/cloud/BlockedScreen.tsx`, the tests in §4.4 #12, `docs/local-data-isolation.md` | `src/data/localRepository.ts`, `src/data/cloudSync.ts`, `src/data/cloudLocalCache.ts`, `src/data/leafPunishmentLifecycle.ts` (type), `src/cloud/CloudApp.tsx`, `src/cloud/CloudGate.tsx`, `src/auth/AuthGate.tsx` (D5), `src/App.tsx`, `src/pages/TeacherPage.tsx`, `src/pages/ChildPage.tsx`, `src/components/creatures/MusicFriends.tsx`, `src/components/parent/ParentDataTools.tsx`, `src/components/parent/VacationManager.tsx`, `src/components/parent/ParentStageProgress.tsx`, affected tests, `docs/cloud-persistence.md` |
| M1.2 | `src/entry/WelcomeScreen.tsx`, `src/entry/entry.css`, `src/guest/GuestApp.tsx`, `src/guest/GuestStatus.tsx`, `src/guest/guest.css`, `src/i18n/messages.ts`, tests, `docs/guest-mode.md` | `src/featureFlags.ts`, `src/storage/scopedStorage.ts` (probe), `src/auth/AuthGate.tsx` (optional prop), `src/auth/AuthenticatedApp.tsx`, `src/App.tsx`, `docs/authentication.md` (link) |
| M1.3 | `src/tutorial/simulatedClock.ts`, `src/tutorial/tutorialScript.ts`, `src/tutorial/TutorialApp.tsx`, `src/tutorial/tutorial.css`, tests, `docs/tutorial.md` | `src/data/localRepository.ts` (clock), `src/featureFlags.ts`, `src/entry/WelcomeScreen.tsx`, `src/i18n/messages.ts` |

**Never in M1:**

- `src/domain/**` formulas, `src/lib/supabase.ts`, `src/main.tsx`.
- `package.json` and the lockfile, `.github/**`, `vite.config.ts`, `public/**`.
- Supabase configuration, Curigrove website files.

---

## 13. Tests proposed versus executed (M1-P08)

- **Executed in this planning task (document checks only):**
  - SHA-256 of the V1 reference (match) and of the predecessor plan (matches review-2).
  - Read-only Git checks in both repositories: `git rev-parse HEAD`, `git branch --show-current`, `git remote get-url origin`, `git status --short`, `git diff --stat`.
  - Read-only source reading and grep of the files in §1.2.
  - Cycle 2: a read-only re-read of Music Tree `localRepository.ts` (`writeStorage`, `load()`, which normalizes and rewrites the snapshot and writes `:invalid:` backups on construction) and `CloudGate.tsx` (the unconditional “Export local backup” in non-ready phases). This confirmed review-1 [P1]. Hash, row-count and wording greps were rerun on this plan.
- **Not run:** any `npm` test, lint, build, install or runtime command; any live Auth, Supabase, account or record access; screenshots.
- **Proposed:** every command and row in §4.6, §6.4, §7 and §8.3. They become evidence only when run in the corresponding authorized implementation task.

---

## 14. Unresolved items and next action

1. **Concrete preservation blocker for the M1.1 release, not for planning or implementation:** the §3.3 R1–R4 confirmations for the three accounts and their devices. They need WORK review of the procedure and PO recording. If any device cannot be confirmed, the release waits. No claim or migration tooling is built in its place.
2. **PO acknowledgement of the disclosed residuals:** legacy safety copies and positions stay retained but unreachable in-app (D2, D4). The new copy for `empty`, D5 and D6 is English-first in M1.1.
3. WORK independently reviews this plan (High risk, manual OpenAI/WORK cross-model path). The PO alone accepts it.
4. After acceptance, WORK runs the pre-development alignment check for a **new** M1.1 implementation Task ID in Music Tree, referencing this plan's path and hash. M1.2 and M1.3 instructions follow only after their predecessor's actual review and PO acceptance.

No application, production configuration, data, Git history or Music Tree file was changed by this planning task.
