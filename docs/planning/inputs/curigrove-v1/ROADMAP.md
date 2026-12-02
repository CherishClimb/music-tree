# Curigrove account and guest-experience roadmap

Updated: 2026-11-26. Owner: Product Owner (PO). Milestone definition and scope: WORK.

## Authority and approval status

- The PO approved the product-level User Journey & Account Architecture V1 and accepted M0's findings as the technical discovery baseline.
- The PO approved both planning-only task scopes and authorized Claude Code to prepare their detailed technical plans. This approval does not authorize implementation, feasibility experiments, production configuration changes or deployment. Task delivery/launch remains subject to the existing Shared AI flow; no launch is recorded by this document.
- Mandatory PO addition: M1 executes sequentially as **M1.1 local data isolation and legacy preservation → M1.2 Guest Mode → M1.3 isolated interactive tutorial**. M1.1 is **P0 security work** and must pass independent review and explicit PO acceptance before Guest Mode can be enabled.
- The proposed OAuth/OIDC production architecture is **not approved**. Discovery metadata and documentation establish a candidate, not verified production suitability.
- Product reference: supplied `Curigrove_User_Journey_V1.html`, screens S01–S12 and scenarios J01–J18. SHA-256: `ce17c2c237e535425a00f6573059e6c5488f8f3b3dc84eff2ae9cf504fa61ca4`.
- This document records product/milestone decisions. It supplements existing project instructions and Shared AI Programmer; it is not another workflow system or permission to replace an active task.

## Accepted M0 discovery baseline

Music Tree uses React/TypeScript/Vite and Supabase Auth. Audited application baseline: `CherishClimb/music-tree`, commit `496bf515413033f2fe6a7e8f7b6229e80e00a43c`, also published on `master` at audit time. Existing password recovery is accepted and must be preserved. Previously observed live results are PO-reported; expiry timing and private records were not independently inspected by the agent.

The current entry requires authentication and cloud resolution before mounting the editable application. The repository factory and domain logic are reusable, but UI consumers import a shared repository singleton. Guest access cannot safely be enabled simply by removing the gate.

The client expects owner-linked `music_trees` and `music_tree_states` tables. Local storage includes `music-tree:mvp:v1`, creature positions, a cloud-owner marker and safety copies. These are not fully partitioned by account and mode. Preserve legacy bytes, IDs, ownership links, snapshot compatibility and unsynced progress. UI role selection is not server authorization.

Existing public Auth discovery advertises authorization-code/refresh flows and PKCE. Reusing the existing identity store is a candidate preservation strategy. Shared browser sessions, product-scoped RLS, activation, account switching and logout remain to be proved. Supabase's OAuth server is documented as beta; the installed login SDK is not a complete OAuth relying-party adapter.

Live schema constraints, RLS/grants/triggers, OAuth registrations, session policies, hosting region and recovery/backup assurances remain incomplete evidence. No Go World application repository was identified. Curigrove remains a separate static brand website with uncommitted homepage/artwork work and an existing active task; do not overwrite it or make live Music Tree depend on its availability.

Long-term alignment cannot be fully verified beyond the approved V1 reference and available auth/cloud documentation. Missing evidence is not approval.

## Milestones and current status

The milestone/product boundaries below are approved. Technical designs, implementation instructions, infrastructure and releases require their own approval gates.

