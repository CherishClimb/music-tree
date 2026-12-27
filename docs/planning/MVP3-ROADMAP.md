# Music Tree · MVP3
2026-12-23 · Family use on a shared phone

Parents finish logging in one step. Children can visit their tree now or later and enjoy discovering what changed. Keep existing MVP1 and MVP2 records and behavior. Preserve account, guest, tutorial and legal flows. This milestone concerns Music Tree only.

## Recovery before development

[Pages deployment 48801945719](https://github.com/CherishClimb/music-tree/actions/runs/48801945719) built and deployed commit cee1baf1a41da37eac08d3a9e57e21bef73f5820. Source tree cb49d4fddf13def0dd1032001ebb115f057a6fc6. The companion archive contains the tracked source files. Keep this revision unchanged. The installation helper creates a local pre-mvp3-cee1baf tag and an isolated dev/mvp3-family worktree. It never pushes. A push to master deploys Pages.

Before release, discard no work. Keep using the original checkout for the baseline. After release, prepare a reviewed revert of just the MVP3 changes on a separate branch, keep intervening fixes and verify the build before a separately authorized deployment. For exact source recovery, open a fresh detached worktree at the tagged commit or extract the archive to a new folder. Never reset shared history, clear storage or restore family records as part of a UI rollback. Hosting settings, account data, environment variables and backend contents are outside the source snapshot.

## 3.1 · Parent and child views — owner accepted 2026-12-23; not released

- Signed-in families start on the parent dashboard. One prominent tree button opens the existing child world without recording practice. Teacher tools are under More. Keep a direct way back from teacher tools.
- Save stays on the form. Save & Show Tree uses the identical save path and opens the tree only after local persistence succeeds. Preserve pending cloud sync and error reporting. Invalid or failed writes stay with the parent. Under the later explicit owner decision, Save & Show Tree on an exact already-saved entry opens its existing tree read-only; ordinary Save retains duplicate-write protection. Use English, German and Chinese labels for new controls.
- Hide the role switcher, parent tools, account email and logout in the child view. Keep the child's existing tree, tasks, spirits, rewards and postcards. Hold for two seconds to return, including keyboard support. Cancel early release and interrupted gestures. A fresh load starts with the parent. This is a shared session with no security separation, PIN or password prompt.
- No changes to guest navigation, auth, database, storage schema, growth, seasonal art, rewards or scoring. No new accounts, pairing or animation code.
- Verify on a narrow phone and desktop. Exercise both saves, failure and backdating, return, refresh, teacher tools, logout and account switching, guest and postcards. Check existing data after reload. Run relevant Vitest tests, full suite, lint and build. Review before deployment. Pause for owner acceptance before 3.2 and preserve the accepted 3.1 revision as a second checkpoint.

## 3.2 · The Melody of Growth — owner accepted 2026-12-27; independent review pending, release requested

- Let the child discover growth at their own pace. Save now and visit later or open immediately. Waiting notes gently float, breathe and shed a few soft sparks. Vary note shapes and match the glow to each new leaf within the seasonal palette.
- After a tap, play a soft harmonious piano tone if sound is enabled. Under the later owner-approved refinement, quietly dissolve the note into 0.45 seconds of star sand without a visible trajectory. The owner’s subsequent still-leaf correction uses a 2.4-second layered unfurl after the branch bud, followed by exactly two seconds of glow. The new leaf, neighboring leaves and branch stay still after opening; no finishing sway.
- Use only present, unlocked spirits. Stagger subtle reactions according to proximity and character. Vary timing, amplitude and participation. Flyers beat wings 2–5 times, jumpers hop 1–3 times. Avoid synchronized loops. Keep sound optional and support reduced motion, skip, touch and keyboard.
- A few new leaves can each have a note. Group long absences into short batches of at most three; each subsequent bud begins after the preceding leaf opens, with a 0.2-second pause. A single leaf takes 5.35 seconds and a three-leaf batch 11.15 seconds. Remember each leaf after its completed glow; interruptions leave unfinished discoveries available. Never promise a leaf on every save. Show the normal tree when no growth is pending. Reconcile corrections, losses, stage changes and old accounts against real growth. Preserve existing spirit arrival rules.
- Reveal is visual only. No accounting changes on tap, skip, repeated tap, reload or interrupted playback. Before coding, check existing stable leaf IDs and snapshots. Decide how to remember viewed growth per child without mixing accounts or replaying all historical leaves. Discuss any required persistence changes separately. Test offline, re-entry and animation cleanup.
- Preview on mobile with a child. Can they discover the note unaided, enjoy the reveal and come back later voluntarily? Capture feedback without adding analytics.

## Later
Device pairing, dedicated child sessions, independent teacher accounts and invitations remain outside MVP3. No parent PIN.

## Implementation decision (2026-12-23)

After accepting 3.1, the owner authorized 3.2 and separately approved device-local viewing markers per account and child. Existing trees establish a baseline on first use; devices remember separately. Viewing metadata is separate from practice/cloud snapshots and never changes growth or rewards. Independent review, physical-phone/child feedback and release approval remain separate gates.
