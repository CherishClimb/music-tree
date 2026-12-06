# Legal pages audit (MUSIC-TREE-LEGAL-001)

> **Status: local draft. Not accepted and not approved for publication.**
> Final legal-content approval and release approval are separate gates. The
> pages are visibly marked as drafts. Section 7 and its dated updates below govern current blockers; the confirmed contact-form decision below supersedes the older email-only hold.
> A passing build does not make them deployable. `noindex` is not a
> publication or security barrier.

- **Task:** `MUSIC-TREE-LEGAL-001`, High risk (privacy disclosures about child and account data).
- **Developer:** Claude Code. Independent cross-model WORK review is required before PO acceptance; this document and the developer's checks are a self-check, not that review.
- **Date of audit:** 2026-12-04. Branch `dev/music-tree-auth-001`, HEAD `5494e6f`.
- **Production change:** none. Nothing was committed, pushed, merged or deployed.

## 1. What was implemented

| File | Purpose |
| --- | --- |
| `public/impressum/index.html` | Static German Impressum draft. No script, no remote asset. |
| `public/datenschutz/index.html` | Static German privacy notice draft. No script, no remote asset. |
| `public/legal.css` | Shared static styles: system fonts and the existing pastel palette. |
| `src/legal/LegalLinks.tsx`, `src/legal/legal.css` | Discreet `<footer>` with a labelled `<nav>` (“Rechtliches”) and two native links. |
| `src/auth/AuthenticatedApp.tsx` | Renders `<LegalLinks />` as a **sibling after** `AuthGate`. No auth logic changed. |
| `src/legal/LegalLinks.test.tsx`, `src/legal/legalPages.test.ts`, `src/auth/AuthenticatedApp.test.tsx` | Focused tests (section 6). |
| `src/guest/GuestApp.test.tsx` | One assertion (V28) adjusted. This was a **PO-approved, test-only scope addition** in the developer session on 2026-12-04, re-confirmed by the PO in cycle 2. The verbatim questions and answers are in `.ai/workflow/tasks/MUSIC-TREE-LEGAL-001/evidence/po-scope-addition-v28.json`; that record was written by the developer, not an independent artifact. |

Design decisions:

- **Static pages, not React routes.** Vite copies `public/` verbatim, so `dist/impressum/index.html` and `dist/datenschutz/index.html` are byte-identical to the sources. GitHub Pages serves them as directory URLs without React, Auth or Supabase. No router or rewrite was added.
- **Relative paths.** The pages use `../legal.css`, `../favicon.svg`, `../` (app home) and `../impressum/` / `../datenschutz/`. The footer builds `${import.meta.env.BASE_URL}impressum/`. With the existing `base: './'` that is `./impressum/`. Both work at the custom-domain root and under a repository subpath such as `/music-tree/` (verified, section 6).
- **Outside `AuthGate`.** The footer is the last child of the React root. It shows in every gate state: Welcome, login, sign-up, loading, recovery, not configured, safe hold and signed in. It cannot affect recovery precedence, sessions or the keyed `CloudApp` mount. Tests show `AuthGate`'s own markup is unchanged.
- **New tab.** The links use `target="_blank" rel="noopener"`, with a screen-reader hint (“öffnet in einem neuen Tab”). Same-tab navigation would unmount a guest session, a recovery screen or form drafts. A new tab keeps them.
- **No fixed overlay.** The footer is in normal flow (`position: static`). Its targets are 44 px tall, its text is 14.4 px and it has a visible 3 px focus ring.

## 2. Sources examined

Project: `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, `docs/ai/ACTIVE_TASK.md`, the task's `instruction.json`, Shared AI Programmer `AGENTS.md` and `docs/WORKFLOW_CONTRACT.md`, `docs/authentication.md`, `docs/cloud-persistence.md`, `docs/local-data-isolation.md`, `docs/guest-mode.md`, `docs/tree-snapshots.md`, `src/featureFlags.ts`, `src/lib/supabase.ts`, `src/auth/AuthGate.tsx`, `src/auth/LoginScreen.tsx`, `src/auth/passwordRecovery.ts`, `src/data/localRepository.ts` (`PersistedState`), `src/data/cloudMusicTreeRepository.ts`, `src/domain/types.ts`, `src/domain/avatarOptions.ts`, `src/domain/permissions.ts`, `src/domain/specialFruitEngine.ts`, `src/domain/parentReward.ts`, `src/domain/vacation.ts`, `src/components/parent/ParentDataTools.tsx`, `src/tutorial/GrowthStoryOverlay.tsx`, `src/guest/GuestEntry.tsx`, `src/entry/entry.css`, `src/auth/auth.css`, `src/index.css`, `index.html`, `vite.config.ts`, `package.json`, `.github/workflows/deploy-pages.yml`.

`.env*` contents were not read. No keys, tokens or project values are recorded here beyond what the project docs already state.

## 3. Release distinction and production (read-only, 2026-12-04)

| Check | Result | Evidence level |
| --- | --- | --- |
| `origin/master` | `5494e6f` (“release: enable approved Welcome, guest mode and growth demo”), equal to this branch's HEAD. Local `master` is stale (`d43c143`). | Verified (Git) |
| Deploy workflow | `.github/workflows/deploy-pages.yml` builds `master` (test, lint, build) and deploys `dist` to GitHub Pages. | Verified (file) |
| `https://music.curigrove.com/` | HTTP 200, `Server: GitHub.com`, `Last-Modified: Thu, 03 Dec 2026 20:41:59 GMT`. Edge region `fra`, `Via: varnish`. | Verified (anonymous GET) |
| Deployed flags | Deployed bundle contains `safeHold:!1`, `guestMode:!0`, `tutorial:!0`. Guest mode and the growth story are **public in production**. | Verified (anonymous GET of the public JS) |
| Deployed auth endpoint | The deployed bundle references one `https://…supabase.co` endpoint and no `http://` Supabase endpoint. The value was not recorded. | Verified (count only) |
| `/impressum/`, `/datenschutz/` in production | HTTP 404. No legal pages are live. | Verified |