| Milestone | Approved purpose | Dependencies / acceptance boundary | Current status |
| --- | --- | --- | --- |
| M0 — `CURIGROVE-AUTH-001` | Read-only architecture discovery and preservation proposal. | Report evidence, unknowns, options, risks and next bounded tasks. No production changes. | **Discovery baseline accepted by PO.** Live configuration gaps remain documented. |
| M1 — `CURIGROVE-UX-001` | Sequential M1.1 data isolation/preservation, M1.2 Guest Mode and M1.3 isolated tutorial; S01–S04. | Accepted M0; approved detailed plan and separate implementation authorization. M1.1 P0 review and PO acceptance must precede Guest Mode enablement. Preserve current account/cloud/recovery behavior and all stored data. Independent of production SSO. | **Planning-only instruction finalized in Music Tree for normal intake; not activated or launched.** See [M1 planning brief](M1-CLAUDE-PLANNING-BRIEF.md). |
| M2-F — child of M2 | Isolated shared-identity/SSO feasibility evidence, including account and product isolation. | Accepted M0; approved test plan and explicitly authorized non-production environment before experiments. Never alter production Supabase. | **Planning scope approved; queued, not active.** Existing homepage task retained. No experiments authorized or run. See [M2-F planning brief](M2F-CLAUDE-PLANNING-BRIEF.md). |
| M2 — `CURIGROVE-AUTH-002` | Shared identity foundation and product-context account connection; S05–S08. | Accepted M2-F evidence, PO architecture decision and approved implementation plan. Separate live configuration approval. | **Blocked on feasibility and architecture approval.** OAuth/OIDC production adoption unapproved. |
| M3 — `CURIGROVE-MUSIC-001` | Music Tree integration, explicit guest-to-cloud transfer, safe conflicts and account settings; S09–S10. | Accepted M1/M2 interfaces and separately approved preservation/import plan. No silent overwrite or cross-child merge. | **Deferred; not started.** |
| M4 — `CURIGROVE-GO-001` | Independent Go guest experience, optional connection and isolated Go records. | Identify actual Go repository; accepted M2 contract and bounded Go plan. Music A + Go guest/A/B must work. | **Deferred; repository and implementation baseline unverified.** |
| M5 — `CURIGROVE-PRIVACY-001` | Verified privacy information and scoped account/data controls; S07, S10–S12. | Copy/design may be planned alongside earlier milestones. Public claims, export/deletion, controller/address and provider information require actual evidence and review. | **Required release work; not implemented or legally approved by this roadmap.** |
| M6 — `CURIGROVE-RELEASE-001` | J01–J18 integration acceptance, accessibility/localization, independent review and controlled release. | Relevant M1–M5 acceptance, legal readiness, verified rollback and explicit PO release approval. | **Not authorized; not started.** |
| M7 — future premium | Future entitlement/billing extension only. | Separate future product decision and scope. Free core and privacy remain intact. | **Deferred and outside V1.** No payments, trials, pricing or paywalls authorized. |

## Mandatory M1 sequence and security gate

Claude may prepare one detailed plan covering all three stages now. Their implementation, activation and acceptance remain separate and sequential; planning approval does not satisfy an implementation gate.

| Sub-milestone | Boundary | Required predecessor / exit gate | Current status |
| --- | --- | --- | --- |
| **M1.1 — Local data isolation and legacy data preservation (P0 security)** | Prove separation of guest, tutorial and every authenticated account across historical records, creature positions, cached data, snapshots, ownership markers, unsynced work and backups/import/export paths. Preserve legacy data without guessing its owner. Guest/tutorial interfaces remain unavailable; synthetic context fixtures can test their boundaries. | Approved technical plan and separate implementation authorization; preservation/isolation tests, independent WORK review and explicit PO acceptance. No Guest Mode enablement before this gate passes. | **Detailed planning authorized only. Implementation not started or accepted.** |
| **M1.2 — Guest Mode** | Enable real, persistent local guest practice with warnings and existing optional account/recovery behavior. Guest must never adopt an account's private cache or backups. | M1.1 implemented, independently reviewed and accepted by PO; separate implementation/enablement authorization. Own tests, independent review and PO acceptance before M1.3 execution. | **Detailed planning authorized; implementation and enablement blocked.** |
| **M1.3 — Isolated Interactive Tutorial** | Resettable simulation of existing rules; no real guest/account writes or cloud synchronization. All history, positions, caches and backups stay isolated. | M1.2 independently reviewed and accepted; M1.1 invariants still pass; separate implementation authorization, review and PO acceptance. | **Detailed planning authorized; implementation blocked.** |

Isolation includes reads, writes, rendering, in-memory state, delayed asynchronous responses, cross-tab events, restoration and backup access—not just different key names. Test guest ↔ tutorial, guest/tutorial ↔ account A/B, and account A ↔ B, with populated historical fixtures and existing recovery flows. A failed ownership check must retain data without exposing or adopting it. Any regression keeps guest/tutorial features disabled until corrected and re-accepted.

## Responsibilities and handover

| Responsibility | Owner |
| --- | --- |
| Product decisions, scope approval, plan acceptance and release authorization | PO |
| Milestone definition, task boundaries, dependencies and independent review | WORK |
| Detailed technical plans, implementation, tests and technical documentation within each approved task | Claude Code |

Claude must not turn a planning task into implementation or accept its own result. WORK's independent review covers goal alignment, implementation/integration where applicable, and verification/risk. Preserve the repository's risk-based/cross-model requirements. Only the PO accepts a milestone.

Use existing initialization, checkpoints, scope control, review and handover mechanisms. Do not create duplicate AGENTS/CLAUDE/workflow files, invent schema fields, overwrite an active task, reopen completed recovery work or start agents automatically.

## Applied planning-to-execution workflow

Use the existing schema version 1 and lifecycle, without adding planner roles, phase fields, dependency fields or a second queue service. A planning task uses Claude as the selected provider, the existing `developer` role and a documentation-only writable scope. Read-only source context is not permission to edit it. Scope instructions are not an OS write sandbox.

