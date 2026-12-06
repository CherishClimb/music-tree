# Music Tree hybrid memory storage and milestone dependencies

Date: 2026-11-29 (Europe/Berlin).
Status: revised planning proposal under the [PO Hybrid Storage decision](MT-E-PO-DECISIONS.md). Product storage direction is approved; implementation design, provisioning and execution are not authorized.

## Alignment and scope

**Pre-development outcome: ALIGNED.** Reuse existing Music Tree account identity and provider/client infrastructure. Keep creative memories separate from practice state and preserve M1 guest/account/tutorial isolation. The hybrid direction replaces the earlier local-only product proposal; there are no existing memory records to migrate in the inspected implementation.

Risk: **high**, because private child content, local account boundaries, cloud authorization and sealed data integrity are affected. Independent WORK review is requested/pending before future implementation acceptance; none is launched or completed by this planning revision. No developer is launched and the active M1 task remains unchanged.

Existing source evidence: `src/lib/supabase.ts` supplies the existing Supabase client/session; `src/data/cloudMusicTreeRepository.ts` stores practice `PersistedState` in `music_tree_states`; `src/cloud/CloudApp.tsx` establishes scoped account access; `src/storage/scopedStorage.ts` partitions current localStorage. Reuse their identity and lifecycle principles, not their practice payload or save queue. Current localStorage prefixes do not automatically protect a new IndexedDB store or cloud bucket.

Long-term alignment cannot be fully verified beyond M1/V1 and the explicit creative-memory decisions. Existing production database/storage policies, image-bucket availability, retention and operational deletion behavior have not been inspected. Later cloud work requires a bounded approved configuration/migration proposal and verification; E0 is not blocked on those details.

## Storage responsibility

| Content | Registered account | Guest |
| --- | --- | --- |
| Postcard record, message and composition | Private account-owned cloud record; scoped local draft/cache as needed | Local IndexedDB |
| Capsule metadata, piece, notes, adult message, dates and sealed snapshot | Private account-owned cloud record; scoped local draft/cache as needed | Local IndexedDB |
| Historical structured Music Tree snapshot | Versioned payload in the owning memory record | Versioned payload in the local memory record |
| Historical/composed PNG images | Private account-owned image objects referenced by the record | Local IndexedDB image Blobs |
| Optional performance recording | **Local IndexedDB only**, keyed to this account and memory | **Local IndexedDB only**, keyed to guest and memory |

No audio bytes, encoded audio, audio download URLs or local recording paths enter cloud memory records, image uploads, practice exports/sync or telemetry. A minimal `hasRecording` indicator may describe that a recording was made; it must never imply availability on the current device. Do not put an audio-derived representation in an image or other cloud field.

## Smallest proposed architecture

Use a feature-specific memory repository with guest-local and authenticated-cloud adapters. Prefer one memory-record shape with a kind discriminator for postcards/capsules, a stable ID, schema version, timestamps, snapshot and kind-specific content. Keep ownership in an authorized envelope; never use display names or the repeated child profile ID as ownership evidence.

For the account adapter, propose one separate memory table plus one private image bucket in the existing Supabase project. Reuse existing login/session identity; no new account service, shared-identity redesign or cloud-audio infrastructure. Final table names and migration details belong to E1.2's proposal. Store image object keys rather than permanent/public URLs; obtain authorized image access only when needed. Share a downloaded file through the parent-assisted action, not a public cloud link.

For the local adapter/cache and all recordings, propose one narrowly scoped IndexedDB database with records/assets as needed. Every key and query includes the trusted context: guest or authenticated account UUID, plus memory ID. Test all access paths, including lookup, export, import, deletion and late asynchronous results. Render no cached account content before account resolution; cancel requests and clear rendered state/object URLs on logout, switch or block. Retained local data stays in its owner scope. Tutorial has no persistent-memory capability; guests make no cloud memory calls. No automatic guest-to-account transfer.

Use explicit save, fetch-on-open and retry first. Do not add realtime subscriptions, a general offline sync engine or conflict-merging machinery for three users. A new record saved on device A must be fetchable on device B; refresh/reopen can fetch updates. Use stable IDs and conditional versions for retries/conflicts so a stale device cannot overwrite or resurrect a deleted/sealed record. Surface failures and keep the local draft for deliberate retry rather than claiming synchronization succeeded.

