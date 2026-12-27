# Music Tree · MVP3

Reconciled local working status · 27 December 2026.

MVP3 makes the handoff from a parent recording practice to a child discovering growth easy to follow. The child's own tree shows what practice actually earned. Preserve the original translucent pastel artwork, adaptive leaf sizing, existing records, account/guest boundaries and reward calculations.

## Authority and how to use this reference

Read [AGENTS.md](../AGENTS.md), the [Development Workflow](ai/DEVELOPMENT_WORKFLOW.md), this reference and the relevant approved decision records before MVP3 work. This document consolidates context and status; it does not override existing instructions or the approved authority hierarchy, establish new product decisions, grant implementation/release permission, or establish acceptance by itself. Resolve material conflicts through the workflow and the owner.

The imported `MVP3 (1).md` was a baseline-only working snapshot. Its claim that no approved MVP3 roadmap was available is outdated: `docs/planning/MVP3-ROADMAP.md` exists in the active MVP3 worktree, and the conversation contains explicit milestone, implementation and viewing-marker approvals. That file's older duplicate-navigation rule is superseded only by the later, explicit read-only handoff decision below. The owner subsequently approved the star-sand refinement and explicitly resumed implementation and verification. Historical status wording does not grant further scope or release permission.

Status terms are separate:

- **Approved:** an explicit owner decision or bounded scope approval exists.
- **Implemented:** the behavior is present in the identified local source. This does not imply acceptance, complete verification or deployment.
- **Partial:** supporting code exists but the requested behavior is incomplete or not connected.
- **Accepted:** the owner explicitly accepted the identified result. Independent review and release authorization remain separate.
- **Deferred:** future direction, excluded from current implementation unless separately scoped and approved.

## Identify the checkout before diagnosing behavior

| Source | Meaning |
| --- | --- |
| Original workspace, `Music Tree`, branch `dev/music-tree-auth-001`, HEAD `be350dd` | Contains unrelated uncommitted account/legal work. Preserve it. It is not the MVP3 implementation checkout. |
| Sibling worktree, `music-tree-mvp3`, branch `dev/mvp3-growth` | Contains the local, uncommitted MVP3 implementation and the approved navigation/visual refinement. Implementation paths below refer to this worktree. |
| Baseline commit `cee1baf1a41da37eac08d3a9e57e21bef73f5820`, source tree `cb49d4fddf13def0dd1032001ebb115f057a6fc6` | Pre-MVP3 source, retained under local tag `pre-mvp3-cee1baf`. The earlier deployment check identified this revision; this documentation task does not reverify current production. |

Run `git worktree list`, `git branch --show-current` and `git status --short` when continuing. The MVP3 branch still has the baseline HEAD plus uncommitted changes: HEAD alone does not identify its implemented behavior. At the baseline, the form has **Save practice** and separate role selection; the active MVP3 form has **Save** and **Save & Show Tree**. The baseline link in the imported document therefore cannot establish a bug in the local MVP3 interaction.

This context reference is mirrored in both local checkouts. Worktree-specific paths and evidence must be inspected in the active worktree; they need not exist in the original checkout. Existing approved decisions are also recorded in [creative-memory decisions](planning/MT-E-PO-DECISIONS.md), [backdated practice](MVP2_BACKDATED_ENTRIES.md), [account isolation](local-data-isolation.md) and [adaptive leaf sizing](planning/ADAPTIVE-LEAF-SIZING-PLAN.md).

## MVP3 milestone and implementation status