1. WORK defines the milestone, bounded planning scope, preservation requirements and acceptance criteria; PO approves them.
2. Normal Shared AI intake reviews the planning instruction, captures its approval and checkpoints, and launches Claude only for the stated planning work. **Approve & Continue starts the selected agent**; it is not a passive approval button. This documentation update performs no intake or launch.
3. Claude writes the detailed plan and submits `developer-result.json` through the existing handover exception. Proposed test commands are not executed-test evidence. No code, installs, experiments or live configuration are allowed by a planning result.
4. WORK independently reviews the plan through Copy Result to Work and the existing review JSON. For these High-risk Claude planning tasks, use the supported manual OpenAI/WORK cross-model path; do not enable disabled automatic Codex review or count Claude self-review as independent.
5. PO accepts the planning task through the existing acceptance flow. This closes **that planning task only**; it does not accept an implementation milestone, satisfy M1.1 or authorize implementation, experiments or deployment.
6. WORK verifies accepted prerequisites and prepares a **different Task ID** for each separately authorized execution stage. Completed planning IDs are never reopened or converted into implementation tasks. Preserve acceptance/review artifacts and the accepted plan's version/hash as inputs to the next task.
7. Before M1.2 enablement, WORK must check M1.1's actual passing independent review and explicit PO acceptance, not merely a completed marker or an override acceptance without security proof. Repeat the relevant isolation regressions during subsequent stages. M1.3 likewise waits for accepted M1.2 and continuing M1.1 invariants.
8. The existing lifecycle has no automatic dependency graph. WORK's prerequisite checks, explicit stop conditions and separately approved tasks enforce this sequence procedurally. Preserve all existing checkpoint, scope-change, rework, review, acceptance and separate release safeguards.

### Delivery and queue status

| Planning task | Repository and delivery | State |
| --- | --- | --- |
| `CURIGROVE-UX-001-PLAN` | Music Tree: `.ai/workflow/tasks/CURIGROVE-UX-001-PLAN/instruction.json`; sole product deliverable `docs/planning/CURIGROVE-UX-001-PLAN.md`. Approved reference snapshots live in `docs/planning/inputs/curigrove-v1/` with provenance/hashes. | Finalized for existing intake; no launch, active-state replacement or plan acceptance performed. |
| `CURIGROVE-AUTH-002-F-PLAN` | Curigrove coordination repository; [approved planning brief](M2F-CLAUDE-PLANNING-BRIEF.md). | **Queued in this roadmap only.** No discovered instruction, intake or launch is created while `CURIGROVE-MUSIC-TREE-LINK-001` occupies the workspace. Recheck actual state and obtain the necessary explicit resolution before activating M2-F. |

Instruction context paths must remain workspace-relative. The Music Tree input copies are immutable snapshots for this approved planning task, not a second living roadmap or workflow. Verify their provenance and stop if the canonical decision set changes; do not silently refresh approved inputs or broaden scope. Keep independent-review context complete without absolute/parent-path `contextRefs` or secret/account-data exports.

## Authorized next work and remaining gates

1. **Approved:** Claude prepares the two detailed plans within the linked planning-only scopes. M1's plan must contain the ordered M1.1/M1.2/M1.3 sections, separate acceptance evidence and the P0 activation gate.
2. M1's final planning instruction is prepared in Music Tree using the existing schema. M2-F remains queued, not activated, to protect Curigrove's active homepage task. Do not infer a launch from instruction creation or this approval record.
3. Claude returns each plan with exact file scope, dependencies, verification and rollback. WORK reviews independently; PO accepts or requests changes. Plan acceptance is not implementation authorization or proof that M1.1 passed.
4. Implementation and feasibility execution each require explicit subsequent authorization. Enforce M1.1 → M1.2 → M1.3 and the independent-review/PO gates before feature enablement or starting the next implementation stage.
5. Passing feasibility does not approve production SSO, infrastructure changes or deployment. No production Supabase modification is authorized for M2-F.

## Sources and evidence limits

- Supplied V1 HTML and the PO decisions in the coordinating conversation govern product intent and approval status.
- Music Tree: `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, `docs/authentication.md`, `docs/cloud-persistence.md`, current source and completed `MUSIC-TREE-AUTH-001` evidence.
- Current Shared AI Programmer `AGENTS.md` and `docs/WORKFLOW_CONTRACT.md` govern the existing exchange/approval process; they are not product requirements.
- Relevant technical references: [OAuth setup](https://supabase.com/docs/guides/auth/oauth-server/getting-started), [OAuth flows](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows), [client-scoped RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security), [sign-out scopes](https://supabase.com/docs/guides/auth/signout). Recheck current capabilities during technical planning; none prove the live project's configuration.