**Documentation drift (not changed; outside scope):** `docs/guest-mode.md` (“Enablement”) and `docs/authentication.md` (“Guest mode is currently on only in the local development server”) still describe guest mode as development-only. `src/featureFlags.ts` and the deployed bundle show it is public. The privacy notice follows the code and production.

## 4. Privacy inventory (verified against code)

| Area | What is processed | Where | Source |
| --- | --- | --- | --- |
| Hosting | IP address, time, URL and browser data in the HTTP request | GitHub Pages (GitHub, Inc.) | Response headers; deploy workflow. Provider-side logging and retention are **unknown**. |
| Account | Email, password (sent to Supabase Auth), user UUID | Supabase Auth | `LoginScreen.tsx` (`signUp`, `signInWithPassword`), `AuthGate.tsx` |
| Account emails | Confirmation (if enabled) and password-reset emails with links. The reset request shows the same generic confirmation whether or not an account exists. | Supabase / configured mail delivery (**unknown**) | `passwordRecovery.ts`, `PasswordResetRequest.tsx`, `docs/authentication.md` |
| Incoming contact email (review 1, cycle 2) | Messages a person sends to `contact@curigrove.com` (questions, feedback, data-rights requests): sender address, any name given, message content, attachments and email header data such as date and time. Purpose: answering and handling the request. Voluntary. This is separate from Supabase auth emails: the app only offers `mailto:` links and has no contact form, so nothing passes through Music Tree or Supabase. | The operator's mailbox; provider, role, location, transfers, legal basis and retention are **unknown** | `public/impressum/index.html`, `public/datenschutz/index.html` (`mailto:` links); no contact form in `src/` |
| Session | Access and refresh tokens in Supabase's own `localStorage` key; automatic refresh; URL callback detection | Browser | `src/lib/supabase.ts` (`persistSession`, `autoRefreshToken`, `detectSessionInUrl`) |
| Cloud tree | `music_trees` (`id` = user UUID, `owner_user_id`, fixed `name: 'Music Tree'`) and `music_tree_states` (complete `PersistedState` JSON, `schema_version`, `updated_at`) | Supabase database | `cloudMusicTreeRepository.ts`, `docs/cloud-persistence.md` |
| Tree content | Child display name (free text; default “Lucy”, guest “Little Musician”), preset avatar ID (no photo); practice records (date, minutes, quality, achievements, custom achievement, improvement, parent note); homework items; teacher and lesson evaluations (scores, improvement, comments); completed pieces; concerts; family and parent rewards; vacations (dates, note); tree, stage, learning-cycle, reward-reminder, root and leaf state; leaf-reward settings; leaf-loss ledger | Guest: browser only. Account: browser cache and cloud | `localRepository.ts` (`PersistedState`), `domain/types.ts`, `avatarOptions.ts` |
| Account local scope | `music-tree:v2:account:<uuid>/…`: cache, creature positions, owner marker, safety copies and pointer, invalid-snapshot backups. Kept after logout. | Browser | `docs/local-data-isolation.md`, `docs/cloud-persistence.md` |
| Guest scope | `music-tree:v2:guest/…`, same logical keys. No backend call. Not transferred on login or sign-up. | Browser | `docs/guest-mode.md`, `src/guest/**` |
| Storage probe | `music-tree:v2:probe` written, read and removed on each Welcome mount | Browser | `docs/guest-mode.md` |
| Growth story / tutorial | Memory only. Nothing stored or sent. | Memory | `docs/tutorial.md`, `featureFlags.ts` comment |
| Locale | Memory only. Not stored. | Memory | `docs/guest-mode.md` |
| Backup | User-initiated JSON export and import, practice CSV export. Import reads a user-chosen local file and replaces the tree after confirmation. With an account it then syncs like any change. | Browser (and cloud for accounts) | `ParentDataTools.tsx`, `docs/cloud-persistence.md` |
| Roles | Parent, Child and Teacher are in-app views of the same tree. There are no teacher accounts, no sharing and no PIN. | — | `domain/permissions.ts`, `App.tsx` |
| Legacy keys | Unprefixed pre-M1.1 keys are left untouched and never read for content | Browser | `docs/local-data-isolation.md` |

**Not present (code search on 2026-12-04):** no `getUserMedia`, `MediaRecorder`, geolocation, camera, analytics, tracking, `sendBeacon`, cookies set by app code, `sessionStorage`, IndexedDB, Supabase Storage or media upload. Fonts are system fonts. The only file input is the JSON backup import.

