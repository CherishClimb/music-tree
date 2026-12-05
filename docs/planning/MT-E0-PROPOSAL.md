# MT-E0 shared snapshot implementation proposal

Date: 2026-11-29 (Europe/Berlin).
Status: scope and acceptance criteria explicitly approved by PO in the subsequent chat instruction on 2026-11-29. Execution has not started. Prepare the scoped Claude instruction only after the PO's M1-3 sequencing condition is satisfied; normal intake and launch gates remain intact.

**Update 2026-12-04.** The M1.3-R1 hold is cleared (see [current baseline and status](#current-baseline-and-status-2026-12-04)). MT-E0 was implemented under `MUSIC-TREE-MT-E0-IMPL-001` from baseline `5494e6fa9e41d87caca08aeb90b8e7778efaed97`; it is **not accepted**. Independent WORK review and PO acceptance are pending. Implemented API, guarantees and evidence: [Music Tree snapshots](../tree-snapshots.md).

**Later update 2026-12-04.** MT-E0 is **accepted** (report accepted 2026-12-04T12:09:11.554Z; independent review 2 Accept). Its first consumer, Postcard Studio (E1.1), is implemented under `MUSIC-TREE-MT-E1-1-IMPL-001` and pending review; see [Postcard Studio](../postcard-studio.md).

## Alignment and execution gate

**Pre-development outcome: ALIGNED.** A shared immutable visual snapshot directly supports the [approved creative memories decisions](MT-E-PO-DECISIONS.md). It avoids separate postcard/capsule capture logic, preserves authentic progress and leaves persistence to MT-E1.2 and MT-E2.1.

Storage revision: the PO's Hybrid Storage decision supersedes the local-only product direction. Follow the [hybrid storage and dependency plan](MT-E-STORAGE-PLAN.md). E0 remains an in-memory capture/rendering foundation: structured snapshot data and PNG output must be usable by either a later private account store or guest-local store, with no storage credentials, object URLs, audio bytes or browser-specific paths embedded in the snapshot. Owner authorization belongs to the later record envelope and storage boundary, not to the child's reusable visual payload. E0 does not require cloud provisioning or audio storage.

MT-E0 execution must wait for the necessary M1.2-R1 correction, passing independent review and explicit PO acceptance. Subsequent verification on 2026-11-29 found the task's `report.json` status `accepted` with `acceptedAt: 2026-11-29T20:28:11.529Z` and a matching `completed.json`. Read the latest independent review alongside that acceptance; the earlier review-1 Request Changes is historical, not the current acceptance state. These are inspected task records, not a new source regression run. The focused prerequisite evidence and M1-3 sequencing distinction are recorded in [PO decisions](MT-E-PO-DECISIONS.md#mt-e0-scope-approval-and-prerequisite-check).

No dependency on unrelated M1.3-R1 tutorial improvements is added. Recheck the accepted source baseline and shared-file ownership immediately before later implementation. Do not replace the active M1 task or launch another developer while its source ownership is unresolved.

Risk: **high**, because capturing and rendering child data must preserve account/guest isolation even though E0 introduces no persistent writes. Independent WORK review: **requested/pending for the future implementation acceptance gate; not launched or completed**. No new developer process was launched. Reuse the existing Claude development assignment through separately authorized intake; this proposal does not dispatch it.

Long-term alignment cannot be fully verified beyond the approved M1/V1 context and the new PO decisions. Future persistence/retention details and production policies remain outside the evidence available for this bounded foundation.

## Objective and delivered value

Provide one small, read-only capture and rendering path that produces a detached structured snapshot and a PNG of the child's actual Music Tree scene. Both future features can use it without reading live data during historical rendering.

E0 is a foundation with a testable visual result, not a new child-facing screen. A test-only preview demonstrates the original tree, avatar and actual visible musical friends. There is no empty album, placeholder button or unfinished studio added to the product.

## Included scope

### 1. Detached snapshot contract

Use one explicit versioned plain-data type with capture timestamp and local calendar date. Capture only what the scene and its accessible description need:

- Actual stage and resolved visual tree state, including visible leaf count, flowers, fruits, glow and current creature/inactivity appearance.
- Actual earned/visible leaf summary and relevant achievement/completed-piece display information. Do not copy raw practice history or unrelated notes to preserve a visual scene.
- Current avatar ID; omit the child's display name from the image by default.
- Owned creature IDs and captured visibility/slots/normalized positions, distinguishing ownership from actual visitors. Do not unlock, acknowledge arrivals, send home or reposition any real creature.
- Relevant parent-reward/fruit display data, including existing status, limited to what is needed to reproduce the scene.

Resolve the visual state using the same existing leaf, vacation and inactivity rules as ChildPage at the capture date. `getTreeState()` alone is insufficient: ChildPage replaces its leaf count with `getLeafState(date).visibleLeafCount` and applies the existing vacation/inactivity presentation. Preserve the original stage-specific leaf/fruit clustering; do not force every represented item into a new visible ornament.

*2026-12-04: the leaf-clustering sentence is superseded by the accepted adaptive renderer (`MUSIC-TREE-ADAPTIVE-LEAF-SIZING-IMPL-001`): stage limits 28/42/54/75/87, a frozen final canopy above each limit, no bunches or numerical tree badges. The snapshot keeps the exact remaining balance N separately from the drawn leaves. Existing Music Fruit rendering is unchanged.*

Capture synchronous getters into a detached copy before starting asset loading or PNG work. The typed snapshot is deeply readonly; deep-freeze the created object so accidental nested mutation fails during development/tests. Validation checks the version, dates, finite values, known artwork IDs and bounded positions without silently upgrading, normalizing away or replacing invalid source content. Reject unsupported versions without discarding the caller's input.

No full `PersistedState` clone, reward recalculation, backup hydration, migration or new domain engine is needed. The snapshot is not accepted as a practice backup and has no route to `loadSnapshot` or live import.

### 2. Repository-free historical scene

Render from the detached snapshot only. Reuse MusicTree, its leaf/fruit components, CreatureIllustration, AvatarIllustration and existing artwork/styles. Keep the existing winter scene in E0; selectable scenery and decorations belong to E1.1.

MusicFriends currently combines live repository access, placement writes and controls. Create only the small static composition needed for captured visitors; reuse existing placement definitions/styles where practical. Do not emulate a writable repository or instantiate a repository for historical viewing. Captured visitors must not trigger arrival acknowledgments, reward actions, timers that change progress or live storage subscriptions.

Use the existing per-instance `idPrefix` for every captured tree. Historical and live trees can coexist without shared SVG paint references. Preserve all current default caller output and rendering snapshots. The captured scene is static; freeze animation for PNG generation and honor reduced motion in the test preview.

### 3. PNG generation in memory

Generate a fixed portrait PNG at a proposed 800 x 920 pixels using existing local artwork and browser SVG/canvas facilities. The size is an implementation detail for this foundation, not a new postcard-format product commitment.

Wait for required assets and fonts, resolve inherited CSS/SVG paint references, and make the composed image self-contained before rasterization. Include the actual tree, captured avatar and visible creatures in their captured placements. Do not capture the surrounding application, profile banner or practice forms. Use the same snapshot for structured output and PNG even if live progress changes during rendering.

Return the snapshot and PNG Blob together only after successful rendering. Treat failure as an explicit error, not a successful partial capture. Preserve the caller's live state and revoke temporary object URLs on success, failure, cancellation and unmount. No remote rendering service, new dependency or persistent image cache.

The PNG is the future historical appearance artifact; structured data supports composition and accessible descriptions. Future artwork changes must not overwrite that image. Exact archival appearance is provided by the PNG, not a promise that future code rerendering structured data will be pixel-identical. E0 itself stores neither output.

### 4. Context and cancellation boundary

The capture entry accepts the current eligible context and a narrow read-only source interface. Guest and authenticated-account captures require an already resolved, usable source. Welcome samples, tutorial, safe-hold, failed-load/ownership-blocked and developer-preview data are ineligible. Never infer context from the repeated `child_001` ID, names or profile content.

Check eligibility before source reads. Associate each asynchronous capture with its originating mounted context, and cancel/discard its result on logout, account/mode switch, blocking transition or unmount. Recheck the context before delivering output. An untrusted context label is not a security boundary: tests must exercise cancellation against the real keyed provider/entry lifecycle using synthetic data. E0 adds no public capture control or auth-gate behavior.

## Proposed file boundary

New implementation files, subject to final approval and accepted-baseline recheck:

- `src/memories/treeSnapshot.ts` and focused tests: contract, validation and read-only capture.
- `src/memories/SnapshotScene.tsx`, scoped styling and focused tests: static composition using original artwork.
- `src/memories/snapshotImage.ts` and focused tests: self-contained composition, rasterization and cleanup.
- A test-only scene/capture fixture and context-isolation integration tests in the same feature folder.
- `docs/tree-snapshots.md`: actual E0 API, guarantees and verification limits after implementation.

Existing files are read-only context by default: `src/pages/ChildPage.tsx`, `src/data/localRepository.ts`, `src/data/RepositoryProvider.tsx`, `src/storage/scopedStorage.ts`, `src/components/tree/**`, `src/components/creatures/**`, `src/components/profile/AvatarIllustration.tsx`, domain selectors and current isolation fixtures. Do not change these, global CSS, dependencies or test infrastructure merely to simplify export. If a minimal shared renderer adjustment proves necessary, present the exact cause and scope for renewed approval before editing it.

## Exclusions

No studio UI, album, scenery selector, decorations, postcards, downloads/sharing, capsules, recording, microphone permission, opening dates, IndexedDB/localStorage writes, cloud/schema/RLS changes, new auth or parental verification, export/import workflow, production feature enablement or deployment. Audio's approved proposed limits remain 120 seconds and 5 MB for E2.1; they introduce no E0 implementation.

Hybrid persistence and memory export/import remain required later: private account records/snapshots/images and guest-local content in E1.2; capsule persistence and exclusively local IndexedDB audio in E2.1. E0 validates its standalone snapshot shape to support that work, but does not choose a database schema or claim existing practice exports contain memories. Capsule metadata/image availability must later remain independent of local recording availability.

## Acceptance and proportionate verification

| Area | Required evidence before E0 acceptance |
| --- | --- |
| Authentic progress | Synthetic fixtures across stages 1-5; actual visible versus earned leaves, leaf loss, vacations/inactivity, fruit clusters, reward status, unlocked creatures and positions match the existing live presentation. No developer-preview override or artificial unlock. |
| Immutability | Live mutations after capture leave all nested snapshot data unchanged. Captured data and PNG belong to the same capture. Reopening renders without live repository access or time-based recalculation. |
| Isolation | Populated guest/account A/account B/legacy scopes remain byte-identical. Tutorial and blocked states cause zero capture source reads/output. Real entry/provider transition tests discard late A/guest image results after switch, logout, block or unmount. |
| No side effects | Record repository calls, storage writes/removals, cloud calls and lifecycle behavior. Capture/render adds zero persistent mutations or network uploads; account for legitimate background work using an unchanged control. |
| Rendering | Live plus two captured trees have distinct SVG IDs and local references. Original default renderer assertions remain unchanged. Avatar, translucency, creatures and placements appear correctly in the generated PNG, not just in DOM markup. |
| Failure/cleanup | Reject invalid/unsupported data and unreadable positions; test failed assets/rasterization, cancellation and URL cleanup. No fallback sample tree, blank successful PNG or partial-success output. |
| Visual quality | Inspect a synthetic stage-1 and populated mature-tree PNG and compare with their source scenes. Check 390px and 1280px preview fit, no clipping, real leaf gradients/glow and deterministic static output. Use permitted programmatic browser checks; screenshots/Computer Use need the project's separate authorization. Disclose unavailable visual evidence. |

During implementation run focused snapshot, rendering and context tests. At this high-risk milestone's acceptance boundary run `npm test -- --maxWorkers=2`, `npm run lint`, both TypeScript project checks, `npm run build` and scoped whitespace checks, including new untracked files. Use the existing permitted browser harness when available; if PNG verification requires a new dependency/tool permission, report the specific need instead of installing one or accepting markup-only evidence.

These are future acceptance checks, not executed results. Historical M1 review results are prerequisite evidence only; they do not prove a future E0 change passes. Independent WORK review must examine alignment, actual implementation/integration and verification/risk before PO acceptance.

## Stop conditions and next decision

Stop before implementation if M1.2-R1 correction/acceptance is missing, the accepted source baseline or ownership is unclear, or the proposed files overlap active edits. Preserve existing byte backups; create the normal scoped recoverable baseline only through separately authorized execution.

Stop during later implementation for any need to change rewards/growth, auth/data/storage behavior, default live-tree output, dependencies, live user data or the approved file boundary. Also stop for a cross-context result, persistent mutation or failure to faithfully render original assets. Return with the smallest concrete correction proposal.

PO approved this MT-E0 scope and acceptance criteria and explicitly clarified: wait for **M1.3-R1 implementation acceptance** before preparing the scoped Claude instruction. No further comprehensive architecture or cross-model plan review is requested. Retain focused independent implementation review before PO acceptance. Approval does not itself launch a developer; normal execution approval remains separate. Finish after E0 evidence and handover; do not activate E1.1 or accept E0 on the PO's behalf.

## Context examined and evidence limits

Read/reused: AGENTS.md, CLAUDE.md and docs/ai/DEVELOPMENT_WORKFLOW.md; current ACTIVE_TASK; coordinating `C:/Users/viven/Desktop/Website Curigrove/docs/account-architecture/ROADMAP.md`; prior M1 acceptance/review context; M1.2-R1 review-1; the new PO approval; ChildPage, MusicTree/idPrefix tests, MusicFriends, RepositoryProvider, localRepository types/getters, scoped storage and existing domain/artwork interfaces.

Repository identity previously verified and reused for planning: `dev/music-tree-auth-001`, HEAD `496bf515413033f2fe6a7e8f7b6229e80e00a43c`. Working-tree/index state was inspected again for this documentation task: many pre-existing tracked/untracked changes, no staged changes. No application tests, live data inspection, browser actions or independent implementation review were performed for this documentation-only proposal. No new task engine record or acceptance marker was created.

## Current baseline and status (2026-12-04)

- **Baseline.** Accepted and published `5494e6fa9e41d87caca08aeb90b8e7778efaed97` on `dev/music-tree-auth-001` (supersedes the 2026-11-29 planning identity above). Before implementation the tracked tree had no modifications; only local `.ai/` records and `docs/ai/ACTIVE_TASK.md` were untracked.
- **Hold cleared.** `MUSIC-TREE-M1-3-R1-IMPL-001/report.json` is `accepted` (2026-11-30T20:32:08.842Z) with a matching completion marker. The renderer fix, Welcome refinement and adaptive leaf sizing tasks are also accepted. These are inspected task records, not new regression runs.
- **Rendering.** Captures reuse the accepted renderer unchanged: adaptive leaf sizing as noted above, the 2-leaf new-tree baseline (version 3) and every saved baseline without normalization.
- **Implementation.** Delivered within the approved file boundary (`src/memories/**` and these documents); no existing source, style, test, dependency or configuration file changed. Review 1 (cross-model) found no required changes and could not verify only the real browser PNG export; that export was verified in headless Chrome on 2026-12-04 with PO authorization (cycle 2). Safari and real devices remain unverified; see [Music Tree snapshots](../tree-snapshots.md#verification-and-evidence).
- **Next.** Follow-up independent WORK review of cycle 2 (high risk), then PO acceptance. Postcard Studio (E1.1) is the next priority after acceptance and needs its own authorization; Time Capsule remains deferred.
