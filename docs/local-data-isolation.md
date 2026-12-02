# Local data isolation (M1.1)

Task `MUSIC-TREE-M1-1-IMPL-001`, implementing §4 of the accepted plan
`docs/planning/inputs/music-tree-m1-1/ACCEPTED-M1-PLAN.md`
(SHA-256 `ec89f39dd5b6d98c280b06857935b0878c147b950696b41fedfbbbd3386d100f`).
Implementation is not accepted until an independent WORK review and explicit PO
acceptance. R1–R4 below remain **pending release requirements**.

## Key scheme

All Music Tree data on a browser lives in `localStorage`, but application code
can reach it only through `src/storage/scopedStorage.ts`
(`getBrowserStorage()` is the single reference; `src/storage/staticAccess.test.ts`
enforces this). Every context gets a prefixing adapter, so it can only produce
physical keys under its own prefix.

| Context | Physical key | Notes |
| --- | --- | --- |
| Account | `music-tree:v2:account:<supabase-user-uuid>/` + logical key | The user ID must be a UUID; anything else fails closed (`BlockedScreen` "ownership"). |
| Guest (M1.2, not enabled) | `music-tree:v2:guest/` + logical key | Exists in M1.1 only as a synthetic test context. |
| Tutorial (M1.3, not enabled) | memory only (`createMemoryStorage()`) | Synthetic test context only. |
| Legacy (pre-M1.1) | unprefixed keys | **Never written.** Read only by `hasLegacyData()` (presence of `music-tree:mvp:v1`, no parse). |

Logical keys inside a scope are unchanged, so snapshot, export and cache logic
is unchanged:

| Logical key | Content |
| --- | --- |
| `music-tree:mvp:v1` | Active snapshot (`version: 1`). |
| `music-tree:creature-positions:v1` | Creature positions. |
| `music-tree:cloud-owner:v1` | Owner marker, written only by `installCloud` for this account. |
| `music-tree:cloud-safety:v1:<uuid>`, `music-tree:cloud-safety-latest:v1` | Safety copies and the latest pointer. |
| `music-tree:mvp:v1:invalid:<ts>` | Invalid-snapshot backups. |

The Supabase SDK's own session key is unchanged and not managed by this code.

## Invariants

- One repository per mounted context (`RepositoryProvider`, keyed by user ID in
  `AuthGate`). There is no module-level repository; `useRepository()` throws
  outside a provider.
- A context can never read, render, export or write another context's keys, or
  any legacy key. Exports (“Export local backup”, “Export previous local copy”,
  “Export complete backup”, practice CSV) read only the current scope.
- The different-account adoption path is removed (D3). The `migration` phase
  (“Use this device's existing Music Tree”) can only offer this account's own
  scope data. An empty account shows “No cloud Music Tree exists yet for this
  account.” and, when legacy data exists, “Earlier Music Tree data on this
  browser is kept unchanged. It is not attached to any account automatically.”
- Marker equality, child IDs and content overlap never grant ownership.
- Every account scope starts with default creature positions (D4).
- Cross-tab: only storage events for this scope's data keys (snapshot,
  positions, owner marker, invalid backups) or a full clear (`key === null`)
  pause the tab. Other scopes, legacy keys and this scope's safety-copy
  bookkeeping (`music-tree:cloud-safety:v1:*`, `music-tree:cloud-safety-latest:v1`)
  are ignored, so two same-account tabs cannot archive each other in a loop. A
  paused tab archives its in-memory copy once per pause, and again only after a
  full clear. The ownership check still runs on every relevant event.
- Fresh State is never archived as a safety copy.
- Logout with unsynced changes (`ready` and not saved, or `conflict`) asks:
  “Some changes are not saved to the cloud yet. They stay on this device for
  this account. Log out anyway?” Cancel changes nothing (D5).

## Ownership contradiction (fail closed)

`CloudApp` runs, in order, before any repository, sync controller or cloud
adapter exists: safe hold → storage available → scoped adapter (UUID check) →
`hasOwnerContradiction(scope, userId)`. A contradiction means the scoped owner
marker exists and names a different account. It renders the static
`BlockedScreen` (“… looks inconsistent, so it is not shown. Nothing was changed
or deleted.”) with no export, import, retry, reload or hydration, and makes no
storage write or cloud call. Logout stays available.

