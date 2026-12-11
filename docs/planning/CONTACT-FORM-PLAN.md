# In-house contact form: plan

Date: 2026-12-08. Requested by the PO as a separate task after publication. Built on 2026-12-09; the PO set up Gmail and Supabase the same day.

- **Outcome: ALIGNED.** The PO chose option B on 2026-12-08 (notification through Gmail), on condition that it costs nothing and is proven to work before anything is built.
- **Status (2026-12-11): live test message delivered; released** with the commit that contains this line (Music Tree first, then Curigrove). The independent review is still pending.
- **Risk: high**, because strangers' personal data would be stored. One independent review before acceptance is required by the project rules.
- Replaces the provider-based idea in `docs/legal/SHARED-CONTACT-FORM-PROPOSAL.md`.

## Goal

One shared contact form for Curigrove and its subprojects as a second contact route besides e-mail. No phone number, new provider, subscription or plan upgrade. Registration, password reset and the family tables stay unchanged.

## Design

1. **One page**, `/kontakt/` on Music Tree, where the Supabase project lives. Curigrove links to it with the topic preselected (`?thema=curigrove`). Fields: topic (Curigrove, Music Tree, other), reply address, message with limited length, optional name. No attachments, account ID or tree data. A hint asks people not to send passwords or details about children.
2. **One Supabase function** `contact` (`supabase/functions/contact/index.ts`) checks the input and sends the message to the Gmail mailbox (port 465), with the visitor's address as the reply address. The page asks for region `eu-west-1` (Ireland), where the database is. Messages are not stored in the database.
3. **Password:** a Gmail app password, stored only as a Supabase function secret. Never in the repository, the page or a chat. It can be withdrawn in the Google account at any time.
4. **Spam protection:** hidden trap field, length limits, allowed websites, and at most 10 messages an hour and 30 a day (`supabase/contact-form.sql`: one table with counts only, no personal data, no visitor access). Counts older than two days are removed when the next valid message runs the limit check (`contact_form_allow()`); there is no scheduled cleanup, so without further messages they stay longer.
5. **If sending fails** or the limit is reached, the page says so and shows the e-mail address. It never reports success unless Gmail accepted the message.
6. **Privacy notices** of Music Tree and Curigrove and both Impressum pages are updated together with the form.

## Is it possible without cost?

| Point | Result on 2026-12-08 |
| --- | --- |
| Supabase functions | Free plan: 500,000 calls a month, no overage price listed ([pricing](https://supabase.com/docs/guides/functions/pricing)) |
| Secret storage | Included; can be set in the dashboard ([secrets](https://supabase.com/docs/guides/functions/secrets)) |
| Gmail | About 500 messages a day ([limits](https://support.google.com/mail/answer/22839)). An app password needs 2-Step Verification and is withdrawn when the Google password changes ([app passwords](https://support.google.com/accounts/answer/185833)) |
| Supabase to Gmail | **Works.** Ports 25 and 587 are blocked. On 2026-12-08 a test function without a password reached smtp.gmail.com on port 465 from eu-central-1 and eu-west-1. |


## Verification so far (2026-12-09)

| Check | Result |
| --- | --- |
| Counting SQL in a local Postgres 17 with Supabase-like roles (`supabase/tests/contact-form.test.sql`) | All checks pass; 6 of 6 deliberate mistakes caught |
| Function with a fake mail server and counting endpoint (`index_test.ts`, `npx deno@2 test --no-config --allow-all`) | 8 of 8 steps pass; 8 of 8 deliberate mistakes caught |
| Page script in jsdom (`src/legal/contactPage.test.ts`) | 11 of 11 |
| Legal pages (`src/legal`) | All pass, including the new form text |
| Full suite on a copy of the live version plus these files | 1,506 of 1,507 pass. The one failure is a postcard test that also fails on the live version without these files: its picture count depends on today's date. |

| Live function and database after the PO's setup, without sending anything (2026-12-09) | 14 of 14 as expected: preflight 204 for the app's address; 403 without or with a foreign origin; 405, 415 and 400 for wrong method, type and JSON; trap field 200 without sending; invalid address, short message, unknown topic and a line break in the name 400; 401 without key; visitors refused (42501) for the counting table and its function |

| First live test messages (2026-12-11, three tries) | **Failed** (502 `send`); the limit check passed, so the counting works. Log: `contact: Gmail secrets missing`, so the function did not receive at least one Gmail secret |
| Diagnostics added (2026-12-11) | The function now logs `set`, `empty` or `absent` for each Gmail secret (never a value), plus lookalike secret names and the project. A missing secret returns 503 `setup` with the missing names before anything is counted; a Gmail error returns its code and reply number (e.g. `EAUTH` 535). Local test: 2 of 2 (9 steps); 3 of 3 deliberate mistakes caught |
| Postcard test fixed to one day (2026-12-08); it failed on days when the fixture's nibbler appears | 11 of 11 in UTC and Europe/Berlin; pinned to 2026-12-09 it fails as before |
| Full suite, lint and build on the release copy (TZ=UTC, as on GitHub, 2026-12-11) | 1,507 of 1,507 tests; lint and build pass |

| Live test message after the PO corrected the secrets and deployed the diagnostic version (2026-12-11) | **Delivered**: HTTP 200, and the PO received it in Gmail with the topic, name and reply address as sent |

| Publication (2026-12-11) | Music Tree `46e1a58` on master, GitHub run 48769297525 succeeded; `/kontakt/index.html`, `kontakt.js`, `datenschutz`, `impressum` and `legal.css` live and identical to the release. Curigrove `55ddaad` on main, Pages build succeeded; Impressum and privacy notice live and identical; the form link answers 200 |
| Review 8 correction (2026-12-11) | The Music Tree privacy notice (sections 9 and 13) no longer promises deletion "after two days": counts older than two days are deleted when the next valid message is sent and stay until then. Released with the commit that contains this row. Curigrove's pages give no deletion period and are unchanged |

Legal pages dated 11 December 2026, the day of publication. Not yet done: the independent review required for high-risk work.

## Legal limit

[CJEU C-298/07](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62007CJ0298) accepts a form answered by e-mail as a second route if contact is rapid, direct and effective. A form that is rarely read would not help. This plan is not legal clearance.

## Acceptance checks

- Visitors and signed-in parents cannot read or change the counting table or the secret.
- Header injection through name, address or topic is not possible.
- Length limits, trap field, hourly limit and the error path work.
- The account separation rules are checked again, because a table is added.
- Sign-up and password-reset tests pass unchanged.
- One synthetic message is sent, answered and deleted on the live project.

Undo: remove the page and its links, then the function, its secrets and the counting table, and withdraw the app password.

Source for the Supabase facts, read 2026-12-08: [API security](https://supabase.com/docs/guides/api/securing-your-api), [function limits](https://supabase.com/docs/guides/functions/limits).
