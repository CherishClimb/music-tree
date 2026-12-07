# Music Tree creative memories PO decisions

Recorded: 2026-11-29 (Europe/Berlin).
Authority: explicit PO approval in the Music Tree chat following the Postcard Studio and Music Time Capsule planning proposal, revised by the subsequent PO Hybrid Storage decision on the same date. This records product decisions, not implementation authorization or milestone acceptance.

## Approved concept and milestone order

The child's actual Music Tree remains the central character. Preserve the original visual identity, real growth, leaves, fruits, achievements, unlocked creatures and avatar. Creative edits must never upgrade real progress or change practice records. Historical capsule contents remain unchanged after sealing.

| Milestone | Approved boundary |
| --- | --- |
| MT-E0 | Shared immutable Music Tree snapshot foundation |
| MT-E1.1 | Postcard creation, scenery, decorations and preview |
| MT-E1.2 | Personal album, private account cloud records/images, guest-local persistence, memory export/import, image download and parent-assisted sharing |
| MT-E2.1 | Capsule creation on the shared hybrid store, snapshot, piece name, notes and optional local-only audio playback/download |
| MT-E2.2 | Opening ceremony and historical comparison |

Execute in this order. Resolve and accept the necessary M1.2-R1 corrections first. Unrelated tutorial improvements, including M1.3-R1, are not an artificial dependency. Coordinate actual shared-file conflicts without absorbing tutorial work into MT-E0.

These IDs are adopted by this PO decision. The existing coordinating account roadmap did not contain them when inspected. This Music Tree decision record supplements that roadmap for these features; historical imported roadmap snapshots and accepted task records remain unchanged.

## Approved product decisions

1. **Hybrid storage, superseding the earlier local-only direction.** Registered users synchronize postcard records, capsule metadata, historical Music Tree snapshots and associated images through private account-owned cloud storage. Guests keep all content local. Reuse existing Music Tree accounts, with memory content separate from the practice synchronization payload. Appropriate export/import support remains required. Guest sign-in does not automatically transfer guest memories to an account.
2. **Simple parent-assisted sharing.** A parent helps download or share a postcard. No social network, public gallery, friend system, direct child messaging or complex parental verification.
3. **Optional audio, exclusively local.** Proposed maximum duration: **two minutes (120 seconds)**. File-size limit: **5 MB**. For both registered and guest users, store recordings only in browser-local IndexedDB; never upload audio. Support playback and audio-file download. Clearly explain device/browser specificity and lack of audio synchronization. A capsule remains accessible on another device without its recording. Enforce both limits in the future audio milestone; a concrete byte convention belongs in that proposal, not in MT-E0.
4. **Sealed capsules.** Content is immutable after sealing. Deletion is allowed. Opening dates are application-level restrictions, not tamper-proof encryption or a trusted-time service. Opening and rerecording never overwrite the past snapshot or current tree.
5. **Proportionality.** Size for the PO-reported three-user base. Prioritize creativity, visual quality and actual child value. Avoid speculative infrastructure, generic editors and unnecessary architecture reviews.

Maintain account-specific isolation for every local record, cached image, recording and cloud object. No cloud-audio bucket, streaming service, transcoding pipeline or audio synchronization infrastructure is planned.

The specific database layout, private image-storage configuration, future recording implementation and detailed implementation scopes are not separately approved by this record. They remain subject to each milestone's bounded proposal. Existing practice exports do not automatically include future memories; later export/import support must distinguish cloud-eligible records/images from local-only recordings. See the [revised storage and dependency plan](MT-E-STORAGE-PLAN.md).

## Authorization and next step

Authorized now: maintain the revised decisions and storage plan. MT-E0 scope and acceptance criteria are approved; preparation of its scoped Claude instruction waits for M1.3-R1 implementation acceptance, as clarified below.

Not authorized now: application implementation, correcting M1 on this task's behalf, final implementation instructions, developer/reviewer launches, changing the active task, live data access or configuration, deployment or Git commits/pushes. Later milestone execution still requires its own concrete proposal and approval.

The subsequent MT-E0 approval below supersedes the earlier pending-approval statements. Each implementation milestone retains its independent review and PO acceptance gates.

## MT-E0 scope approval and prerequisite check

PO subsequently approved MT-E0 scope and acceptance criteria, restricted it to read-only in-memory snapshot/rendering work, and requested the scoped Claude implementation instruction according to the existing workflow after M1-3 is done. No persistence, cloud changes or additional features. No new comprehensive architecture or cross-model plan review; retain focused independent implementation review before PO acceptance. Minimize Codex usage, reuse current evidence and assign authorized implementation/testing to Claude. Do not switch providers or launch reviewers/developers automatically.

Prerequisite records inspected on 2026-11-29:

- M1.2-R1 implementation: `MUSIC-TREE-M1-2-R1-IMPL-001/report.json` is `accepted`, at `2026-11-29T20:28:11.529Z`, with a matching completion marker. Independent review-2 recommends Accept with no required changes and records verification of the retry correction and preservation counterparts, 935 tests/74 files, lint/build and whitespace checks. This task inspected that evidence without repeating the suite. Its disclosed refresh-during-incomplete-startup naming limitation and visual/live-preservation gaps remain; acceptance is not release authorization.
- Original M1.3 implementation: `MUSIC-TREE-M1-3-IMPL-001/report.json` is `accepted`, at `2026-11-28T20:15:58.899Z`, with completion and independent review-1 Accept.
- M1.3-R1: `MUSIC-TREE-M1-3-R1-001` is an accepted planning task; no `MUSIC-TREE-M1-3-R1-IMPL-001` directory was found. Planning acceptance does not establish correction implementation completion.

