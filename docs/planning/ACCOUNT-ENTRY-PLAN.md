# Account entry on Welcome: detailed technical plan

Task `MUSIC-TREE-ACCOUNT-ENTRY-PLAN-001`, **planning only**. Planning risk: Medium. The later implementation is **High risk** (authentication UI and the guest-data guard) and needs its own Task ID, PO authorization, an explicit boundary for the frozen auth files, and an independent cross-model review.

Nothing in this document has been implemented or tested. "Verified" means read from the current working tree on 2026-11-29. "Proposed" means a design for the later task.

## 1. Authority, baseline and status

### 1.1 Sources read (Verified)

- Project instructions: `AGENTS.md`, `CLAUDE.md`, `docs/ai/DEVELOPMENT_WORKFLOW.md`, `docs/ai/ACTIVE_TASK.md`.
- Shared AI: `C:/Users/viven/Desktop/AI Programmer/AGENTS.md` and `docs/WORKFLOW_CONTRACT.md`. Read: the responsibilities split, the planning and implementation tasks, the developer-result exception to `.ai/**`, and the review loop.
- This task: `.ai/workflow/tasks/MUSIC-TREE-ACCOUNT-ENTRY-PLAN-001/instruction.json`, `report.json` and `review-policy.json` (`by-risk`).
- Accepted work:
  - `MUSIC-TREE-M1-2-R1-IMPL-001`: `completed.json` 2026-11-29, `review-2` accept.
  - `MUSIC-TREE-M1-3-R1-001`: plan `completed.json` 2026-11-28, `review-2` accept.
- Planning docs and product docs: `docs/planning/M1-2-R1-PLAN.md`, `docs/planning/M1-2-R1-SAFETY-CORRECTIONS.md`, `docs/planning/M1-3-R1-PLAN.md` §11, `docs/guest-mode.md`, `docs/tutorial.md`, `docs/local-data-isolation.md`, `docs/authentication.md`.
- Source:
  - `src/auth/LoginScreen.tsx`, `src/auth/AuthGate.tsx`, `src/auth/AuthenticatedApp.tsx`, `src/cloud/CloudApp.tsx`;
  - `src/entry/WelcomeScreen.tsx`, `src/entry/entry.css`;
  - `src/guest/GuestEntry.tsx`, `src/guest/GuestApp.tsx`, `src/guest/GuestStatus.tsx`, `src/guest/saveTracker.ts`;
  - `src/i18n/messages.ts`, `src/featureFlags.ts`;
  - tests: `src/auth/AuthGate.test.tsx`, `src/entry/WelcomeScreen.test.tsx`, `src/i18n/messages.test.ts`.

### 1.2 Baseline (Verified)

- Branch `dev/music-tree-auth-001`, HEAD `496bf51`. The accepted M1.1–M1.2-R1 work is uncommitted in the working tree. This plan is based on these SHA-256 values:

| File | SHA-256 |
| --- | --- |
| `src/auth/LoginScreen.tsx` | `f572026548ce97183368c17c694a5aaa0639c09ea14e0fb2a57a696daa9ddd47` |
| `src/auth/AuthGate.tsx` | `453b50e1a585b0da3d1ba3674b015cd4334713f57b1fd556a4a5d96ca311da90` |
| `src/auth/AuthenticatedApp.tsx` | `e76baaa088b9d643b17132614efe83324da09dbd9f6f0380d7cb05bbd5f4b0a5` |
| `src/entry/WelcomeScreen.tsx` | `95f875a299e5925484c61613c3d8802ceaa2afa500cba5435625c8e72c135ae8` |
| `src/entry/entry.css` | `e205f926cf8be07e712b4d7dbc3a308d742c2277810c88c00812b60a9c468449` |
| `src/guest/GuestEntry.tsx` | `f56d5e1495d7577accddd75817768c7e5804c43bbc975179b94f1f765013e761` |
| `src/guest/GuestApp.tsx` | `378d1bc7e79607475cc3335615b1be08b67f2f742d8dd6c7c256ee7175e762e8` |
| `src/i18n/messages.ts` | `a98eb1498265be8f260e3ebf0d2ac471156fd5ccca19692d85db8e149026a956` |
| `src/featureFlags.ts` | `6bb0d7afa46a3c107ab6d90d107077a2e65b9b2a0003c2857332ebf08fd5d033` |
| `docs/planning/M1-3-R1-PLAN.md` | `99175a3c…6b126` (matches the accepted plan) |