The sync controller re-checks before every `load` (start, “Check cloud again”,
“Reload latest version”, “Retry cloud load”), `retry`, `initialize`,
`installCloud` and external-change pause. On a contradiction it stops (no phase,
no archive, no write) and `CloudApp` replaces the provider subtree with
`BlockedScreen`. Only a remount (sign-out/sign-in or page reload) re-runs the
check. A missing marker is the normal first-use path. Ordinary cloud errors keep
their existing `error`/`conflict` phases with export and retry.

## Safe fallback

The only fallback is `FEATURES.safeHold = true` in `src/featureFlags.ts` (a code
change that needs its own approved release). Sign-in, logout and password
recovery are unchanged; after sign-in only `BlockedScreen` (“temporarily
unavailable”) renders, before any repository exists, and the app makes zero
storage mutations. Reverting to baseline `496bf51` is **not** a fallback: it
restores the cross-account export/adoption leaks and rewrites the legacy
snapshot on load. A corrected roll-forward with `safeHold: false` reads the
retained v2 scopes again; each account sees only its own scope.

## Legacy data and residual risk

Legacy keys stay byte-identical in place; there is no claim, adoption,
archive, index or migration tool (D1 Option B, D2). After the release, no in-app
path reads legacy content. Retained but unreachable in-app:

- legacy snapshots, safety copies (possibly holding earlier unsynced edits),
  latest pointer and invalid backups;
- legacy creature positions.

For a cloud-backed account this changes nothing visible: cloud was already
authoritative at every start. The exposure is a device whose tree was never
migrated to cloud, unsynced edits archived only in legacy safety copies, and
positions. Any later recovery of these needs a separately reviewed procedure.

## Pending release requirements (not completed evidence)

R1–R4 (plan §3.3) are **PENDING** and block the M1.1 release, not local
implementation:

- **R1** each of the three accounts reaches the normal app (cloud tree exists);
- **R2** each browser/device is in the `ready` view with nothing unsaved before
  the switch, or the owner keeps an “Export complete backup” file from it;
- **R3** any device in the `migration` phase is migrated in the current app only
  if the owner confirms it is their own tree, or exported with “Export local
  backup”;
- **R4** users are told positions start at defaults and older browser data is
  kept, so they must not clear browser data.

## Restore procedure (§3.3a, separately gated per case)

Any real restore, export, import or account action needs its own authorization
and an ownership review for that case. The procedure uses existing UI only:

1. The owner signs in.
2. If the account has no cloud state, the owner chooses “Create a new Music Tree”.
3. The owner uses “Import JSON backup” with their own file (existing validation,
   then the existing replace confirmation).
4. The owner waits for “Saved”.

**Unused-tree exemption (review-1 correction; option chosen by the user in the
developer session on 2026-11-27, pending WORK review and PO acceptance).** After
step 2 the app's existing leaf-punishment lifecycle activates a new, empty
ledger, and the restore guard used to reject every backup with a different
activation, so step 3 failed. `restoreBackupJson` now skips the activation check
only when **all** of these hold:

- it is an explicit, confirmed “Import JSON backup” (cloud hydration
  `loadSnapshot` and `reload` keep the full guard);
- the current tree has no history: no practice records, homework, teacher or
  lesson evaluations, completed pieces, concerts, special fruits, stage entries,
  learning cycles, reward reminders, vacations, root awards, parent rewards or
  leaf events;
- the current ledger has no assessed punishment (`events` is empty);
- the backup carries its own valid ledger (a backup without one is still
  refused).

The backup's activation, punishment events and record IDs are kept, and the
existing conditional cloud update saves them. Any tree with history or assessed
punishment keeps the full guard. Evidence: “V13 (§3.3a)” and “V13 negative” in
`src/cloud/CloudGate.isolation.test.tsx`, and “V13 restore guard” in
`src/data/contextIsolation.integration.test.tsx`.

## Tests

- `src/storage/scopedStorage.test.ts`, `src/storage/staticAccess.test.ts`
- `src/data/contextIsolation.integration.test.tsx` (A/B, synthetic guest and tutorial, legacy bundle)
- `src/cloud/CloudGate.isolation.test.tsx` (real `AuthenticatedApp` entry chain with mocked Auth/cloud)
- Shared synthetic fixtures: `src/test/fixtures/populatedContexts.ts`
