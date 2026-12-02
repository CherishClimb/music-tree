# M2-F — Claude Code feasibility-planning brief

Status: **PO-APPROVED PLANNING SCOPE — Claude Code authorized to prepare the detailed plan. No experiments or implementation authorized.**

Queue state: **QUEUED — NOT ACTIVE.** Curigrove currently records the separate homepage task `CURIGROVE-MUSIC-TREE-LINK-001`. Keep that active state, approval and history unchanged. This brief/roadmap is the queue record; no new queue service, final instruction intake or agent launch is created here. Recheck actual task status and obtain explicit resolution before activating M2-F; do not automatically close or displace the homepage task.

- Planning task ID: `CURIGROVE-AUTH-002-F-PLAN` (not activated by this document).
- Parent: M2-F feasibility, under M2 / `CURIGROVE-AUTH-002`.
- Intended planner/developer: Claude Code. Milestone/scope owner and independent reviewer: WORK.
- Subject-matter risk: **High** — authentication, authorization, concurrent identities and production-preservation decisions.
- Coordination/documentation repository: **`CherishClimb/curigrove-site`**. Inspect actual Music Tree sources read-only; do not route implementation into the static brand website.
- Sole authorized planning output, through the existing task delivery/launch flow: `docs/account-architecture/M2F-TECHNICAL-PLAN.md` in the coordination repository.

## Objective

Design the smallest isolated experiment that can establish whether shared Curigrove identity and SSO can meet the approved product/session/data-isolation contract while preserving existing Music Tree identities and passwords. Produce a detailed feasibility plan, not a production architecture approval or implementation.

OAuth/OIDC, an auth subdomain, a new relying-party library, a BFF and any hosting choice are **candidates**, not approved decisions. Evaluate the current standard supported approach first. If it cannot meet the contract, report the limitation and a lean alternative requiring PO decision; do not silently weaken SSO or isolation requirements.

## Work allowed in the planning task

Read applicable project/parent/nested rules, current Shared AI contract, approved V1 reference, [roadmap](ROADMAP.md), accepted M0 findings and relevant Music Tree sources/tests. Recheck current primary technical documentation. Write only the approved detailed-plan document. Do not run a prototype, install packages, create accounts/projects, send emails or call production Auth/data endpoints.

## Applied workflow and acceptance boundary

When this queued task is delivered through the existing approval flow, select Claude and the existing `developer` role with a plan-document-only writable scope. No planner role, phase field or workflow redesign is needed. Supply complete approved context using supported workspace-relative references or explicitly approved snapshots, with provenance; do not assume the isolated review copy can read sibling repositories.

Claude reports the plan through the existing developer-result/rework process. WORK performs independent manual OpenAI/WORK review under the High-risk/cross-model rules; PO accepts or requests changes. Accepting this planning task closes only its planning ID. It does not authorize feasibility execution, production OAuth/OIDC adoption, infrastructure or deployment.

After plan acceptance, any experiment needs a different, separately authorized Task ID, an approved non-production environment and the accepted plan/evidence as inputs. WORK verifies prerequisites before that instruction is activated; the lifecycle does not automatically enforce a dependency graph. Preserve all checkpoints, scope controls, independent review and PO gates. No automatic agents or Computer Use without separate explicit task-specific PO permission.

## Required feasibility scope

