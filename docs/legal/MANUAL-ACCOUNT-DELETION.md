# Manual account deletion — Music Tree

PO decision: requests go to **contact@curigrove.com**. No in-app Delete Account function is required for the initial release. Owner/operator: Chu Lu. Verified on **5 December 2026**. This is an operator procedure, not authorization to delete anyone now.

## Verification and scope

Read-only inspection of production project `Music Tree` (`elvfdppwiuhsdzoejwcb`, Ireland/eu-west-1) confirmed:

| Existing relation | Referenced column | On delete |
| --- | --- | --- |
| `public.music_trees.owner_user_id` (`music_trees_owner_user_id_fkey`) | `auth.users.id` | **Cascade** |
| `public.music_tree_states.music_tree_id` (`music_tree_states_music_tree_id_fkey`) | `public.music_trees.id` | **Cascade** |

Both settings panels were left with **Cancel**, without saving. The public schema visualizer contained these two application tables. `cloudMusicTreeRepository.ts` stores the complete practice/profile/reward snapshot in the associated state row. Use **owner_user_id**, not an assumption that every historical tree ID equals the user ID. All trees owned by the verified account belong to its account-deletion scope.

The operator's existing session could inspect these project settings. Supabase documents admin deletion through **Authentication → Users**. The cascades support deletion of the Auth user and associated application rows. **No account was deleted, no destructive end-to-end test was run, and the final Auth deletion action/permission was not exercised.** This is verified schema evidence plus the supported admin procedure, not proof of a completed deletion. No service key was read or added to the app.

Current source checks: the cloud adapter uses only the two tables above. The working Postcard Studio implementation is temporary/in-memory and adds no cloud album or media store. New schemas, uploads, tables or features require a focused dependency recheck before applying this procedure; do not infer their deletion from these two cascades.

## 1. Receive and verify the request

- Acknowledge neutrally; do not disclose whether a claimed email has an account to an unverified sender. Record receipt and response deadline. Respond without undue delay, normally within one month; explain a lawful extension or refusal within that period where applicable.
- Match the request to the **registered account email and exact Auth UUID** privately in the correct project. Do not select by child name, avatar, practice details or approximate name matching. Do not put account identifiers or child records into the public repository, screenshots or an AI chat.
- Confirm control of the registered mailbox and the explicit intention to delete that account and its cloud tree/history. A From header alone is insufficient. Send a fresh confirmation to the address independently read from the account, not an arbitrary Reply-To. Use a fresh, unpredictable, single-use **deletion case code**, valid for at most 24 hours, and require a reply containing it and explicit deletion confirmation. This is an operator email exchange, not a new sign-in feature. It must not be a Supabase login/recovery token.
- Never request passwords, authentication codes, recovery links or browser/session tokens. Do not routinely collect identity documents. If there are reasonable doubts, a lost mailbox, competing claims or a child's/representative's request, pause the destructive action and use proportionate additional verification/authority evidence. Do not reject statutory rights merely because the sender cannot use the preferred mailbox route. Keep additional evidence only as needed.
- Explain irreversibility, the included account data, and the local-copy/backup limitations below. Offer the existing export before deletion if wanted; do not force an export or retain a complete copy as a deletion prerequisite.

## 2. Bound the exact deletion

1. Recheck project identity, verified email and UUID immediately before acting. Re-open the exact account after any delay; do not rely on a stale row selection or a bulk selection.
2. Read only the account identifier, matching `music_trees.id` values filtered by `owner_user_id`, and associated state-row counts/keys. Avoid opening the `state` JSON or unrelated users. Record the expected affected identifiers/counts privately and check them against the verified request. More than one tree is a reason to include/reconcile all owned trees, not to choose one arbitrarily.
3. Check current foreign keys and any newly added tables/triggers/storage dependencies. Known cloud scope is Auth identity/sessions plus the two application tables. Inspect metadata rather than dumping everyone's data. If scope or a cross-account dependency is unclear, stop before deleting.
4. The current app has no Supabase Storage upload path. If an account nevertheless owns Storage objects, investigate their provenance and exact ownership; do not delete a bucket, reassign personal files to another user or remove unrelated objects to force Auth deletion. Supabase can reject deletion when owned objects remain.

## 3. Delete through the existing admin service