- **Tutorial task status:** `MUSIC-TREE-M1-3-R1-IMPL-001` has only `instruction.json`: no launch record, report or developer result.
  - Source has no `growthStory`/`onGrowthStory` yet. Welcome still has the legacy `onTutorial` block.
  - So the tutorial implementation has **not started** here (as far as these files show). It is not the active Shared AI task.
  - This plan does not touch its records.

### 1.3 Alignment outcome

**ALIGNED** for planning. The entry reuses the existing sign-up form, the existing guest guard and the existing return control. The resulting implementation is **NEEDS DECISION** on two small points only (§9: D1 and D2). The PO decides those when authorizing implementation.

**Long-term alignment cannot be fully verified** for one reason: there is no approved policy on who may create an account (for example parent-only, or any age-related notice). Today's login form already offers account creation without such a policy. This plan neither adds nor removes that capability; it only makes it reachable in one step.

## 2. Source-confirmed facts

1. **Sign-up already exists.** `LoginScreen` has `creatingAccount` state (default `false`, `LoginScreen.tsx:9`).
   - Submit calls `client.auth.signUp({ email, password, options: { emailRedirectTo: origin + pathname } })` when `creatingAccount` is set, otherwise `signInWithPassword` (`:29-34`).
   - When there is no session, it clears the password and shows "Check your email for a confirmation link, then come back to log in." (`:37-39`).
   - The toggle "Create account" / "Back to log in" resets the password visibility, the error and the message (`:85-90`). It keeps the email and password.
   - "Forgot Password?" appears only in log-in mode.
2. **No mode prop exists.** `LoginScreen` takes `client`, `sessionError` and `initialRecoveryRequest`. The only way to reach sign-up today is the toggle.
3. **AuthGate signed-out hook** (`AuthGate.tsx:16-24, 42-48, 182-195`):
   - `renderSignedOut(showLogin)` and `renderLoginReturn(returnToSignedOut)`.
   - A single boolean, `loginRequested`, decides whether the login form shows.
   - The login form also shows while `requestNew` (a new-link request after recovery) or a session-restoration `error` is set.
   - A `SIGNED_IN` event clears `loginRequested` (`:85`).
   - Recovery (`recovery.kind !== 'none'`, `:185`) and loading (`:189`) are evaluated before the signed-out branch, so a recovery callback or a stored session never shows Welcome.
4. **Opening the login form unmounts GuestEntry.** AuthGate renders `renderLoginReturn + LoginScreen` instead of `renderSignedOut`. The preserved, hidden guest session and its in-memory state therefore end.
   - This is why `GuestEntry.requestSignIn` (`GuestEntry.tsx:166-169`) asks for `signInDiscardConfirm` while the tracker is `failed`.
   - Saved guest data is in `music-tree:v2:guest/` and survives. Returning via "Back to start" remounts GuestEntry with a fresh probe.
5. **The one guarded path has two callers:** Welcome's "Already have a tree? Sign in." and the D6 "Continue to sign in" (`GuestStatus.tsx:51` → `GuestApp.onUseAccount` → `requestSignIn`). The D6 warning text is unchanged and comes first.
6. **No guest data transfer.** An account mounts `CloudApp` with its own account scope (`CloudApp.tsx:248-257`). Guest data uses only the guest scope (`docs/guest-mode.md` §Isolation). Legacy keys are not guest keys.
7. **Flags.** Welcome exists only when `FEATURES.guestMode && !FEATURES.safeHold` (`AuthenticatedApp.tsx`).
   - `guestMode` is `import.meta.env.DEV`, so every production build shows the M1.1 login only.
   - The new control therefore inherits the same development-only exposure. No new flag is needed.
8. **Text sources.** The `Messages` type and `messages.test.ts` enforce DE/EN/ZH key parity. `LoginScreen` and `AuthGate` texts are English-only literals today (localization is M6).
9. **Focus today.** Opening the login form has no focus management: the clicked Welcome button unmounts and focus falls to `body`. The first Tab reaches "Back to start", then Email.