PO explicitly clarified: **wait for M1.3-R1 implementation acceptance**. Hold MT-E0 instruction preparation until that gate is verified. This is a PO sequencing condition, not a new technical dependency on tutorial improvements. After the gate, prepare only the approved scoped Claude instruction using the existing workflow; retain focused independent implementation review before PO acceptance. No new task is activated and the completed M1 task records remain unchanged.

## Status and priority clarification (2026-12-04)

- The M1.3-R1 sequencing hold is cleared: `MUSIC-TREE-M1-3-R1-IMPL-001` is accepted (2026-11-30T20:32:08.842Z, completion marker present). The historical hold statements above remain as recorded.
- The PO approved the updated minimum MT-E0 implementation scope in chat on 2026-12-04 (task `MUSIC-TREE-MT-E0-IMPL-001`, baseline `5494e6f`). Claude implemented it; **MT-E0 is not accepted**. Independent WORK review and PO acceptance are pending. MT-E1.1 and MT-E1.2 are neither started nor accepted.
- Priority after E0 acceptance: **Postcard Studio (E1.1)**, then E1.2. The Music Time Capsule (E2.1/E2.2) remains deferred. Each still requires its own proposal and authorization.
- The Hybrid Storage decision is unchanged. E0 introduces no storage of any kind.

## Status update (2026-12-04, later)

- MT-E0 is **accepted** (`MUSIC-TREE-MT-E0-IMPL-001/report.json`, accepted 2026-12-04T12:09:11.554Z; independent review 2: Accept). The earlier "not accepted" statements above are historical.
- MT-E1.1 Postcard Studio was approved by the PO on 2026-12-04 and implemented under `MUSIC-TREE-MT-E1-1-IMPL-001` as a temporary, memory-only editor ([Postcard Studio](../postcard-studio.md)). It is **not accepted**; independent WORK review and PO acceptance are pending. E1.2 storage is not started; Time Capsule remains deferred.

## PO update: local postcard files before publication (2026-12-05)

- E1.1 is accepted: `MUSIC-TREE-MT-E1-1-IMPL-001/report.json` records acceptance at `2026-12-05T19:03:21.886Z`. Independent review 1 recommends Accept; the engine records a user acceptance override because developer history is partial. Preserve that distinction and the review's intermittent test-timing caveat.
- The PO requests E1.2 planning and implementation before publication, with the technical plan approved directly with Claude and implementation continuing in the same task after that approval. Claude remains the developer.
- The immediate E1.2 scope is **local finished-image saving only**: PNG download on desktop; the simplest browser-supported save flow to the phone's Photos/Gallery on mobile. The PO explicitly selected phone Photos/Gallery only, not a Music Tree album, to avoid cloud storage for now.
- An in-app album, guest IndexedDB memories, private account cloud records/images, and memory backup/import are deferred together. The approved hybrid architecture remains the future direction, not current implementation scope. Sharing is not prioritized; Time Capsule remains deferred.
- Browsers cannot guarantee a silent direct write into the phone photo library. Explain any required operating-system save action accurately and offer a usable PNG/image fallback. No new cloud service, upload, social sharing feature or photo-library permission mechanism is authorized.
- Reuse the accepted E0/E1.1 image and current artwork. Preserve all saved progress, account/guest isolation, initial leaves and growth/reward/punishment rules. No provider launch, push or deployment follows from recording this decision. See [the focused E1.2 scope](MT-E1-2-SCOPE.md).

## Status update (2026-12-05, later)

- The PO approved Claude's MT-E1.2 technical plan in chat on 2026-12-05, including offering the system save menu only on iPhone/iPad (Android and desktop use Download PNG), and a local headless Chrome evidence run with synthetic data.
- Local postcard saving is implemented under `MUSIC-TREE-MT-E1-2-IMPL-001` and is **not accepted**; independent WORK review and PO acceptance are pending. Real-phone Photos/Gallery saving is unverified. Album, cloud/guest-local memories, backup/import, sharing and Time Capsule remain deferred; publication still needs the legal/privacy release gate and separate owner approval.

## PO update: postcard sharing (2026-12-06)

- The PO approved parent-assisted sharing through the device's own menu on every device that supports it, and a small, hideable Music Tree signature on the card. This supersedes the 2026-12-05 statements that sharing is not prioritized and that the system menu is iPhone/iPad only. No backend, storage or messaging integration. See [the approved scope](POSTCARD-SHARING-SCOPE.md). Implemented, **not accepted**; deployment needs separate approval.

## PO update: postcard redesign (2026-12-07)

- The PO approved the "Paper Garden" redesign: five watercolour scenes instead of the six sceneries, a one-screen editor with the tabs Scene, Frame, Decor and Text, and one Share & Save button (Download PNG where sharing is not supported). See [the approved scope](POSTCARD-REDESIGN-SCOPE.md). Implemented, **not accepted**; deployment needs separate approval.
- Later the same day the PO approved keeping the magical sceneries beside the natural ones: two collections, Natural (Spring, Summer, Autumn, Winter; Winter is the default) and Magical (Starry Night, Christmas Glow, Ice Palace, Flower Garden). Frosty Morning and Cozy Cabin stay out. Implemented, **not accepted**.
- The PO then approved four more magical scenes from their own artwork (Lavender Mist, Enchanted Winter, Pastel Sunset, Celestial Dreams), generated for Music Tree with ChatGPT, for use and publication; higher-resolution versions may replace them later. Implemented, **not accepted**.
- On 2026-12-07 the PO **accepted** the redesign with all twelve scenes, postcard sharing and the demo button change, and approved committing and publishing them. The "not accepted" notes above are historical. The legal pages are not part of this release.
