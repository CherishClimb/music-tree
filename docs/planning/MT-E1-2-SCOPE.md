# MT-E1.2: local postcard image saving

PO scope decisions: 2026-12-05, Music Tree chat. Selected developer: Claude. No developer launched by this handoff. This is the product scope, not Claude's technical plan.

## Alignment and prerequisites

**ALIGNED** with the PO's revised local-only release scope and the accepted E0/E1.1 renderer. The prior hybrid album/storage plan remains a future direction, explicitly deferred by the PO to avoid cloud storage now. E1.1's report records acceptance at 2026-12-05T19:03:21.886Z; independent review 1 recommends Accept. Its acceptance override for partial developer history and intermittent test-timing caveat remain recorded, not erased.

Sources reused: project AGENTS/Development Workflow, MT-E-PO-DECISIONS, MT-E-STORAGE-PLAN, E0/E1.1 proposal and acceptance/review records, Postcard Studio documentation and current composition/download-free preview boundary. The original tree rendering, two-leaf baseline and adaptive canopy changes are already in the current Git baseline. No broad architecture reinvestigation is needed.

Risk: **Medium**, limited to deliberate export of an already composed local PNG, browser save behavior and asynchronous context isolation. Any account/cloud/IndexedDB persistence or auth change exceeds scope and requires a separate proposal; those domains remain high risk. No new user data is collected. General future storage alignment does not establish approval of a database schema or provider policy.

## Outcome and minimum scope

- Save the complete finished postcard as a real `.png` file on desktop, reusing the accepted composed Blob; preserve the immutable captured tree and creative edits.
- On mobile, prioritize a practical path to save the image into Photos/Gallery. Claude determines the minimum supported browser approach and documents what actually works. A website cannot silently choose the photo-library destination. If a browser needs a system action, image long-press or file-download fallback, say so plainly. Do not label opening a system sheet as a completed save.
- Keep actions simple and parent-assisted, with truthful loading/failure/cancellation messages and an intact design for retry. A neutral filename must not automatically disclose a child's name or account identifier.
- No Music Tree album, cloud memory/image uploads, IndexedDB/localStorage draft storage, memory backup/import, automatic guest transfer or dedicated social-sharing feature. The downloaded file is user-controlled and is not synchronized or remotely deletable by Music Tree.
- Preserve existing scenery/decorations, original artwork, real progress, practice payloads, account/guest transitions, logout/safe-hold behavior and URL cleanup. No dependencies or unrelated changes.

## Claude workflow and acceptance

One task: `MUSIC-TREE-MT-E1-2-IMPL-001`. Claude writes the focused technical plan in `MT-E1-2-PROPOSAL.md`, presents it directly to the PO, and waits for plan approval before implementing in that same task. Do not create another planning-only handoff loop. Stop for a material new product/security decision. Use the existing Shared AI intake/launch controls; do not edit engine acceptance or active-task records manually.

Acceptance: a usable complete PNG download; honest supported mobile save/fallback behavior; no new application/cloud persistence; no cross-context late export or leaked Blob URL; failure/cancellation does not discard the design; accessible actions and readable mobile/desktop layout. Use synthetic data for focused download/format/filename/error/cancellation/cleanup/context tests and real composed-image evidence. Browser evidence must distinguish desktop emulation from a real phone; do not claim iOS/Android photo-library saving without observing it. Run the normal lint/type/build checks and proportionate acceptance regression tests; reuse prior results accurately and retain failure details.

Independent WORK review is requested before PO acceptance; none is launched by this handoff. The PO wants this scope finished and accepted before publication. Publication also retains the existing legal/privacy release gate and separate explicit owner approval. No commit, push or deployment permission is granted to Claude by this task.

## Status (2026-12-05, later)

Claude's technical plan ([MT-E1.2 plan](MT-E1-2-PROPOSAL.md)) was approved by the PO in chat on 2026-12-05, together with a local headless Chrome evidence run. Implemented in `MUSIC-TREE-MT-E1-2-IMPL-001`: Download PNG on desktop and Android, Save to Photos through the system menu on iPhone/iPad (with Download PNG), truthful status texts, no persistence or network path. **Not accepted**; independent WORK review and PO acceptance are pending. Saving into real iOS Photos / Android Gallery was not observed on a device. See [Postcard Studio](../postcard-studio.md).