## 3. Design (Proposed)

### 3.1 User-visible result

- Welcome keeps its accepted order:
  1. language;
  2. primary "Grow my Music Tree" / "Continue my tree";
  3. "Discover the magic" (the existing `MusicTreeStory`);
  4. the growth-story entry "How your tree grows" (added by M1.3-R1);
  5. "Already have a tree? Sign in.".
- **New:** one text button, **"Create an account"**, directly after Sign in, on the same line where width allows.
  - It uses the existing `entry-text-button` style.
  - There is no card, no form on Welcome, no badge and no extra note.
- Clicking it runs the same guest guard as Sign in, then shows the existing login card **already in "Create your account" mode**. "Back to start" is shown above it as today.
- Everything after that is today's form: "Create account" submit, "Back to log in", busy text, errors and the email-confirmation message.

### 3.2 Interfaces (smallest backward-compatible change)

**`LoginScreen`** (frozen auth file; edit needs explicit approval):

```ts
export type AuthEntryMode = 'login' | 'signup'
export function LoginScreen({ client, sessionError, initialRecoveryRequest = false, initialMode = 'login' }: {
  client: SupabaseClient; sessionError: string; initialRecoveryRequest?: boolean; initialMode?: AuthEntryMode
})
// only change in the body:
const [creatingAccount, setCreatingAccount] = useState(initialMode === 'signup' && !initialRecoveryRequest)
```

- `initialMode` is read once at mount, exactly like `initialRecoveryRequest`.
- A recovery request always wins: the reset form shows first, and its Back returns to log-in mode.
- Default callers, including the M1.1 path with no hook, get byte-identical behavior.

**`AuthGate`** (frozen auth file; edit needs explicit approval):

```ts
renderSignedOut?: (showLogin: () => void, showSignUp: () => void) => ReactNode
```

- **A second callback, not a parameter on `showLogin`.** Existing callers pass `showLogin` directly as `onClick`. A mode parameter would receive the click event; a separate callback cannot be misread. Existing one-argument callers type-check unchanged.
- **State.** `loginRequested: boolean` becomes `requestedMode: AuthEntryMode | null`.
  - `showLogin` sets `'login'` and `showSignUp` sets `'signup'`.
  - `returnToSignedOut` and the `SIGNED_IN` clear (`:85`) set `null`.
  - Every existing `loginRequested` truth test becomes `requestedMode !== null`.
- **What is passed to `LoginScreen`:**
  - `initialMode={requestedMode === 'signup' && !requestNew && !error ? 'signup' : 'login'}`.
  - A restoration error or a post-recovery new-link request therefore always shows today's log-in form.
- **Unchanged:**
  - the `!supabase` branch, which shows the same "not configured" card for either mode;
  - the recovery branch, the loading branch and logout;
  - the Supabase client, `emailRedirectTo` and the recovery order.

**`AuthenticatedApp`**: forwards the callback as `renderSignedOut={(showLogin, showSignUp) => <GuestEntry … onShowLogin={showLogin} onShowSignUp={showSignUp} />}`. Nothing else changes.

**`GuestEntry`**:

- Add the prop `onShowSignUp?: () => void`.
- Generalize the guard without changing its logic:

  ```ts
  const requestAccount = (open: () => void, message: string) => {
    if (tracker.get() !== 'failed') { open(); return }
    if (window.confirm(message)) open()
  }
  const requestSignIn = () => requestAccount(onShowLogin, t.signInDiscardConfirm)            // Welcome Sign in + D6, unchanged text
  const requestCreateAccount = onShowSignUp ? () => requestAccount(onShowSignUp, t.createAccountDiscardConfirm) : undefined
  ```

- Pass `onCreateAccount={requestCreateAccount}` to `WelcomeScreen`.
- The D6 "Continue to sign in" keeps `requestSignIn` and log-in mode.
- The guard still never reads, writes, copies or transfers guest data.

**`WelcomeScreen`**:

