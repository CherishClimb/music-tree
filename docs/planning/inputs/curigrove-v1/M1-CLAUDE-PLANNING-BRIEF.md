# M1 — Claude Code detailed-planning brief

Status: **PO-APPROVED PLANNING SCOPE — Claude Code authorized to prepare the detailed plan. No implementation authorized.**

- Planning task ID: `CURIGROVE-UX-001-PLAN`. Final instruction is prepared in the Music Tree checkout at `.ai/workflow/tasks/CURIGROVE-UX-001-PLAN/instruction.json`; no task activation or launch is performed by preparing it.
- Parent milestone: M1 / `CURIGROVE-UX-001`.
- Intended planner/developer: Claude Code. Independent reviewer and scope owner: WORK.
- Subject-matter risk: **High** — persistent data, authentication boundaries and child-data exposure. **M1.1 is P0 security work.** This brief authorizes no runtime change.
- Target application: **`CherishClimb/music-tree`**, the actual Music Tree checkout. Curigrove is the roadmap/coordinating repository, not a substitute application target.
- Sole authorized planning output, through the existing task delivery/launch flow: Music Tree `docs/planning/CURIGROVE-UX-001-PLAN.md`.

## Objective and approved product boundary

Develop the detailed technical plan for local guest practice, a fully isolated tutorial and account-specific storage, using S01–S04 and the [roadmap](ROADMAP.md). Preserve every existing Music Tree feature, domain rule, authentication/recovery behavior and stored record. Shared production identity is not a dependency of this local milestone.

## Mandatory sequential sub-milestones

Produce one plan with three separately scoped sections in this exact execution order:

1. **M1.1 — Local data isolation and legacy data preservation (P0 security).** Design and later prove account/mode isolation while existing authenticated entry remains protected. Test guest/tutorial contexts with isolated fixtures without enabling their user interfaces. This stage must pass independent WORK review and explicit PO acceptance before Guest Mode can be enabled.
2. **M1.2 — Guest Mode.** Real local guest practice, persistence and warnings. Implementation/enablement depends on accepted M1.1 and separate authorization. Its own independent review and PO acceptance precede M1.3 execution.
3. **M1.3 — Isolated Interactive Tutorial.** Resettable simulation using existing rules and visuals. Implementation depends on accepted M1.2, continuing satisfaction of M1.1 isolation invariants and separate authorization.

Planning all stages is authorized now. Implementing them, enabling guest/tutorial entry or treating plan acceptance as the M1.1 security gate is not. The detailed plan must state these prerequisites explicitly, identify separate checkpoints/reviews and define how incomplete or failed gates keep features disabled.

## Work allowed in the planning task

Read the applicable project/parent/nested instructions, current Shared AI workflow contract, approved V1 reference, accepted M0 baseline and relevant existing code/tests. Verify actual repository, branch, baseline and ownership of current changes before proposing edits. Reuse reliable accepted recovery evidence; do not repeat a repository-wide audit.

Write only the approved detailed-plan document. Do not change application files, install dependencies, execute mutating commands/tests, initialize a task/agent, or change the roadmap's acceptance status. Return unknowns instead of guessing.

## Delivery, review and subsequent authorization

- Shared AI uses its existing `developer` role for Claude's planning work; no planner role or new schema fields are introduced. Writable product scope is only `docs/planning/CURIGROVE-UX-001-PLAN.md`; the normal `developer-result.json` handover exception remains supported.
- Read the approved task-local reference snapshots and their provenance under `docs/planning/inputs/curigrove-v1/`. They bind the supplied V1 reference, this brief and the roadmap to the planning task. Do not modify them, silently refresh them, use unsupported absolute/parent `contextRefs`, or mistake snapshots for a second canonical roadmap.
- Deliver the plan using the existing result/rework cycle. WORK independently reviews it for goal alignment, proposed integration and preservation risks, and a credible verification/rollback strategy. Use manual OpenAI/WORK cross-model review for these High-risk Claude tasks; no automatic reviewer launch or disabled-provider enablement is authorized.
- PO acceptance closes the **planning task only**. It does not authorize implementation or count as passing M1.1. WORK must create separately approved execution tasks with new IDs, referencing accepted plan and prerequisite evidence. Do not reopen this planning ID as implementation.
- M1.1's actual independent security review and explicit PO acceptance must be verified before any M1.2 Guest Mode enablement. A generic completed marker or override without the required security evidence does not satisfy the gate. M1.3 waits for accepted M1.2 and continuing M1.1 isolation checks.
- Existing task/checkpoint/launch/review/acceptance and deployment safeguards remain intact. Do not commit, push or deploy. No Computer Use without separate explicit task-specific PO permission.

## Scope the technical plan must resolve