**MT-E0 / Postcard / Capsule:** `MUSIC-TREE-MT-E0-IMPL-001` is recorded as completed (`completed.json`, 2026-12-04T12:09Z). Its doc (`docs/tree-snapshots.md`) states “implemented, not accepted”. No production module imports `src/memories/**` (verified by search). The snapshot creates an in-memory PNG only and is not reachable by users. No Postcard, Capsule, album, audio or upload feature exists, so none is described as current processing. **Recheck this before any publication.**

## 5. Legal references reviewed

| Reference | Status | Use |
| --- | --- | --- |
| § 5 DDG, <https://www.gesetze-im-internet.de/ddg/__5.html> | Fetched 2026-12-04; current text read | Applies to “geschäftsmäßige, in der Regel gegen Entgelt angebotene digitale Dienste”. Requires name and address of establishment, and information for “schnelle elektronische Kontaktaufnahme und unmittelbare Kommunikation … einschließlich der Adresse für die elektronische Post”. Register, VAT and similar data apply only if they exist. |
| § 25 TDDDG, <https://www.gesetze-im-internet.de/ttdsg/__25.html> | Fetched 2026-12-04; current text read | Storage and access on the end device need consent unless strictly necessary to provide a service the user explicitly requested (Abs. 2 Nr. 2). |
| § 18 MStV (Medienstaatsvertrag) | **Not re-fetched in this session** | § 18 Abs. 1 (provider information for non-personal telemedia) and Abs. 2 (responsible person for journalistic-editorial content). No such content was found. |
| GDPR (EU) 2016/679, <https://eur-lex.europa.eu/eli/reg/2016/679/oj> | **Not re-fetched**: EUR-Lex answered HTTP 202 (automated-client check) | Art. 6, 8, 12–14, 15–22, 28, 44 ff., 77. Wording follows the regulation as known to the developer; it must be checked by the legal reviewer. |

Findings (conditional; for owner and legal verification, not legal advice):

1. **§ 5 DDG applicability is conditional.** Music Tree is free (“Free to start”), but the brand context may make it “geschäftsmäßig”. The Impressum is drafted to satisfy § 5 and marks applicability as open.
2. **Address.** The PO confirms legal name Chu Lu, the exact c/o flexdienst address, and that FlexPlus permits Impressum use and receipt of legally significant correspondence under the agreed authorization. Contractual permission is confirmed, not pending. Independent statutory applicability/address review remains open; see the dated operator update below.
3. **Second channel.** § 5 Abs. 1 Nr. 2 DDG asks for fast electronic contact **and** direct communication. Whether email alone suffices or a second immediate channel is needed is marked open. No phone number was invented.
4. **§ 18 MStV.** No journalistic-editorial content was found. Whether § 18 Abs. 2 applies is marked open, and no editor was named.
5. **Legal bases (Art. 6) and § 25 TDDDG.** None are asserted. Local storage for an explicitly started guest tree or a login session may fall under § 25 Abs. 2 Nr. 2, but that is a legal assessment, so it is marked open. No consent is collected or claimed.
6. **Children (Art. 8, 14).** Most data is about a child and is entered by an adult. Art. 8 applies only to consent-based information-society services offered directly to a child. It is **not** assumed to apply. Art. 14 (data not collected from the data subject) and child-friendly information are marked open, as is who may create an account.
7. **Processors and transfers (Art. 28, 44 ff.).** GitHub and Supabase are named as recipients. Their role, any signed agreement, region, subprocessors and transfer safeguards are **unknown for this account**. Generic supplier statements are not treated as proof.
8. **Art. 22.** Automatic leaf and reward calculations are presentational. The page states this and marks the classification “zu bestätigen”.

## 6. Tests and evidence (2026-12-04)

All tests use synthetic data and mocked Auth. No real account, email or network backend was used.

| Command | Result |
| --- | --- |
| `npx vitest run src/legal src/auth/AuthenticatedApp.test.tsx` | Cycle 1: passed, 3 files, 31 tests. Cycle 2 (`--maxWorkers=1`, adds the contact-email regression test): passed, 3 files, 32 tests |
| `npm run lint` | Passed (exit 0) |
| `npm run build` | Passed (exit 0). `dist/impressum/index.html`, `dist/datenschutz/index.html` and `dist/legal.css` are byte-identical to `public/`. The compiled footer default is `` baseUrl = `./` ``. |
| `npx vitest run` (full) | See `.ai/workflow/tasks/MUSIC-TREE-LEGAL-001/developer-result.json` for the final run. A first full run failed 1 of 1351 tests: V28 in `src/guest/GuestApp.test.tsx` byte-compared the whole page with bare `AuthGate`. The PO approved a test-only edit. V28 now still byte-compares `AuthGate`'s output and accepts the footer as the only addition. |
| Cycle 2: `npx vitest run --maxWorkers=1 --shard=i/4` for i = 1..4 (full suite, default timeouts) | 90 files, 1352 tests: 1350 passed, 2 failed. Both failures are 5000 ms timeouts in `src/memories/snapshotImage.test.tsx` (5167 ms, 5311 ms); there are no assertion failures. An isolated one-worker rerun of that file gave 24/25, with one timeout at 5105 ms, while 0.5–0.9 GB of 16 GB RAM was free and CPU load was 47–80% from other applications. The reviewer's isolated run passed 25/25. The file's import closure contains no file changed by this task (`evidence/snapshotImage-import-closure.txt`). Timeouts and renderer code were not changed (outside scope). **Historical result: superseded by the independent 1,352/1,352 passing full run in section 7.** Details: `evidence/full-suite-cycle2.txt`. |
| Local static server over `dist` (Python `http.server`, 127.0.0.1), at root and under `/music-tree/` | `/impressum/`, `/datenschutz/`, `legal.css` and `favicon.svg` return 200 at both. `/impressum` returns 301 to `/impressum/`. Every relative link on both pages resolves to 200. |
| Headless Chrome measurements (PO-approved: measurements only, no screenshots), `evidence/harness/run-layout.mjs`, output `evidence/browser-layout.json` | 390×844 and 1280×800, on Welcome, login, sign-up, Impressum and Datenschutz: 0 px horizontal overflow; no fixed or sticky elements; footer links 44 px tall, not covered, 3 px focus ring; the footer links are the last tab stops in the app. The footer element persists from Welcome to login (no remount). The legal pages load 0 scripts, have `lang="de"` and load `legal.css`. 0 external requests were attempted (all non-local requests were set to fail); `localStorage` is empty after the run. The QA build used fake, unreachable `127.0.0.1` Auth settings and no real project. |