- As the authorized operator, use the Supabase Dashboard's **Authentication → Users**, locate the exact verified account and select the permanent Auth-user deletion action. Independently recheck its UUID/email against the case before the final irreversible confirmation. This document and a general verification request are not per-account deletion authorization.
- Use hard deletion; soft deletion, a ban or merely deleting the tree is not completion. The documented admin API equivalent is `auth.admin.deleteUser(verifiedUuid, false)`, **server-side only** if an existing trusted admin tool is used. Do not implement an endpoint, embed an admin key in browser code or change permissions for this task.
- Let the **existing database cascades** remove that user's trees and their states. Do not delete the whole project, table or schema; do not issue an unfiltered DELETE, disable foreign keys/RLS, or work around an error by broadening the target.
- If Supabase returns an error, stop, inspect it without secrets and check actual state before any retry. Do not claim success or make manual partial deletions merely to bypass an unknown dependency. Obtain provider assistance for unexpected Auth/storage/trigger errors.

## 4. Check completion and prevent restoration

- Confirm the exact Auth UUID is absent, no `music_trees` rows remain for that owner, and no state rows remain for the previously recorded tree IDs. Use scoped identifiers/counts, not an export of unrelated records. A successful UI toast alone is insufficient. Check that the observed affected scope matches the private preflight list.
- Supabase removes refresh sessions on hard deletion, but an issued access JWT may remain valid until expiry. Do not promise instant invalidation of every token. The inspected ownership foreign keys prevent recreating a tree for the removed Auth UUID; the cascaded state rows no longer exist. Escalate if a different backend path permits writing without a live owner. Do not change global JWT/security settings here.
- Tell the requester the result, retained exceptions and remaining local/provider copies accurately. Keep only a minimal restricted case record: verification method, target UUID, dates, result and necessary exceptions. No practice snapshot or credential. Review/remove this record once evidence or backup-restoration protection no longer needs it; do not create an indefinite user blacklist.

## Local copies, exports and backups

Cloud deletion cannot remotely erase a browser cache, account safety copies, guest tree, downloaded backup or files held by the family. Ask the family to close affected Music Tree tabs, sign out, and remove **only this account's** browser copies on each device if wanted. The existing physical account prefix is `music-tree:v2:account:<exact-uuid>/`, including its snapshot, owner marker, positions and safety copies. Shared-origin auth session storage requires particular care. Do not run `localStorage.clear()` or instruct a blanket site-data wipe on a shared browser: that also removes unrelated guest/other-account data. Provide assisted, account-specific cleanup if needed; never ask for session values. Legacy unscoped copies must be identified by their owner rather than guessed. Downloaded exports remain under the user's control.

The live **Database → Backups** page explicitly states that the current **Free plan does not include project backups**. Therefore there are currently no scheduled project backups available there for the operator to restore. This does **not** prove immediate erasure from provider-internal infrastructure, operational logs or disaster-recovery copies. Their applicable retention/assistance remains governed by Supabase's terms; no exact internal purge period was verified. Do not promise zero residual copies or erase the entire project to remove one user.

Before each deletion, check whether the plan, PITR, manual dumps or operator exports have changed. Remove an affected person's data from operator-held copies where safely possible; restrict any necessarily retained evidence/copies. Do not destroy shared backups containing unrelated users merely to erase one account. For immutable retained backups, keep them out of ordinary use and record the deletion for reapplication. Any restore must remain isolated from live access until completed deletions have been reapplied and checked. Retention must follow the actual backup lifecycle, not a made-up universal number of days.

## Sources and limits

- [Supabase user management](https://supabase.com/docs/guides/auth/managing-user-data): supported deletion, Storage ownership constraints and token/session limits.
- [Supabase deleteUser reference](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser): permanent versus soft deletion and server-only admin credentials.
- [Supabase database backups](https://supabase.com/docs/guides/platform/backups), [retention/residency FAQ](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq): plan-dependent backups and provider processing limits.
- [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/): Arts. 12 and 17; proportionate identity verification and rights handling.
- Local sources: `src/data/cloudMusicTreeRepository.ts`, `src/storage/scopedStorage.ts`, `docs/cloud-persistence.md`, `docs/local-data-isolation.md`, `docs/postcard-studio.md`.

No live user list or stored tree contents were inspected for this verification. No real account/row/file was deleted, no SQL was executed, no backend setting changed, and no feature was implemented or deployed. Other publication questions remain separate. The first actual case still requires its verified request, final target check and post-deletion checks; this procedure does not waive them.