1. **Guest entry and account continuity:** S01/S04 real local practice without registration, automatic backend identity creation or learning-data upload. Preserve existing authenticated entry, cloud restoration and password recovery. Returning connected users retain their own identity and data. Explain the transition between guest, connected and recovery states, deep links and failure states.
2. **Tutorial isolation:** S03 resettable simulation using existing domain engines/assets and simulated time. No writes to real guest/account stores, no cloud synchronization, no real penalties or practice records. Reusing today's active-repository demo reset is not acceptable isolation.
3. **M1.1 storage boundaries:** strict separation between Guest Mode, Tutorial Mode, account A, account B and every other authenticated account. Inventory and protect historical records, creature positions, cached data, snapshots, owner markers, safety copies, backups, export/import/restore access and pending work. Isolation must cover reads/writes, visible and in-memory state, cross-tab events and late asynchronous results; key names alone are insufficient. Fresh guest mode must not display a previous account's history, cache or backups. Key/remount application state appropriately when context changes.
4. **M1.1 legacy compatibility:** preserve existing snapshot bytes, child/tree/user IDs and schema compatibility. Design a non-destructive local transition with verified ownership and explicit choices; ambiguous-owner data/backups must be retained without being exposed, silently adopted or automatically restored. No blanket clearing, renaming, upload or overwrite of existing storage. Backup enumeration and recovery tools must enforce the same ownership boundaries as active records.
5. **Existing cloud behavior:** preserve validation, explicit initialization/import choices, conditional updates, conflict protection, offline handling and recovery tests. Explain safe switching when there are unsynced edits. New central activation/SSO semantics and cross-product sync are deferred to M2/M3.
6. **UI and access:** visible local-only/save-state warnings, usable storage-failure behavior, keyboard/mobile access and a DE/EN/ZH string strategy. Keep account/sync controls appropriate to parent/account surfaces; preserve existing product visuals and gameplay.

Read relevant interfaces first: `src/main.tsx`, `src/auth/AuthenticatedApp.tsx`, `src/auth/AuthGate.tsx`, existing login/recovery files, `src/App.tsx`, `src/data/localRepository.ts`, cloud state/cache/sync adapters and `src/cloud/CloudGate.tsx`. Trace direct repository consumers (TeacherPage, ChildPage, MusicFriends, ParentDataTools, VacationManager, ParentStageProgress) and the leaf lifecycle. Claude owns the exact proposed file changes and injection/storage design; these are interfaces to inspect, not permission to refactor them now.

## Explicit non-scope

- Production Supabase settings, users, passwords, sessions, RLS, schema, data or hosting changes; real recovery emails or account testing.
- Shared SSO, a central account host, OAuth client registration, Go implementation or backend anonymous guest accounts.
- Changes to growth/reward/holiday/penalty formulas, artwork redesign, new family/teacher authorization systems, billing or premium restrictions.
- Destructive storage cleanup, automatic guest/account or cross-child merges, cloud record migration, dependency installation, commits, pushes, branch changes or deployments.

## Dependencies and parallel work

- Accepted M0 and approved V1 product decisions; actual source and existing authentication/cloud documentation.
- Existing recovery task remains completed and protected. Do not reopen or replace it.
- M1 planning and later approved local work can proceed independently of M2-F. A contract for optional account connection must be agreed before M3; production SSO cannot be presumed.
- Within M1, execution is strictly M1.1 → M1.2 → M1.3. M1.1 independent review and explicit PO acceptance are hard prerequisites to Guest Mode enablement. A self-check or accepted technical plan does not satisfy that gate.
- Existing uncommitted changes must be attributed and preserved. If the baseline changed materially, report affected assumptions and revise the plan rather than overwriting work.

## Planning acceptance criteria

- **M1-P01:** exact target repository/baseline, authority, current behavior and evidence gaps are recorded.
- **M1-P02:** separate M1.1/M1.2/M1.3 sections give exact file-level steps, dependencies, scope/non-scope, test/evidence requirements, checkpoints and rollback. The guest/tutorial/account state model and all storage categories are specified.
- **M1-P03:** existing user IDs, credentials, record links, backups, local snapshots and recovery behavior have explicit preservation invariants and compatibility tests.
- **M1-P04:** tutorial reset/time simulation cannot touch or synchronize real state; guest mode cannot expose account caches or create a backend identity.
- **M1-P05:** provide an explicit isolation matrix for guest ↔ tutorial, guest/tutorial ↔ each account, and account A ↔ B. Use populated historical records, creature positions, caches and backups, with assertions for reads, writes, rendering, enumeration, import/export/restore and late responses. Include refresh, multi-tab, storage unavailable/quota, ambiguous legacy ownership, unsynced changes, failure/cancel paths and existing auth/cloud/recovery/domain regressions.
- **M1-P06:** map S01–S04 and primary J01–J03/J06/J14/J17/J18; identify J04/J05/J12/J15 integration obligations and what remains for M2/M3. Do not claim M1 satisfies cross-product SSO scenarios.
- **M1-P07:** include accessibility/localization/visual evidence requirements, checkpoint sequence, effort range, review gates, staged rollback and recovery of any new local data after rollback.
- **M1-P08:** distinguish tests proposed from tests executed. Return the plan to WORK for independent review and PO acceptance; no implementation starts from accepting a planning deliverable alone.
- **M1-P09:** state the P0 security gate verbatim in substance: Guest Mode cannot be enabled until M1.1 implementation passes independent review and explicit PO acceptance. Preserve proof of that gate separately from planning approval. Keep tutorial execution behind accepted M1.2 and continuing M1.1 isolation checks.
- **M1-P10:** define a fail-closed/rollback path that keeps guest/tutorial unavailable if isolation or legacy preservation fails, retains recoverable data and restores the previously safe account/recovery experience. No rollback may expose another context's records or backups.

## Handover and stop

Return the plan path, scoped file inventory, source/evidence references, risk assessment, unresolved decisions, verification matrix and rollback. Explicitly state that no application, production configuration or data changed. Stop for WORK review and PO approval. A later implementation instruction is a separate authorization.
