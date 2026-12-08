# Music Tree snapshots (MT-E0)

Task `MUSIC-TREE-MT-E0-IMPL-001`, implementing the PO-approved
[MT-E0 proposal](planning/MT-E0-PROPOSAL.md) under the
[creative memories decisions](planning/MT-E-PO-DECISIONS.md) and the
[hybrid storage plan](planning/MT-E-STORAGE-PLAN.md).
**Status: accepted** (2026-12-04T12:09:11.554Z, after independent review 2:
Accept). Review 1 had returned Cannot Verify only because the real browser PNG
export was unverified; that export was verified in headless Chrome on
2026-12-04 (cycle 2, see [Verification](#verification-and-evidence)).

MT-E0 is a foundation for Postcard Studio (E1.1) and the Music Time Capsule
(E2.1). It adds no screen, button, album, storage, upload or feature flag of
its own. Its first caller is [Postcard Studio](postcard-studio.md) (E1.1,
implemented, pending review), which uses `useTreeMemoryCapture` and
`rasterizeWithCanvas` unchanged.

## What it does

One capture reads the child's current Music Tree scene once, synchronously,
into a small detached **snapshot** (versioned plain data) and renders that same
snapshot to an in-memory **PNG Blob** (800 × 920 portrait). Both are returned
together only after every step succeeded. Nothing is stored, cached or sent.

| Module | Purpose |
| --- | --- |
| `src/memories/treeSnapshot.ts` | Snapshot type (version 1), `captureTreeSnapshot`, `validateTreeSnapshot`, `assertSnapshotContextEligible`, `deepFreeze`, `describeTreeSnapshot`, render adapters. |
| `src/memories/SnapshotScene.tsx`, `treeSnapshot.css`, `sceneBackdrop.ts` | Static, repository-free historical scene. |
| `src/memories/snapshotImage.ts` | `renderTreeSnapshotPng`: offscreen render, self-contained SVG composition, canvas rasterization, cleanup. |
| `src/memories/treeMemoryCapture.ts` | `captureTreeMemory` (snapshot + PNG from one read) and `useTreeMemoryCapture` (lifetime binding to the mounted provider). |
| `src/memories/testing/snapshotFixtures.ts` | Synthetic, test-only scenes and snapshots. |

## Snapshot contract (version 1)

`kind: 'music-tree-snapshot'`, `version: 1`, `capturedAt` (ISO UTC instant),
`localDate` (the local calendar date the scene was resolved for) and
`scene: 'winter'`, plus:

| Field | Content |
| --- | --- |
| `tree` | `stage` 1–5, `flowerCount`, `fruitCount` (completed-piece Music Fruits), `glowLevel` after vacation/inactivity dimming, `nibbler` (`watching` only while a leaf loss is imminent). |
| `leaves` | `earned` (lifetime), `visible` (the exact remaining balance N that MusicTree receives), `drawn` (what the accepted renderer drew for N), `finalCanopy` (N above the stage's visual capacity). |
| `conditions` | `vacationDay`, `inactiveDays`, `leafLossImminent`: why the scene looks as it does. |
| `avatar` | `avatarId`. |
| `creatures` | `owned` IDs (ownership) and `visitors` (actually visiting: `creatureId`, `slot`, saved normalized `position` or null, `arriving` for an unacknowledged arrival). |
| `rewardFruits` | `fruitType`, `fruitSlotId`, `status` per parent reward, in render order. |

Deliberately **not** included: the child's display name, child/owner/account
IDs, practice records or notes, reward or piece text, homework, ledgers,
object URLs, artwork URLs and device paths. Authorization and ownership belong
to the later memory-record envelope (E1.2), not this reusable visual payload.

`validateTreeSnapshot(input)` checks the exact field set at every level (unknown
fields are rejected), the kind and version (no silent upgrade), the instant and
calendar date and their consistency, finite whole-number ranges, the leaf
relationships (`visible ≤ earned`, `drawn ≤ visible`, `finalCanopy ⇔ drawn < visible`),
known avatar/creature/fruit IDs and slots, unique visitors/slots, at most one
arrival, and positions within [0, 1]. Invalid data throws
`TreeSnapshotValidationError`; the input is never modified. A valid result is a
new deep-frozen copy (`DeepReadonly` type plus `Object.freeze` throughout).

## Same appearance as the child's page

`captureTreeSnapshot(context, source, { now?, timeZone? })` resolves the scene
exactly as `ChildPage` does for its date, using the existing selectors without
recalculating or awarding anything: `getLeafState(date).visibleLeafCount`
(applied leaf loss included), the vacation-day/inactivity presentation
(`deriveInactivityTreeState`), the read-only `isLeafLossImminent` warning on
the ledger's own time zone, the clamped stage, flowers, fruits, parent rewards,
and the visiting friends from `selectVisibleCreatures` with saved positions.
It never acknowledges an arrival, shows, hides or moves a friend, or writes.

The source is `TreeSnapshotSource`, a `Pick` of nine synchronous repository
getters. Each returns its own copy, and validation copies again, so the result
shares nothing with live state.

Leaf sizing is the accepted adaptive renderer: limits 28/42/54/75/87, frozen
final canopy above each limit, no bunches or numerical badges. Leaf colours are
those of the season of `localDate` (`src/domain/season.ts`); nothing about the
season is stored in the snapshot. The 2-leaf new
tree (baseline version 3) and every saved baseline (12, 16, 29, …) are captured
as stored, without normalization. Fruit rendering is unchanged.

## Contexts and lifetime

The caller supplies the already resolved context from trusted entry code:
`{ kind: 'account', userId, status }` or `{ kind: 'guest', status }`.
`assertSnapshotContextEligible` runs before the first source read and rejects
Welcome samples, the tutorial, developer previews, the safe hold, failed or
blocked loads and every status other than `ready`, plus an account ID that is
not a UUID. Identity is never inferred from names or the repeated child ID.

`useTreeMemoryCapture(context)` must run inside the existing keyed
`RepositoryProvider`. It binds each capture to that provider's repository and
the context's key. Logout, an account or mode switch, a blocking transition
(each unmounts the provider's subtree), the context becoming ineligible, or
unmount aborts every capture in flight; delivery is checked once more against
the same binding. A cancelled capture rejects with
`TreeSnapshotCancelledError` and delivers nothing. Wiring a trusted context
source into the application belongs to E1.1; E0 changes no entry, auth or
provider code.

## Static scene

`SnapshotScene` renders from the snapshot only: the unchanged `MusicTree`
(winter scene, leaves, fruits, reward fruits, scene companions),
`CreatureIllustration` in the live slot/placement classes from
`creatures.css`, and `AvatarIllustration` as a corner badge. No callbacks are
passed, so nothing is interactive; there is no repository, subscription,
timer or arrival message. It renders outside any provider. Every instance owns
an SVG namespace (`idPrefix`, default derived from `useId`), so a live tree and
any number of captured trees coexist. Animation is frozen unless the test-only
`motion="preview"` is set, and `prefers-reduced-motion` still freezes it.
The backdrop reproduces the child page's background layers as SVG paint; a test
compares its values with `index.css`.

## PNG generation

`renderTreeSnapshotPng(snapshot, { signal })`:

1. Revalidates the snapshot, then renders `SnapshotScene` into an inert
   offscreen host 620 px wide: the live desktop tree width
   (`.child-tree-scene .music-tree { width: min(100%, 620px) }`), so the
   existing placement CSS gives the same proportions as on a desktop screen.
2. Awaits `document.fonts.ready` and embeds each visiting friend's local
   artwork as a `data:` URL (same-origin or Vite-inlined only; no remote fetch).
3. Composes one SVG document: backdrop, tree, friends (each arrival halo just
   behind its friend) and avatar at their laid-out rectangles. Computed CSS is
   written inline, so SVG paint custom properties are resolved; every
   `url(…)` is localized to an ID inside the document or the render fails. The
   tree's CSS drop shadow moves to a wrapper group. The viewBox is the layout
   size; the output is 800 × 920.
4. Draws it once on a canvas and encodes `image/png`. A failed image load,
   missing 2D context, tainted canvas, transparent or single-colour canvas, or
   empty/non-PNG encoding is a `TreeSnapshotRenderError`.

Every exit (success, error, cancellation) revokes the temporary object URL(s),
unmounts the React root and removes the host. There is no fallback tree, no
partial result, no remote renderer, new dependency or image cache.

**Guarantee.** The PNG is the historical appearance artifact. The structured
snapshot supports composition and accessible descriptions; future renderer
changes are not promised to reproduce identical pixels from it.

## Subject capture

Added for the [Postcard Studio redesign](postcard-studio.md) (accepted 2026-12-07).
`captureTreeMemory(…, { subject: true })` returns the same captured tree on a
transparent ground, for a card that paints its own season. The default capture
is unchanged.

- **Kept, exactly as rendered:** trunk, branches, leaves, flowers, fruits, the
  child and the visiting friends.
- **Left out:** page backdrop, avatar badge, the tree's winter sky, snow banks,
  sparkles, auras and flat ground shadow, and the arrival glow.
- **Two pictures from one scene** (1000 × 1150): `png` without the snowman,
  `winterPng` with it. They are the same picture for a tree that has no snowman.
- Trees in stages 1 and 2 without visiting friends are shown larger.
- A friend in the default lower-right place stands at the edge, not in front of
  the child. Friends the child has placed are not moved.

Both kinds of capture now use the normal friend heights on phones. Before, the
live view's small-screen rule put every unplaced friend at one height.

## Verification and evidence

Synthetic data only. Focused tests (`src/memories`, 4 files, 122 tests):

| File | Covers |
| --- | --- |
| `treeSnapshot.test.ts` | Eligibility with zero source reads (11 ineligible contexts); the exact getter set; resolved stage/leaf/fruit/reward/friend values; final canopies on all 5 stages; 2-leaf start and saved 12/16/16/29 baselines; vacation, inactivity, applied and imminent leaf loss; no names, notes, reward text, IDs or URLs; zero writes, persistence notifications or creature changes; deep freeze and independence from later live changes; 30 invalid inputs rejected without modifying them. |
| `SnapshotScene.test.tsx` | Captured tree markup equals the live `ChildPage` tree (interaction-only markup and namespace ignored) for every fixture, vacation, inactivity, an arrival, and the populated leaf-loss tree over ten days including the watching nibbler; friends' classes/positions equal the live ones; no controls; no time recalculation; ID isolation of a live and two captured trees; backdrop/halo constants against the live CSS. |
| `snapshotImage.test.tsx` | Composed SVG is well-formed, self-contained (no external, `blob:` or path references, no classes), layered in painting order, sentinel-free; computed CSS inlining and filter wrapper; URL localization; layout, asset, rasterization, empty and non-PNG failures; cancellation before, during asset load and during rasterization; URL revocation and host removal on every exit; canvas rasterizer and asset loader with browser doubles. |
| `captureLifecycle.integration.test.tsx` | Real `AuthenticatedApp` → `AuthGate` → `CloudApp`/`GuestEntry` → `RepositoryProvider` chains with a probe in place of App: A and guest captures deliver only their own scene with byte-identical A/B/guest/legacy scopes and backups and zero storage or cloud writes (with an idle control); logout, A → B switch, ownership block, unmount, guest pause and guest → sign-in each cancel an in-flight capture; safe hold mounts nothing; ineligible contexts never read the source. |

Offline visual evidence: `.ai/workflow/tasks/MUSIC-TREE-MT-E0-IMPL-001/evidence/visual/`
holds server-rendered scene sheets at 390 px and 1280 px (seven synthetic
captures: all five stages, the 2-leaf start, normal/high/exceptional counts,
final canopies, visitors, an arrival, reward fruits) next to a default live
tree, with `sheet-stats.json` (0 duplicate IDs, 0 unresolved references,
0 leaked sentinels, 11 embedded friends). These show the composition, **not**
the PNG, and are not a browser check.

**Real browser export (cycle 2, PO-authorized 2026-12-04).** The harness in
`evidence/harness/browser-png/` runs the unmodified pipeline in local headless
Chrome 158 (temporary 127.0.0.1 Vite server without the project config or `.env`;
fresh throwaway profile, deleted afterwards; synthetic data only). Results in
`evidence/browser-png/browser-report.json`:

- 12 synthetic captures (all five stages, the 2-leaf start, normal, high and
  exceptional counts, final canopies on every stage, a dimmed inactive tree,
  visitors with saved positions and an arrival, reward fruits, avatars) each
  exported a valid 800 × 920 `image/png`, fully opaque, with no sentinel text
  in its bytes.
- Each PNG was compared with a browser screenshot of the same live scene at the
  same size: mean channel difference ≤ 1.21/255, strongly differing pixels
  ≤ 0.07 %. The diff images show anti-aliased edges only: no missing,
  clipped, shifted or recoloured layer, and gradients, glow, translucency,
  avatar and friends are present.
- Cancellation right after starting and during rendering both rejected as
  cancelled; 14 of 14 temporary URLs were revoked and no offscreen host remained.
- Side-by-side sheets (live scene and exported PNG) at 390 px and 1280 px
  (`sheet-*.png`) show 0 broken images and 0 duplicate IDs with prefixed
  captured trees and an unprefixed live tree on one page. No console errors
  or warnings.

The PNG is the fixed 620 px desktop composition at every viewport; on a narrow
screen the live scene reflows (creatures are relatively larger) while the PNG
does not. **Still unverified:** Safari/WebKit, Firefox, real mobile devices and
high-DPI output (the PNG is always 800 × 920).