Keep images immutable per saved version. Prepare an image under its owner-scoped key, then finalize the matching record reference; show cloud-saved only after both succeed. Database and object storage are not one atomic transaction. Bound retry/cleanup for partial uploads and deletion belongs to E1.2 acceptance, without a speculative background cleanup service. Never substitute a newly rendered current tree for an unavailable historical image. Store distinct snapshot/composed images only when needed, avoiding duplicate uploads of identical output.

## Local audio and cross-device capsule behavior

Audio remains an optional attachment, not a prerequisite for loading a capsule. The cloud capsule contains everything needed to show its dates, piece, frozen tree/image and notes on another authorized device. Resolve audio separately from this device's context-scoped IndexedDB.

When local audio exists, allow playback and audio-file download through the capsule's opening-date rules. When absent, show: “This recording is not available in this browser. Recordings stay on the device and browser where they were saved and are not synchronized.” A missing recording does not turn the capsule into an error or hide its other content. Do not prompt a cloud restore or silently create a replacement recording.

Before recording/sealing, explain: “Your recording stays in this browser and is not uploaded. Clearing browser data may remove it. Download it after opening to keep a copy.” Enforce the approved proposed maximum of 120 seconds and 5 MB; support permission-denied, interrupted recording, full/unavailable IndexedDB and unsupported recording/playback formats. Stop microphone tracks and release temporary URLs when finished or cancelled. No transcription, streaming, cloud backup or transcoding service.

Prepare and persist optional audio locally before confirming a seal with that attachment. If audio saving fails, preserve the draft and offer retry or an explicit choice to seal without audio. A failed cloud save does not delete a successful local recording; show the capsule as pending cloud save and allow deliberate retry. After successful sealing, content and audio are immutable; a new take creates a new memory rather than changing the original. Missing local audio on another device does not weaken sealed-content checks.

Delete the local recording when deleting a capsule on that device. On other devices, reconcile against authoritative cloud deletion when they next connect and remove the associated cached record/audio. Keep a minimal deletion marker/version if needed to prevent stale retries from recreating the capsule; no permanent content archive is implied. Explain that an offline device or separately downloaded file cannot be remotely erased immediately. Logout retains audio privately in its account scope; it must not expose it to another account. Final deletion/marker retention details require E1.2/E2.1 acceptance criteria, not a new retention service.

## Export and import

Preserve the prior export/import requirement. Memory backup is separate from the existing practice backup. Distinguish a cloud-eligible record/image bundle from explicitly selected local recording files. A bundle produced on another device cannot include audio it does not possess; label omissions clearly. Let users download available recordings as ordinary audio files in addition to any later backup packaging.

Validate versions, sizes, object ownership and sealed content before import. Explicitly confirm replacement/conflicts; do not merge users or practice state. Cloud serialization must use an allowlist that excludes audio even when an imported bundle includes recordings. Any restored recording goes only to the current authorized context's IndexedDB; never to a cloud upload queue. Do not automatically upload guest exports at sign-in. A manual account import, if offered, is a separate explicit user action within the later approved import scope.

## Revised milestone dependencies

The adopted order remains M1.2-R1 correction/acceptance → E0 → E1.1 → E1.2 → E2.1 → E2.2. No unrelated tutorial work or future shared identity milestone is added.

| Milestone | Storage responsibility and prerequisite | Exit evidence |
| --- | --- | --- |
| MT-E0 | In-memory structured snapshot and PNG only. M1.2-R1 correction is reviewed and accepted. PO requires M1.3-R1 implementation acceptance before scoped Claude instruction preparation. No cloud/IndexedDB dependency. | Scope and acceptance criteria approved. Detached, versioned and transport-neutral output; authentic original rendering; no writes/uploads; account-transition isolation. Focused independent implementation review before PO acceptance. |
| MT-E1.1 | Temporary postcard composition using accepted E0. | Creative edits remain temporary and cannot modify real progress. No cloud save or album claim. |
| MT-E1.2 | Establish shared memory storage through the postcard album: guest IndexedDB, account cloud records/private images, scoped local drafts/cache, memory export/import, image download and sharing. Requires an approved minimal cloud schema/image-policy proposal and separately authorized configuration. | Guest-local and same-account two-device round trips; A/B/guest isolation; private image access; truthful save/retry/conflict states; deletion and partial-upload cleanup; separate practice payload unchanged. Review database and image policies before release. |
| MT-E2.1 | Reuse accepted E1.2 storage for capsule metadata/snapshots/images. Add sealed-content rules and local-only recording, playback and download. | First verify text/image capsules cross devices without audio; then verify optional IndexedDB audio, limits and failure handling. Network inspection proves no audio upload. Backend checks prevent sealed content updates, while allowing deletion. |
| MT-E2.2 | Opening ceremony and historical comparison using accepted E2.1. | With and without local audio, past/current trees and notes remain accessible when due. Test date boundaries, playback/download restrictions, reduced motion and no live-tree overwrite. |