1. **Environment and safety boundary:** name a local disposable environment or an already-authorized non-production project, fake users and synthetic learning records, test callback origins, isolation checks and cleanup/rollback. Explicitly reject any configuration targeting the production Supabase issuer/project. Do not copy production `.env`, tokens, users, passwords or records. If new hosted resources/accounts or installs are needed, identify them for separate approval before execution.
2. **Identity preservation:** design evidence that the existing project/identity store could be retained; do not migrate or reset real accounts to demonstrate it. Explain UUID/sub/owner mapping and what evidence still requires a later authorized production configuration inspection.
3. **Session and account matrix:** model a central sign-in utility plus two clearly labelled disposable product-client fixtures. They are not production Music Tree/Go World implementations. Test Music A + Go guest, Music A + Go A, Music A + Go B, central A/B switching, refresh and multiple tabs. No central switch may silently relink an existing product session. No password re-entry when a usable intended central identity already exists.
4. **Explicit connection:** product visits and guest choices create no backend identity, product activation or learning records. Explicit approval creates only the selected product's activation, idempotently; cancellation/denial leaves guest state intact. Display verified masked identity in the account-connection flow.
5. **Standard authentication protocol:** evaluate a supported authorization-code/PKCE-S256 flow and a maintained client adapter, including state/nonce, issuer/audience validation, replay, expiration, denied consent, refresh rotation, callback validation and clean URLs. No credentials/raw tokens in query strings, copied parent-domain sessions, insecure message channels or custom password/token-broker protocols. Explain the installed SDK's consumer-flow limitations rather than assuming its current refresh methods are compatible.
6. **Independent product authorization:** negative synthetic tests for anonymous users, wrong user, wrong client, inactive product, forged activation and every read/write/delete/RPC path. Verify existing permissive policies cannot bypass new restrictions. OIDC identity scopes are not database permissions. Restrict any hypothetical legacy Music compatibility path to Music; do not grant legacy tokens access to Go.
7. **Logout/recovery:** prove product logout leaves other product sessions usable; distinguish central-session switching, product disconnection and global sign-out. Document access-token residual lifetime and tested revocation behavior. Model recovery and account verification returning to an allowlisted originating product without breaking the accepted Music recovery contract or local data.
8. **Minimality and failure:** compare dependency/hosting cost, beta/support limitations, client/session isolation and rollback. Do not assume an unpublished Curigrove brand site can host a production-critical auth dependency. If secure concurrency cannot be proved, state precisely which scenarios fail and return options to the PO.

## Explicit non-scope

- **Any modification of the production Supabase project**, including Auth settings, OAuth clients, redirects, policies, schemas, users, credentials, records or session revocation.
- Production testing with real accounts, children or learning records; migration/export of credentials or production database content.
- Adoption/enabling of production OAuth/OIDC, central auth hosting/DNS, changes to Music Tree's live authentication or release workflow, or a new production repository/service.
- Building guest/tutorial/product features, normalizing existing Music snapshots, Go implementation, full family RBAC, global deletion/export implementation, payments or premium plans.
- New workflow infrastructure, automatic agent/reviewer launches, commits, pushes, merges or deployment.

## Dependencies

- Accepted M0 and approved V1 product contract. This planning task does not wait for M1 implementation; both may plan independently.
- Preserve the M1 sequence: M1.1 P0 isolation/preservation → M1.2 Guest Mode → M1.3 tutorial. Feasibility results cannot bypass M1.1 independent review and PO acceptance or enable any product feature.
- Exact isolated environment/resource approval is required before any future experiment. Identify absent tooling, credentials, hosting or permissions without obtaining secrets in chat.
- Public Auth discovery is capability evidence only. Live RLS, session policy and configuration remain unknown until separately authorized inspection; existing project suitability must not be inferred from discovery alone.
- No actual Go World application repository is assumed. The plan may use synthetic fixtures only after execution approval.

## Planning acceptance criteria

- **M2F-P01:** explicit environment, resource/installation approvals, production-target rejection checks, synthetic fixtures and permitted network boundary.
- **M2F-P02:** bounded file/artifact scope for the future experiment, dependency inventory, protocol/session model, decisions and estimated effort; no new production architecture labelled approved.
- **M2F-P03:** reproducible steps, assertions and evidence requirements for primary J07–J13/J15 and preservation J06; cover S05–S08 and S10/S12 session-control behavior without implementing those product screens.
- **M2F-P04:** negative server-side product-access tests, account-switch/refresh/logout matrix, callback/replay/expired-session tests and actual browser-origin isolation are mandatory; a mock-only success is not full feasibility proof.
- **M2F-P05:** classify each future result as verified, reported, not run or blocked. Define a go/no-go table: supported; supported with explicit limitations requiring PO decision; unsupported; or cannot verify. No unrun case may be marked passed.
- **M2F-P06:** keep data-preservation proof from synthetic tests separate from assumptions about production RLS/configuration and password preservation.
- **M2F-P07:** include dependency/beta risk, fallback comparison, experiment rollback/cleanup and preservation of all production systems. Feasibility success is evidence for a later PO decision, not approval to adopt or deploy it.
- **M2F-P08:** return the detailed plan to WORK for independent review and PO acceptance before any experiment, live inspection or implementation begins.

## Handover and stop

Return plan path, proposed environment and exact future experiment scope, session/data-flow diagrams, acceptance/evidence matrix, tool/resource needs, blockers, rollback and the PO decisions required. Record what was and was not inspected. Stop after the plan. WORK owns independent review and milestone/scope decisions; Claude owns technical planning and any later explicitly authorized execution and documentation.