What the tests cover:

- **Footer:** rendered in Welcome, login, sign-up, guest mode off, safe hold, not configured, loading, recovery callback and signed in. It always comes after the gate surface and last in tab order. Opening an entry moves no focus. Form drafts survive and no Auth call is made. The keyed account app stays mounted across `TOKEN_REFRESHED`. Logout returns to Welcome with the footer. The footer makes no storage, cookie or fetch access.
- **Pages:** German, one `h1`, title and viewport present; no script, iframe, image, form or remote URL; only relative links plus the confirmed `mailto`; home and cross-legal links; the exact 5-line address; the draft banner and `noindex`; no invented register, VAT, phone or legal form; open items present; no settled legal-basis or transfer claims; CSS with no `url()`, `@import` or remote host.
- **Integrity:** SHA-256 of all 280 files outside the task allowlist were recorded before editing (`evidence/protected-hashes-before.txt`) and compared after (`evidence/protected-hashes-after.txt`, `developer-result.json`). In cycle 2 (`evidence/protected-hashes-after-cycle2.txt`) only two differ: the approved V28 test, and `docs/planning/INITIAL-TWO-LEAVES-PLAN.md`, which was edited separately and not by this task. Not modified or reverted.
- **Cycle 2 static routes:** `evidence/static-routes-cycle2.txt`, 16/16 relative links resolve at the root and `/music-tree/`. The headless layout harness was not re-run in cycle 2: the changes are text only and the system was low on memory.
- **Concurrent edits not by the developer:** at 19:04:18 on 2026-12-04, `public/impressum/index.html` (natural person, FlexPlus permission, Geltungsbereich for www.curigrove.com and music.curigrove.com) and this audit (the PO-confirmed operator section and updated checklist items 1, 2 and 4) were changed outside this developer session. They were kept unchanged, are recorded as PO statements, and were not independently verified by the developer.

**Known limitation:** on Welcome and on the login and sign-up cards, the footer sits directly below the first screen. Those screens are already `min-height: 100dvh`. It is reachable by scrolling and by keyboard (last tab stops), but not visible without scrolling: footer top 867 px vs 844 px viewport at 390 px, and exactly at the fold at 1280×800 on Welcome. Making it visible above the fold would require changing `src/entry/entry.css` or `src/auth/auth.css`, which are out of scope. Moving it above the fold is a deferred presentation improvement, not a publication blocker.

**Not verified:** real screen-reader walkthrough; contrast measurements; the live GitHub Pages behavior of the new paths (not deployed); real email delivery.

## 7. Focused release-readiness review — 2026-12-04

**This is the current release gate. It supersedes the earlier blanket “each open item blocks publication” list and broad pending lists in the historical PO updates below.** Historical test results remain dated evidence; they are not erased.

**Goal alignment: Aligned. Recommendation: Request Changes for a publication-ready release; No-Go for the next public release now.** The static-page/footer implementation is bounded and sound; remaining issues are privacy completeness and live-operation evidence, not a redesign. This does not instruct a rollback of the currently published app.

### Independent implementation review and reused evidence