- Add the prop `onCreateAccount?: () => void`.
- **Without the prop, the markup is identical to the baseline.** The existing H7, W1 and W6 assertions stay valid for prop-less renders.
- With the prop, Sign in and the new button sit in one wrapper:

  ```tsx
  <div className="entry-account">
    <button type="button" className="entry-text-button entry-signin" onClick={onSignIn}>{t.welcomeSignIn}</button>
    <button type="button" className="entry-text-button entry-create-account" onClick={onCreateAccount}>{t.welcomeCreateAccount}</button>
  </div>
  ```

  Without the prop, the Sign in button renders bare, as today.

**`entry.css`**:

- `.entry-account { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 12px; }`.
- In the wide-layout media block, `justify-content: flex-start`, matching `.entry-tutorial`.
- No other rule changes.

**`messages.ts`**: two new keys, EN/DE/ZH parity only (§3.4).

### 3.3 State and reset behavior

| Situation | Behavior |
| --- | --- |
| Welcome → Sign in | `requestedMode = 'login'`; login card in log-in mode (today). |
| Welcome → Create an account | `requestedMode = 'signup'`; same card in sign-up mode: "Create your account", `new-password`, `minLength 6` help, no "Forgot Password?". |
| Sign-up → "Back to log in" | Existing toggle; mode switches inside `LoginScreen`, email/password kept, error/message cleared (unchanged). |
| "Back to start" | `returnToSignedOut` → `requestedMode = null`, `requestNew = false`, error cleared; `LoginScreen` unmounts (state discarded); GuestEntry remounts Welcome (fresh probe, as today). Opening either entry again starts a fresh form in that mode. |
| Submit busy | Unchanged: inputs and buttons disabled, "Please wait…", duplicate submit ignored. |
| Sign-up error | Unchanged: provider message in `role="alert"`. Mode stays sign-up. |
| Sign-up, confirmation required (no session) | Unchanged: password cleared, confirmation message in `role="status"`. Mode stays sign-up. The user clicks the email link later; the redirect back to `origin + pathname` is unchanged. |
| Sign-up returns a session | Unchanged: `SIGNED_IN` → `requestedMode = null` → the new account's own `CloudApp`. The guest scope is untouched, and nothing is copied or merged. Log out returns to Welcome. |
| Recovery callback/event, or stored session | Evaluated first (unchanged). Welcome and both entries never render. |
| Post-recovery "request new link" / restoration error | Log-in form forced (`initialMode` falls back to `'login'`). |
| Another tab signs in | Existing session behavior; `requestedMode` cleared by `SIGNED_IN`. |
| `safeHold` on or `guestMode` off | No Welcome, so no new control. The M1.1 login is unchanged, and the byte-identity tests still apply. |
| Supabase not configured | Same "not configured" card for either entry, with Back to start (today's Sign-in behavior). |

**Focus.** This plan proposes no new focus management, to keep both auth files' diff minimal. The created-account path matches today's Sign in path (focus falls to `body`; first Tab reaches Back to start). Decision D2 (§9) offers an optional, symmetric improvement.

### 3.4 Copy (EN/DE/ZH)

| Key | EN | DE | ZH |
| --- | --- | --- | --- |
| `welcomeCreateAccount` | Create an account | Konto erstellen | 创建账户 |
| `createAccountDiscardConfirm` | This tab has changes that are not saved on this browser. Creating an account now closes the guest tree and discards them; they are not moved to the new account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first. | Dieser Tab enthält Änderungen, die in diesem Browser nicht gespeichert sind. Wenn du jetzt ein Konto erstellst, wird der Gast-Baum geschlossen und diese Änderungen gehen verloren; sie werden nicht in das neue Konto übertragen. Dein zuletzt gespeicherter Gast-Fortschritt bleibt in diesem Browser. Wähle Abbrechen, um sie zu behalten und zuerst zu exportieren. | 此标签页中有尚未保存在此浏览器中的更改。现在创建账户会关闭访客树并丢弃这些更改，它们不会转移到新账户。你上次保存的访客进度会保留在此浏览器中。选择“取消”可保留这些更改，并先将其导出。 |

- `signInDiscardConfirm` and every existing key stay byte-identical.
- The DE/ZH strings are proposals for PO/WORK wording review. Comprehensive language work stays M6.
- The login card itself stays English-only (existing limitation).

## 4. File-level plan (later implementation; nothing changed now)

| File | Change | Owner / conflict note |
| --- | --- | --- |
| `src/auth/LoginScreen.tsx` | Optional `initialMode` and the exported `AuthEntryMode` type; the initial `creatingAccount` value. | **Frozen** (excluded by M1.3-R1-IMPL). Needs explicit PO boundary approval. |
| `src/auth/AuthGate.tsx` | Second `renderSignedOut` callback; `requestedMode` state; `initialMode` pass-through. | **Frozen**, same as above. Recovery and session code must not change. |
| `src/auth/AuthenticatedApp.tsx` | Forward `showSignUp` as `onShowSignUp`. | In M1.3-R1-IMPL include. |
| `src/guest/GuestEntry.tsx` | `onShowSignUp` prop; `requestAccount` guard helper; `onCreateAccount`. | In M1.3-R1-IMPL include (adds the growth-story overlay). |
| `src/entry/WelcomeScreen.tsx` | Optional `onCreateAccount`; `entry-account` wrapper. | In M1.3-R1-IMPL include (replaces the `onTutorial` block). |
| `src/entry/entry.css` | `.entry-account` rules. | In M1.3-R1-IMPL include. |
| `src/i18n/messages.ts` | Two keys × 3 locales. | In M1.3-R1-IMPL include. |
| `src/auth/AuthGate.test.tsx`, `src/auth/LoginScreen.test.tsx` (new if needed), `src/entry/WelcomeScreen.test.tsx`, `src/guest/GuestApp.test.tsx` or `GuestHomeSafety.test.tsx` | Tests from §5. | Welcome and guest tests are shared with M1.3-R1-IMPL. |
| `docs/authentication.md`, `docs/guest-mode.md` | Describe the entry, the guard text and the unchanged sign-up flow. | `docs/guest-mode.md` is shared with M1.3-R1-IMPL. |

**Sequencing.** Serial: M1.3-R1-IMPL is implemented, reviewed and PO-accepted first. Account-entry implementation then starts from that accepted baseline, or from another baseline the PO explicitly agrees. The two tasks never edit at the same time.

**Adapting to the tutorial baseline:**

- If M1.3-R1 replaces `onTutorial` with `onGrowthStory`, the new wrapper still goes immediately around Sign in, after the growth-story control.
- If that baseline leaves no compact space beside Sign in, stop and return to WORK/PO.

**Explicitly out of scope:** no new dependency, router, provider, session store, flag, migration or recovery system; no change to Supabase configuration, redirects, RLS/schema, roles, storage ownership, deployment or `featureFlags.ts`; no guest-to-account transfer (M3).

## 5. Acceptance and test matrix (Proposed; mocked Auth only, no live sign-up)

| ID | Test | Expected |
| --- | --- | --- |
| A1 | LoginScreen, default props | Log-in mode; "Log in" submit; "Forgot Password?" present (existing tests unchanged). |
| A2 | LoginScreen `initialMode="signup"` | "Create your account" text, "Create account" submit, `new-password`, help text, no "Forgot Password?". |
| A3 | `initialMode="signup"` + `initialRecoveryRequest` | Reset-request form shows; its Back shows log-in mode. |
| A4 | A2 → "Back to log in" → "Create account" | Existing toggle works both ways, and email is kept. |
| A5 | Mode alone | Neither `signUp` nor `signInWithPassword` is called before an explicit submit. |
| A6 | Submit in sign-up mode | `signUp` called once with trimmed email, password and unchanged `emailRedirectTo`; the double-click guard holds. |
| A7 | Sign-up `{ session: null }` / error / throw | Confirmation message with password cleared / provider error / connection error. Identical to the existing toggle-path tests. |
| G1 | AuthGate hook, `showSignUp` | Sign-up card with return control; `signUp` not called. |
| G2 | AuthGate hook, `showLogin` (incl. passed directly as `onClick`) | Log-in card, as the existing test asserts. |
| G3 | `showSignUp` → Return → `showLogin` | Log-in mode: mode does not leak between openings. |
| G4 | `showSignUp` then a `SIGNED_IN` emit, then Log out | Account app mounts; logout returns to the hook, not the form. |
| G5 | Recovery callback/event, stored session, restoration error, post-recovery new-link request | Hook never renders, or log-in/reset forms show exactly as today. Sign-up mode is never forced. |
| G6 | No `renderSignedOut` (M1.1) and the `!supabase` branch | Existing byte-identity and not-configured tests pass unchanged. |
| W1 | WelcomeScreen with no `onCreateAccount` | Markup and H7 order unchanged. |
| W2 | With `onCreateAccount` | One native button "Create an account" directly after Sign in, inside `.entry-account`; Tab order language → primary → Discover → (growth story) → Sign in → Create an account; Enter/Space activate it. |
| W3 | Static CSS rule check (existing style of static layout tests) | `.entry-account` wraps; no fixed widths; inherits `entry-text-button`. No rendered-layout claim without separate screenshot permission. |
| S1 | Guest Not saved → Create an account → Cancel | `confirm` shows `createAccountDiscardConfirm`; no view change, no storage read/write, no tracker call; repository instance, drafts, D6 state and creature positions are preserved (same assertions as the existing G-series for Sign in). |
| S2 | Not saved → Create an account → OK | Sign-up card shows; guest scope bytes are unchanged; no account-scope write. |
| S3 | Not saved → Sign in / D6 Continue to sign in | Unchanged `signInDiscardConfirm` and log-in mode (existing tests). |
| S4 | Nothing unsaved → Create an account | No `confirm`; sign-up card shown directly. |
| I1 | `messages.test.ts` | Key parity across EN/DE/ZH passes with the two new keys. |

**Acceptance commands for the later task (not run now):**

- `npm test` (full suite), `npm run lint`, `npm run build`.
- Diff hygiene: only the §4 files changed, and the frozen-file diff is limited to §3.2.
- Independent WORK cross-model review (High risk).
- A live sign-up is excluded unless separately authorized with a non-child test mailbox.

## 6. Risks

- **R1 — Frozen auth files.** Two small edits to `AuthGate.tsx` and `LoginScreen.tsx` are unavoidable; the form has no other way to open in sign-up mode. Mitigation: optional props with unchanged defaults, G5/G6 regression tests, and an explicit PO boundary.
- **R2 — Guest unsaved data.** Same exposure as Sign in today: in-memory changes during Not saved are lost after an explicit OK. Mitigation: the accurate guard text (S1–S4). Refresh and close-tab are unchanged and not covered (existing, disclosed).
- **R3 — Child data protection.** One-step sign-up visibility may invite a child to create an account. No age or parent policy is approved (see §1.3). This plan changes no account capability. PO decision D1.
- **R4 — Shared files with M1.3-R1.** Five files and their tests are shared. Mitigation: strict serial order, a baseline hash check before editing, and a stop on conflict.
- **R5 — Production evidence missing.**
  - Not observed: whether production Supabase requires email confirmation or allows new sign-ups. `docs/authentication.md` gives setup guidance only.
  - Sign-up mail delivery was never live-tested.
  - None of this matters for exposure: the entry is visible only where `guestMode` is on (development builds).

## 7. Rollback

- Revert the §4 files to the accepted baseline.
- Everything added is optional props and two message keys, and no persistent data, schema or setting is created. Nothing needs to be restored.
- Accounts created during later authorized testing are not removed by a rollback. They would need a separately approved cleanup.

## 8. Assumptions (not verified)

- M1.3-R1 keeps Sign in as the last Welcome control, per its §11 contract.
- The DE/ZH translations are acceptable wording.
- Supabase `signUp` behavior is unchanged by this plan, because no call or option changes.

## 9. Decisions for the PO with the implementation authorization

- **D1 — Child data protection:**
  - Option (a), the recommendation: accept the entry as planned. Account creation is already one click away on the login card.
  - Option (b): first define an approved parent-only notice. That is a separate product decision, which this plan does not invent.
- **D2 — Focus:**
  - Option (a), the recommendation: keep today's behavior for both entries.
  - Option (b): move focus to the auth card heading on open for both Sign in and Create an account. This adds a `tabIndex={-1}` heading and an effect to `LoginScreen`, which widens the frozen-file diff.