Within E1.2, review the small storage/security slice before album integration; within E2.1, verify capsules without audio before adding recordings. These are reviewable checkpoints within existing milestone IDs, not extra product phases or permission to start later work.

## Future verification and gates

- Use populated synthetic guest/account A/account B/legacy fixtures; independently test database row access and private image-object access for both read and write/delete, including guessed IDs/paths and unauthenticated requests. Client filtering alone is insufficient.
- Verify cloud image/record upload requests contain no audio fields, bytes or encoded recordings; test imported bundles as well as direct recording. A test limited to a missing audio bucket is insufficient.
- Verify device B can open a capsule using its cloud snapshot/image/notes with an empty local audio store. Test browser-data clearing, missing/corrupt audio, quota failures and unavailable IndexedDB without hiding cloud capsule content.
- Verify stale responses, repeated saves, concurrent versions, missing images and deletions do not leak accounts, mutate sealed content or silently discard drafts. Restrict immutable sealed payload updates at the server boundary too; an opening date remains an application-level restriction.
- Check practice `PersistedState`, its backups and existing sync behavior stay unchanged. Audio failures must not block practice or imply practice save failure. Memory and audio statuses are separate and accurately worded.
- Use focused tests during each approved increment and the existing high-risk acceptance checks at its exit. No application tests, live requests, provisioning or independent review were performed for this documentation revision.

Next step: verify M1.3-R1 implementation acceptance, then prepare the scoped Claude instruction for the approved E0 proposal. E0's implementation boundary remains capture/rendering only. No additional architecture or cross-model plan review is requested. No implementation instructions, provider launch, schema change or milestone acceptance is produced here.

**Update 2026-12-04.** M1.3-R1 implementation is accepted and E0 has been implemented (`MUSIC-TREE-MT-E0-IMPL-001`, not accepted; review pending). As planned, E0 stores nothing: its versioned snapshot is transport-neutral plain data without owner identifiers, object URLs or paths, and its PNG is an in-memory Blob, so either the later account store or the guest-local store can hold them. This hybrid plan is unchanged; E1.2 (after Postcard Studio, E1.1) remains the first storage milestone. See [Music Tree snapshots](../tree-snapshots.md).

**Later update 2026-12-04.** E0 is accepted. E1.1 ([Postcard Studio](../postcard-studio.md)) is implemented as planned here, pending review: designs live only in component memory, nothing is stored or synchronized, and the composed card PNG is an internal Blob that E1.2 may later store. This plan and the E1.2 boundary are unchanged.

**PO revision 2026-12-05.** E1.1 is accepted (report `acceptedAt` 2026-12-05T19:03:21.886Z). Before publication, implement only local finished-PNG saving: desktop download and browser-supported mobile Photos/Gallery saving. The PO explicitly chose the phone photo library only, with no in-app album at present, to avoid cloud storage. Account cloud records/images, guest IndexedDB memories, album UI and memory backup/import are deferred; the hybrid architecture above is retained for a separately authorized future task. Sharing is not prioritized and Time Capsule remains deferred. No schema, bucket, new persistence or storage-policy changes belong to this E1.2 slice. See [current scope](MT-E1-2-SCOPE.md).

**Update 2026-12-05 (later).** Local finished-PNG saving is implemented (`MUSIC-TREE-MT-E1-2-IMPL-001`, not accepted). It adds no storage: the user receives a file on their own device that Music Tree does not keep, synchronize or delete. This hybrid plan remains the deferred future direction.