Reviewed `AGENTS.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, this audit and task/review evidence; `docs/cloud-persistence.md`, `docs/local-data-isolation.md`, `docs/guest-mode.md`, `docs/tutorial.md`; directly affected `AuthenticatedApp.tsx`, `LegalLinks.tsx`, scoped CSS, legal pages/tests and V28. No new architecture audit. The footer is an inert sibling after AuthGate; no session, data, reward, renderer or migration logic changes. V28 retains the bare-AuthGate equality check after removing the single legal footer and retains guest-storage assertions.

- Existing independent focused Auth/legal checks and build passed; root/subpath routes and legal layout evidence reused. Footer below the first viewport is reachable and is a deferred presentation improvement, not a new acceptance blocker.
- Independently completed full acceptance command: `node node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-cache --reporter=dot`: **90 files / 1,352 tests passed**, 563.66 seconds. Original timeouts/assertions unchanged. This supersedes the earlier unresolved timeout-only full-suite gate. No further full run is needed for subsequent privacy-text edits; focused checks cover those.
- Owner-authorized read-only live Supabase settings inspection: production project **Music Tree**, **West EU (Ireland), eu-west-1**. Both public tables have RLS enabled and four authenticated CRUD policies each. Inspected `music_trees` SELECT predicate `auth.uid() = owner_user_id`; `music_tree_states` SELECT and UPDATE USING/WITH CHECK restrict through a parent tree owned by `auth.uid()`. This is sampled policy-definition evidence, not proof of every grant, INSERT/DELETE predicate or a cross-account integration test. Dashboard also displayed **API DISABLED / custom Data API permissions**, **Unhealthy**, and **No backups** on overview. Do not infer a data leak, guaranteed outage, working deletion cascade or backup retention from these labels. No rows, Auth user list, credentials, keys, SQL execution or configuration changes were accessed.
- The developer implementation review is independent of Claude. The small factual-copy/test corrections made by this reviewer were self-checked, not represented as a second independent review. No agent launched; engine acceptance records unchanged.

### Genuine remaining publication blockers

1. **Required privacy/legal completeness:** replace the remaining substantive draft placeholders with a concise, accurate notice: account/service basis and a separately justified basis for children's practice data (the parent's contract alone does not make the child a contracting party), necessary browser-storage purposes, provider roles/transfers, authentication-email provider and provider retention/backup limits. Parent-managed/open-registration policy is decided; do not reopen that product choice. Added source-of-child-data and child-friendly explanations; no unimplemented age/parent verification is claimed. GDPR Arts. 13/14 information must be delivered appropriately, not just asserted in an audit.
2. **Missing technical evidence:** remaining live access-policy checks concern applicable INSERT/DELETE predicates and grants. The manual deletion cascade, account-specific procedure, local-copy limitations and current project-backup availability are now checked/documented in the 2026-12-05 update below and MANUAL-ACCOUNT-DELETION.md; they are no longer unspecified technical facts. No real user deletion or new self-service feature is needed to prepare this procedure. The final Auth deletion action and a destructive end-to-end case were not exercised. Investigate the observed unhealthy/custom-API status only enough to establish public registration/login/cloud operation is available and protected; it is a point-in-time warning, not a diagnosed defect.
3. **Common legal contact issue** below, and the narrow consumer-Gmail role/terms assessment. Do not fabricate Workspace/DPA coverage or demand a paid upgrade without establishing need.

The operator's factual mailbox and retention decisions are now resolved. There is no further essential product decision to ask for at this stage. Finalize only the above points, remove inapplicable draft placeholders/banners when cleared, then seek the separately required release approval; no extra audit/task cycle is proposed.

### Confirmed facts and minimum corrections

- Direct PO answers: incoming mail is **Porkbun → Gmail**; replies via **Gmail**, no business-mail provider. Public MX independently returned `fwd1.porkbun.com` / `fwd2.porkbun.com`; destination/reply provider is owner-reported, not inferred from MX. Neither inbox nor messages were opened.
- PO approved purpose-based retention: account/practice data while needed for the account; verified deletion requests handled manually; resolved support messages removed once no longer needed, subject to necessary legal retention; provider backup limits disclosed. No automatic deletion feature or real deletion was performed.
- Privacy copy now names the actual mail flow, ordinary-query/contract/rights-request bases, and retention criteria. Removed speculative DPO/Art. 22 confirmation placeholders. No invented provider retention days, Workspace contract, EU-only storage or completed deletion capability.
- Exact operator/address and FlexPlus correspondence permission are confirmed. No new address certificate, company registration, tax ID, phone or editor identity is requested without a concrete reason. Contractual permission is not a blanket legal guarantee.

### Narrow common legal issue

The operator prefers email only. For a service covered by DDG § 5 / the e-commerce rule interpreted in C-298/07, do not certify email-only contact as sufficient. Resolve this specific applicability/contact-channel issue before publication; only if required, obtain the owner's choice of an effective additional channel. No contact form or phone feature has been added.

### Deferred / not standalone publication blockers

No new deletion dashboard, contact form by default, cookie-consent platform without non-essential device access, ID/age verification by default, enterprise compliance system, paid-mail upgrade by default, extra architecture investigation, or repeated review cycle. No automatic DPO/DPIA/editor appointment, independent provider-wide Art. 22 certification, exclusive supervisory-authority listing, paid-service terms or obsolete ODR link. The observed Journal is an introductory project note; no concrete journalistic/editorial trigger was identified. Reassess if content or processing changes. A legal specialist's review is useful for the narrow unresolved questions, not a requirement to commission an exhaustive audit.
### Current primary sources

- [GDPR, official consolidated reproduction](https://ao.bundesfinanzministerium.de/ao/2026/Datenschutz-Grundverordnung/inhalt.html): Arts. 6, 8, 12–14, 17, 28, 37, 44 ff. Retention may be expressed by criteria; a self-service deletion button is not mandated. Art. 8 is conditional on consent-based services offered directly to children.
- [DDG § 5](https://www.gesetze-im-internet.de/ddg/__5.html) and [CJEU C-298/07](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A62007CJ0298_SUM): for covered services, email plus further rapid, direct and effective communication information; a telephone number is not necessarily required. Free access alone does not establish an exemption.
- [MStV § 18](https://www.gesetze-bayern.de/Content/Document/MStV-18), [BDSG § 38](https://www.gesetze-im-internet.de/bdsg_2018/__38.html): a Journal label or child-related app alone does not establish a responsible-editor, DPO or full DPIA duty. Reassess on a concrete statutory trigger, not a generic checklist.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement): visitor IP security logging, provider purposes/retention and international-transfer information. Do not assume every hosting purpose has the same controller/processor role or requires a new enterprise contract.
- [Porkbun forwarding DPA](https://porkbun.com/legal/agreement/data_processing_addendum): incorporated into the product agreement; covers forwarding and identifies US infrastructure/transfer provisions. [Google privacy policy](https://policies.google.com/privacy?hl=en) covers Gmail and global processing; the [Workspace/Cloud DPA](https://cloud.google.com/terms/data-processing-addendum/) is for covered business agreements. Consumer Gmail is not thereby proved to have a Workspace DPA, nor automatically prohibited. Its role/terms for this support-mail use need a narrow assessment.

- [Supabase DPA](https://supabase.com/legal/customer-resources/data-processing-addendum) is incorporated into its terms; a separately signed PDF is not automatically needed. [Residency and transfers](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq): selected-region database/Auth/backups do not imply EU-only support/log/account processing. Actual account terms and current backup availability still govern.


## 8. Rollback

No production change was made. To roll back locally, delete `public/impressum/`, `public/datenschutz/`, `public/legal.css`, `src/legal/` and `src/auth/AuthenticatedApp.test.tsx`. Then restore `src/auth/AuthenticatedApp.tsx` and `src/guest/GuestApp.test.tsx` from Git HEAD or from the byte backups in `.ai/workflow/tasks/MUSIC-TREE-LEGAL-001/baseline/` (`manifest.json` lists the SHA-256 of each file). After a future approved release, the same file removal, rebuilt and redeployed, removes the pages and footer. The pages store nothing, so no user data is affected.

## PO-confirmed operator details — 2026-12-04

The following direct PO confirmations update the earlier owner questions; they are recorded facts from the operator, not independent legal clearance.

- **Sites:** www.curigrove.com and music.curigrove.com; both operated by **Chu Lu**, a natural person based in Germany. No registered company or commercial-register entry currently exists. Primary audience: Germany, potentially international.
- **Address:** Chu Lu / c/o flexdienst – #22787 / Kurt-Schumacher-Straße 74 / 67663 Kaiserslautern / Deutschland. The PO confirms that the **FlexPlus agreement permits Impressum use and receipt of legally significant correspondence under the agreed authorization**. Do not ask again whether contractual permission exists. Statutory applicability/address assessment remains a separate legal-review item; the agreement itself has not been independently reviewed here.
- **Contact:** contact@curigrove.com, also for privacy/deletion requests; responsible person **Chu Lu**. **Email only for now. No telephone number or contact form is authorized by this update.** Keep the requirement for an additional rapid/direct communication channel unresolved on this checklist; add a form only if required and separately scoped.
- **Identifiers:** No register identifier is applicable to the currently unregistered company status. No VAT ID or Wirtschafts-Identifikationsnummer is provided or confirmed. Omit unconfirmed identifiers; do not state that no such tax identifier exists or invent one.
- **Operating model:** Currently free, in development/testing, seeking users and feedback. Future Freemium/Premium Postcard and Time Capsule features are planned; no payments/subscriptions currently implemented. This is not a declaration of exclusively private/non-commercial legal status.
- **Music Tree audience:** PO-approved policy: parent-managed accounts only, children under parental supervision, open registration for eligible parents. Earlier undecided eligibility/access statements are superseded by the product-decision record below. Family-only use is historical PO-reported usage, not an access restriction. Age/consent/legal requirements and the technical/onboarding implementation of the policy remain to be reviewed; no auth or teacher-permission change is made here.
- **Still unresolved:** Journal/editorial classification and any § 18 Abs. 2 MStV responsible-person requirement; lawful bases and provider contracts/roles/transfers/logging; applicable storage rules; child-data information and authorization; retention, technical deletion/backups and rights handling; DPO/DPIA and any other still-open items above. Existing application behavior is not a substitute for approving a policy.
- **Release:** Local drafts only. Final content/privacy/legal review, outstanding implementation-task acceptance checks and separate deployment approval remain required. No deployment, push, DNS/hosting, mailbox, registration or account changes are authorized by these confirmations.

## PO product decisions — 2026-12-04

These subsequent direct PO decisions supersede the earlier undecided eligibility/launch statements, without resolving the separate legal questions.

1. **Account eligibility: parent-managed accounts only.** Children use Music Tree under parental supervision. No independent child account is authorized by this decision. The product policy is decided; this documentation update does not add age/parent verification, change authentication, or claim any existing enforcement.
2. **Registration: open registration** for the eligible parent-managed accounts; no invitation-only or family-only product restriction. Family-only use remains the previously reported usage history, not the approved access policy. This update changes no backend or account setting and is not public-launch/deployment approval.
3. **Curigrove Journal: product updates and personal project/development notes.** This describes its approved editorial scope, not a legal finding about § 18 Abs. 2 MStV or an appointed responsible editor.
4. **Still open:** applicable child-data legal bases, any required age/consent/onboarding arrangements, child-friendly and indirect-data information (including Arts. 8/14 as applicable), Journal classification/responsibility, contact-channel sufficiency, provider contracts/roles/transfers/logging, retention/technical deletion/backups, DPO/DPIA and all other unresolved legal checklist items.
5. **No deployment without separate PO approval.** Local draft banners/release gates remain. No authentication, registration, practice-data, teacher-workflow, hosting/DNS, mailbox or payment change is made by this documentation update.


## Manual account deletion — PO decision and verification, 2026-12-05

**PO decision confirmed:** contact@curigrove.com handles account deletion manually; no in-app Delete Account feature is required for the initial release. This is decided, not a missing feature or further product approval gate. Public privacy section 13 now states the request route, proportionate identity verification, response timing, exact account/cloud-data scope, retained exceptions, local-copy limits and provider backup limits. See [the operator procedure](MANUAL-ACCOUNT-DELETION.md).

**Verified read-only:** `music_trees_owner_user_id_fkey` links `public.music_trees.owner_user_id` to `auth.users.id` with **ON DELETE CASCADE** (observed 4 December). `music_tree_states_music_tree_id_fkey` links `public.music_tree_states.music_tree_id` to `public.music_trees.id` with **ON DELETE CASCADE** (observed 5 December). Both panels were cancelled without saving. The live Backups page confirms the **Free plan does not include project backups**. This supersedes the earlier missing cascade/plan evidence in section 7. There was no live SQL execution, Auth-user-list/table-content review, backend change or actual deletion. The admin deletion action/permission and a destructive end-to-end case were not exercised; do not describe them as tested.

**Safety conclusion:** the observed schema supports permanent Auth-user deletion cascading only to that owner's application tree/state rows. The supported Dashboard admin route is documented by Supabase. Each real request must still be verified, scoped by exact Auth UUID and `owner_user_id` (not a child name or assumed tree ID), and checked before/after deletion. Stop for unexpected tables/triggers/storage objects or errors; never broaden to a project, table or unfiltered deletion. Issued JWTs can outlive Auth deletion until expiry; do not promise instantaneous token invalidation. Local account caches/safety copies and downloaded exports are not remotely erased. Shared guest/other-account data must not be cleared.

**Backup limits:** no operator-restorable scheduled backups are included in the observed plan. No precise provider-internal log/recovery purge period was verified, and immediate erasure of every residual copy is not claimed. A later plan/PITR/manual-dump change requires a focused retention update; reapply completed deletions before exposing any restored system. The case record must be minimal and restricted, not a duplicate practice-data backup or indefinite blacklist.

**Scope and evidence:** only privacy/documentation changes; no new feature, dependency, auth/storage rule, schema or app logic. Reused the existing data adapter/isolation sources; checked the new temporary Postcard Studio for persistence paths (none). Other legal/publication questions are unchanged. Existing task acceptance/review records and active E1.1 development are not rewritten. New copy/procedure checks are self-checks, not an additional independent review cycle. No deployment, push or commit.

**Focused validation (5 December):** existing static legal suite passed **22/22** in two files; **11 deletion-policy/procedure checks** plus local-link resolution and whitespace checks passed. The app-home link resolves to the Vite application entry (not a public/index.html source file). No application logic changed, so the earlier full-suite result is not rerun or relabelled as current. No destructive operation or live email was tested.

## Confirmed contact decisions and remaining checks — 2026-12-05

This update supersedes earlier unknown-identifier and email-only-pending-opinion statements. It records direct PO decisions, not a provider contract, implementation acceptance or publication approval.

- **Identifiers:** neither a VAT ID nor a Wirtschafts-Identifikationsnummer has been assigned. Omit both; do not request or publish the operator's personal tax ID or ordinary tax number.
- **Mailbox:** the PO tested receipt at contact@curigrove.com successfully. Incoming routing remains Porkbun to Gmail; replies will be sent from the operator's Gmail account. The reply provider is decided. Successful outbound reply/delivery has not yet been confirmed, and no contact-address From alias is claimed.
- **Additional contact channel:** one shared contact form for Curigrove and Music Tree is approved in principle. Do not publish the private phone number. The concrete lightweight provider/integration proposal is [SHARED-CONTACT-FORM-PROPOSAL.md](SHARED-CONTACT-FORM-PROPOSAL.md). Provider selection, contract acceptance, configuration, implementation and end-to-end delivery remain pending; do not claim a working form in public copy yet. The obsolete decision to retain email only is superseded, not reopened.
- **Publication:** remains subject to final explicit owner approval. Parent-managed accounts, open registration, Journal scope, address permission, retention and manual account deletion remain confirmed; do not ask for those decisions again. Curigrove's expected pre-publication 404 is not a blocker.

Focused source/privacy continuation: `cloudMusicTreeRepository.ts` still uses only music_trees and music_tree_states, with owner filtering and explicit inserts/versioned updates, and no client DELETE method. These client checks do not prove live RLS/grants. `LoginScreen.tsx` still uses existing Supabase sign-up/sign-in and contains no parent-managed account notice in the form; the final public information needs to accurately convey the already approved eligibility without claiming technical parent/age verification. No consent or identity feature is invented. E1.2 is in progress with another developer; its work is preserved and its intended local PNG saving does not authorize cloud memories.

Remaining work is bounded: (1) implement and verify the approved shared channel after concrete proposal approval, including real receiving/reply handling and provider quotas; (2) complete Music Tree lawful-basis/child-information and verified provider disclosures in the privacy text; (3) finish live SMTP/signup delivery and remaining applicable RLS/grants checks; (4) finish/review/accept local-only E1.2 before the requested release; then request final publication approval. Reuse completed review, region, cascade, backup, mailbox-role and retention evidence. The previous browser attempt was stopped by URL-verification safeguards, so live SMTP and remaining policy checks are still unverified, not failed tests or established backend defects. No secrets, real child records, table contents, Auth user list or account deletion were accessed. No repeated broad audit, new feature, provider launch or deployment occurred in this continuation.

Further read-only continuation on 5 December: the in-app browser can reach the expected Supabase project URL but redirects to Supabase sign-in; an authenticated owner session is needed to finish the settings-only checks. Loading placeholder dashboard status/counts before that redirect is not project health or access-policy evidence. No credentials were entered. Public official Supabase documentation was checked: the DPA forms part of the service agreement; regional database/Auth storage does not make all account/support/operational processing EU-only; default Auth SMTP is restricted to project-team recipient addresses, so the actual selected SMTP configuration must be checked before declaring public registration operational. These are provider claims, not observations of this project's configured sender, grants or log retention. Sources: https://supabase.com/legal/customer-resources/data-processing-addendum ; https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq ; https://supabase.com/docs/guides/auth/auth-smtp . No new policy or definite retention period is inferred from generic documentation.

## Live settings continuation — 2026-12-06

The PO returned control after signing in. The authenticated Music Tree project was found in the existing Chrome tab (the in-app tab remained signed out). Project reference: elvfdppwiuhsdzoejwcb, main/production. Read-only settings inspection resumed successfully. No password, SMTP credential, API key, Auth-user list or application row contents were inspected. Table metadata displayed aggregate size/estimated row-count information, not user records. Policy previews were closed without saving; final Data API Save/Cancel controls were disabled, indicating no pending configuration edits. No SQL, account creation, test email, grant change or deletion was executed.

### Verified authentication configuration and concrete release blocker

- Email authentication is enabled. The visible Allow new users to sign up and Confirm email switches are both on. Manual linking and anonymous sign-ins are off. These observations confirm configuration, not an actual new-user round trip.
- Authentication / Emails / SMTP Settings: Enable custom SMTP is off. No SMTP credential fields were opened or filled. Authentication / Auth Hooks shows the create/add-hook empty state with no configured hooks listed, so no alternative Send Email hook was observed.
- The project is therefore using Supabase's restricted default Auth email path. Current official SMTP documentation states that, without custom SMTP, Auth emails are refused for recipients outside the project's team and the default sender is not intended for production. This is a concrete blocker for the approved open-registration release; family/team-only success does not establish public delivery. Do not solve it by turning off email confirmation or changing the approved parent/open-registration policy.
- Minimum correction to propose separately: configure an appropriate production Auth SMTP sender (or an explicitly approved equivalent), verify its sender/domain and privacy recipient/retention facts, then perform an authorized synthetic non-team sign-up/confirmation/recovery delivery check. No provider, contract, subscription, DNS change or SMTP configuration is authorized or performed by this inspection. The confirmed Gmail support-reply path is separate from application authentication email.

### Verified remaining INSERT/DELETE policy definitions

Both application tables have RLS enabled and authenticated CRUD policies listed. The following four previously outstanding definitions were directly read in policy previews:

| Table / command | Role | Observed ownership condition |
| --- | --- | --- |
| music_trees INSERT | authenticated | WITH CHECK: `(SELECT auth.uid()) = owner_user_id` |
| music_trees DELETE | authenticated | USING: `(SELECT auth.uid()) = owner_user_id` |
| music_tree_states INSERT | authenticated | WITH CHECK: an existing music_trees row whose id equals music_tree_states.music_tree_id and whose owner_user_id equals `(SELECT auth.uid())` |
| music_tree_states DELETE | authenticated | USING: the same parent-tree ownership EXISTS condition |

No defect was identified in these four ownership predicates. This closes their missing-definition evidence, not the entire authorization verification. Reuse earlier sampled SELECT and state-UPDATE observations accurately; the tree-UPDATE predicate, complete effective grants/schema privileges and synthetic cross-account API behavior were not newly verified here. No row or user account was used to test a policy.

### Data API status clarified; effective grants remain a bounded evidence gap

- Integrations / Data API / Overview: the global Enable Data API switch is on. The API is not globally disabled.
- Settings reports 2 of 2 schemas exposed and 0 of 2 tables exposed. The selector lists public.music_tree_states and public.music_trees with warning indicators. The Policies view labels both API DISABLED and explicitly explains custom Data API permissions/access restrictions for some roles or operations. Automatically expose new tables is on; extra search path displays public and extensions.
- These displays must not be collapsed into a claim that no authenticated access exists, that anonymous access is allowed, or that a data leak/cloud outage is established. Custom or partial grants need a precise effective-role/operation check. Do not click table-exposure options, enable broader roles, disable RLS or save configuration merely to remove the warning. No such change was made.
- Remaining technical evidence is now precise: effective schema/table privileges for the app's required authenticated operations, and a synthetic authorized account/isolation round trip. The older unhealthy overview badge was not rechecked and is not independently classified as an additional defect. Existing deletion cascades/Free backup findings are reused, not repeated.

Sources checked: https://supabase.com/docs/guides/auth/auth-smtp and https://supabase.com/docs/guides/api/securing-your-api (grants control role/operation access; RLS controls rows). Live values above are independently observed; provider restrictions are attributed to documentation. No broad test suite or new review cycle was run for this documentation-only continuation. Application source under active E1.2 development was preserved. Music Tree remains No-Go for the requested new release pending production Auth email, remaining bounded grants/operation evidence, final privacy/contact work, E1.2 acceptance and explicit owner publication approval. Curigrove does not inherit Music Tree's Auth/DB blockers.