| Feature | Approval | Local implementation and evidence | Acceptance / remaining work |
| --- | --- | --- | --- |
| **MVP3.1: shared-device parent/child views** | Explicit implementation approval; owner subsequently authorized 3.2. | Parent-first signed-in dashboard; direct Show tree without saving; Save stays on the form; Save & Show Tree opens the child after local persistence; teacher tools under More with return; child view hides parent/account controls; cancellable two-second parent return with keyboard support; en/de/zh controls. Implemented in `App.tsx`, `CloudApp.tsx`, `FamilyNavigation.tsx` and `family.css`. | **Owner accepted** in chat: “ok accepted. now start the next step”. Independent review was not performed and was not claimed. No MVP3 release authorized or performed in this work. |
| **MVP3.2: initial Melody of Growth implementation** | Explicit next-step authorization after 3.1 acceptance. | `src/growth/` provides discoverable notes and actual rendered leaf growth, present-spirit reactions, optional synthesized sound, keyboard, reduced motion, skip and cleanup. The initial curved flight/trail has been superseded by the approved short star-sand refinement below. Stable growth-event IDs and deterministic leaf slots are reused; the reveal changes presentation, not earnings. | **Owner accepted on 27 December 2026; release requested.** Initial version passed a full suite, lint and build; subsequent refinements below are not covered by that older full-suite result. Independent review and final physical-phone/child feedback remain pending. |
| **Device-local viewing markers** | Separately approved by the owner: per account/child, existing trees baselined on first use; devices remember separately. | `growthMemory.ts` stores a child-specific visual marker through the existing account-scoped adapter. Completed discoveries can be remembered across re-entry; marker failures do not roll back practice. No practice payload or cloud/database schema change. `cloudLocalCache.ts` excludes this visual prefix from cross-tab practice-conflict detection. | Implemented as part of owner-accepted 3.2. This is the bounded exception to the earlier 3.1 no-storage-change scope, not approval for cloud reveal sync, data migration or arbitrary new persistence. |
| **Navigation correction: unchanged, already-saved entry** | Owner explicitly chose “Open the saved tree without writing again”. | Browser reproduction showed that an unchanged saved entry was being rejected as a duplicate; a new successful save already opened the child view. `App.tsx` now recognizes an exact persisted match for Save & Show Tree and opens the tree without another practice write. A changed form still uses the save path; ordinary Save retains its duplicate-write guard. Focused navigation tests and new signed-in pending/offline handoff tests pass. | **Owner accepted on 27 December 2026; release requested.** Final full-suite verification is recorded below. This supersedes the older rule that this already-saved handoff must remain on the parent. Failed/invalid new writes must still stay on the form with an error. |
| **Distinct ambient decoration** | Approved within the focused visual refinement. | A discovery-only decoration flag is connected through `ChildPage.tsx` to `MusicTree.tsx` / `TreeSceneCompanions.tsx`, replacing selected ambient note glyphs with stars. Default rendering and integral tree ornaments are retained. | **Implemented locally, not accepted.** Default artwork remains protected by existing rendering/snapshot tests. |
| **Recognisable notes above the canopy** | Approved: elegant interactive notes, clear spacing/affordances, pastel glow, gentle floating and delicate sparkles. | `GrowthReveal.tsx` uses `growthPresentation.ts` to position the approved floating note design above the actual scaled canopy, with clear spacing and responsive headroom. Noninteractive decorations use subtle stars; the Story control remains separate from the discovery plane. | **Implemented locally, not accepted.** Final physical-phone and child feedback remains pending. |
| **Magical, progressive leaf emergence** | The owner approved the later child-centred plan: retain the note design; quietly dissolve into a short wisp of star sand, with no visible trajectory; concentrate attention on a naturally growing leaf. This supersedes the earlier long descent/trail guideline. | Connected sequence: 0.2 s response, 0.45 s star sand, 0.3 s branch bud, 2.4 s layered unfurl, exactly 2 s post-open glow, then a motionless finish. The later owner feedback explicitly slows the unfurl and removes all finishing sway from the new leaf, neighboring leaves and branch. Original twig, vein, silhouette and facets animate separately inside the preserved artwork/adaptive scale. Few leaves remain individually discoverable; larger queues use batches of at most three, with the next bud starting 0.2 s after the preceding leaf opens. Each leaf is remembered only after its glow completes. | **Implemented locally, not accepted.** Single-leaf sequence is 5.35 s; a three-leaf batch is 11.15 s, with overlapping glows but sequential unfurling. Skip/reduced motion/interruption cleanup remain available. |

The later owner instruction explicitly resumes the approved navigation correction and visual refinement, including implementation, tests and build. It supersedes the documentation-only pause. The owner subsequently accepted the result and explicitly requested committing, pushing to GitHub and deploying on 27 December 2026. This supersedes the earlier prohibition on commits, pushes and deployment. The no-additional-agents instruction remains in force. Independent review is still unperformed; release preparation does not imply that gate has passed.

## Required behavior and preservation boundaries

- New successful **Save & Show Tree** writes must open the same child's updated tree after local persistence, without waiting for cloud completion. **Save** stays with the parent. Pending sync and error reporting remain intact. The approved exact-already-saved handoff is read-only and must not add another practice record or award.
- Today and valid past practice dates are supported. Backdated handoff was included in 3.1 verification; it is not an unresolved product question. Preserve activity dates, audit timestamps, per-day limits and existing eligibility rules. A save does not promise a new leaf: initial leaves, earlier awards and capped drawn foliage must not be re-awarded for animation.
- The reveal uses actual current rendered leaves. Reconcile losses, corrections, stage changes and full canopies against real progress. Taps, repeated taps, skip, reload, interruptions and partial completion must never create, duplicate or delete earned rewards.
- Preserve the tree artwork, seasonal palette, adaptive sizing, spirit ownership/arrival rules, parent rewards, postcards, legal links, authentication, guest navigation and the Welcome-only tutorial. Only the approved discovery-scene decoration and presentation may change in the focused visual revision.
- Parent/child views share one signed-in session. There is no security separation, parent PIN or password prompt. Retain the two-second return control and account/child isolation. Do not add analytics, accounts, pairing or authentication changes.

## Verification, acceptance and recovery

Evidence is local developer verification, not independent review:

| Evidence in the MVP3 worktree | What it establishes |
| --- | --- |
| `artifacts/mvp31-preview/tests-final.json` / `tests-final.log`: 1,532 tests, 97 files; lint/build passed | Earlier 3.1 implementation verification. Owner acceptance was explicit and separate. |
| `artifacts/mvp31-preview/mvp32-final-tests.json` / `mvp32-final-tests.log`: 1,556 tests, 100 files; `--maxWorkers=2 --pool=threads`; lint/build passed | Initial 3.2 verification **before the current navigation/visual revision**. The preceding fork run stalled; the thread retry passed without increasing test timeouts. |
| `artifacts/mvp31-preview/navigation-fix.log`: 27 focused tests passed | Revised already-saved/new-entry handoff, unchanged-write protection, Save duplicate rejection, reload and relevant navigation cases. It is not full-suite, visual-refinement or owner-acceptance evidence. |
| `artifacts/mvp31-preview/refinement-final-corrections.json` / `.log`: 112 tests, 8 files; final lint/build passed | Current navigation, progressive star-sand reveal, actual account entry chain, pending/offline cloud saves, viewing markers, static storage guard and cloud/account isolation. No test timeout was increased. The subsequent complete regression below passes against the final corrected source. |
| `artifacts/mvp31-preview/refinement-complete-tests.json` / `.log`: **1,567 tests, 101 files, all passed**, 731.31 s; `refinement-complete-lint.log` and `refinement-complete-build.log` passed | Navigation and visual refinement verification before the later still-leaf timing correction, on `dev/mvp3-growth`, using two thread workers. Earlier cold-start test waits and the broad static guard match are corrected; the guard remains intact. Frozen application/configuration hashes match after restoring only an incidental snapshot newline rewrite. Developer self-checks only; independent review remains pending; owner subsequently accepted the result and requested release. |
| `artifacts/mvp31-preview/still-leaf-final-tests.log`: **34 tests, 5 files, passed**; `still-leaf-lint.log` and `still-leaf-build.log` passed | Current low-risk timing-only continuation: unfurl 2.4 s; no finishing leaf/neighbor/branch sway. Covers sequential reveals, per-leaf completion, interruption/reload, skip, reduced motion and the storage guard. Full suite was not repeated for this bounded visual correction; earlier complete-suite evidence remains version-specific. Owner accepted the visual result on 27 December 2026. |

Earlier synthetic browser checks covered phone-width/desktop handoff, keyboard discovery, hold-to-return, reload and delayed backdated discovery. The latest reproduction distinguished a duplicate rejection from a successful new save. Browser follow-up calls continued to time out during the refinement, so the final subjective animation quality has not been directly verified in the browser. Physical-device touch/sound quality and a child's unaided discovery still require feedback, without analytics.

The earlier documentation-only reconciliation did not run application suites. The resumed implementation now has the current-source full-suite, lint and build evidence above; do not apply these results to later source changes. The high-risk implementation review remains **requested/pending**; no additional agent was launched. Documentation reconciliation is low risk and uses document/link checks and unchanged-application-byte checks, not a simulated independent review.

Preserve `pre-mvp3-cee1baf` and the existing recovery directory in the original workspace, `artifacts/recovery-mvp31-20261223/`. It contains original draft backups and the accepted 3.1 source checkpoint at `accepted-mvp3.1/`. A `before-navigation-visual-*` checkpoint preserves the source before the latest revision. These source copies are not backups of browser records, backend data or environment settings. Restore source into a fresh directory; never reset shared history, clear storage or replace family records for a UI rollback. No commits, pushes or deployment are authorized by this document.

## Existing features and deferred work

| Area | Reconciled status |
| --- | --- |
| Guest mode and Welcome growth story | Implemented; current feature flags are `safeHold: false`, `guestMode: true`, `tutorial: true`. The 7 December owner decision accepted the Welcome-only demo entry and approved publication. The development-only / awaiting-acceptance paragraphs in [tutorial.md](tutorial.md) are stale, not current enablement facts. This task does not change those historical records or verify current production. |
| Immutable snapshots and Postcard Studio | Snapshot foundation accepted on 4 December. The owner accepted twelve-scene Paper Garden, sharing and the demo-button change on 7 December. Local PNG saving and optional device sharing exist; creative composition stays separate from real practice and progress. See [creative-memory decisions](planning/MT-E-PO-DECISIONS.md) and [Postcard Studio](postcard-studio.md). |
| In-app album, guest IndexedDB memories, private cloud memory records/images, and memory backup/import | **Deferred together** under the later local-file-first decision. The [hybrid storage plan](planning/MT-E-STORAGE-PLAN.md) remains an approved future architecture direction, not implemented cloud memory storage. |
| Music Time Capsule and recorded audio | **Deferred.** The current optional synthesized piano tone is not recording, a capsule, an audio upload or cloud audio storage. |
| The Grand Bloom | **Approved design direction, deferred** pending its own plan/implementation approval. Both Stage 5 and at least 90 actual remaining leaves after losses are required; drawn-leaf caps cannot determine completion. Preserve the further principles/open decisions in [Future Design Topics](planning/FUTURE-DESIGN-TOPICS.md). |
| Dedicated child sessions, device pairing, teacher accounts/invitations, parent PIN | **Outside MVP3 / deferred.** The approved shared-device handoff does not authorize separate identities, pairing, invitations or a PIN. |

## Continuation checklist

1. Re-read this reference and the workflow; identify the actual checkout and current uncommitted changes.
2. Confirm the next owner-authorized scope. Keep navigation correction and visual refinement focused and distinguish partial scaffolding from connected behavior.
3. Before further implementation, inspect the current save path, reveal, viewing markers, geometry and affected tests; preserve checkpoints and unrelated drafts.
4. Verify success, already-saved handoff, invalid/failed writes, pending/offline sync, reload and backdating; then verify note distinction, canopy spacing, progressive timing, reduced motion, skip, interruption/re-entry and unchanged accounting. Use synthetic data for phone/desktop checks.
5. Record checks against the exact source tested. Keep independent review, owner acceptance and any later release authorization separate; never infer one from another.

## Release request · 27 December 2026

The owner explicitly accepted the final slower, still-leaf result and requested committing, pushing and deploying, with care for existing users. The verified production baseline remains `cee1baf1a41da37eac08d3a9e57e21bef73f5820` (successful Pages run `48801945719`). Prepare and publish the isolated development branch first. Preserve the existing source checkpoints and original-workspace drafts. No database migrations, practice-schema changes, resets or reward recalculations are included. Production release still requires resolution of the documented independent-review gate; do not silently launch an agent or claim that developer checks constitute independent review.
