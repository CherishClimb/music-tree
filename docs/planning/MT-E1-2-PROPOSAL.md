# MT-E1.2 local postcard image saving: technical plan

Task `MUSIC-TREE-MT-E1-2-IMPL-001` (risk: medium). Product scope:
[MT-E1.2 scope](MT-E1-2-SCOPE.md) (PO, 2026-12-05). This is Claude's
technical plan inside that scope, not a new product decision.
Status: **plan approved by the PO in chat on 2026-12-05 (including the
iPhone/iPad-only system menu and the local headless Chrome evidence run);
implemented in this task. Independent WORK review and PO acceptance are
pending.** Implementation details: [Postcard Studio](../postcard-studio.md).

Pre-development outcome: **ALIGNED.** E0 (accepted 2026-12-04T12:09:11.554Z,
review 2 Accept) and E1.1 (accepted 2026-12-05T19:03:21.886Z, review 1 Accept,
with its recorded timing caveat) are verified from their `report.json` and
`completed.json`. Context reused instead of re-audited: E1.1 plan, Postcard
Studio documentation, current `PostcardStudio.tsx`, `composePostcard.ts`,
`postcardEnvironment.ts` and the existing tests.

## Reused, not re-planned

- The finished card is already a complete `image/png` Blob (1000 × 1400)
  produced by `composePostcardPng` from the frozen E0 capture when the child
  presses **Preview card**. Saving exports **that exact Blob**. Nothing is
  recomposed, recaptured or re-read from the live tree; the saved file is
  byte-identical to what the preview shows.
- Studio lifetime: it is unmounted on logout, account switch, guest pause,
  guest to account, safe hold, Home and any ineligible context (E1.1).
- `composePostcard.ts` and every E0 file stay unchanged.

## What the user sees

Save actions appear only on the finished-card preview (status *ready*), next
to **Back to editing**. The editor itself has none.

| Device (detected at preview time) | Primary action | Also offered |
| --- | --- | --- |
| Desktop / laptop | **Download PNG** | none |
| iPhone / iPad with file sharing support | **Save to Photos** (opens the system menu) | **Download PNG** (goes to the Files app) |
| Android and other touch devices | **Download PNG** | hint: press and hold the picture to save it |

Reasons:

- A website cannot write into the photo library itself. On iOS/iPadOS the only
  browser route to Photos is the system share menu with its **Save Image**
  entry (or long-press on an image). A plain download on iOS goes to Files, not
  Photos. So iOS gets the system menu as its primary route, with honest
  wording: the button opens the menu, the user chooses **Save Image**.
- On Android, Chrome's download lands in the Downloads folder, which Android
  gallery apps normally show. Its share menu has no generic "save to gallery"
  entry and would steer toward apps (including cloud upload targets), so
  Android gets the download, not the share menu.
- No dedicated sharing feature: the system menu is offered only on Apple touch
  devices, only as the save route, never labelled "Share".

Detection (`postcardExport.ts`, injectable for tests): Apple touch device =
iPhone/iPad/iPod user agent, or `MacIntel` platform with more than one touch
point (iPadOS desktop mode); system menu usable =
`navigator.canShare({ files: [file] })` is true for the actual PNG file. If
either check fails, the device falls back to the download row. Touch hint =
`matchMedia('(pointer: coarse)')`.

### Truthful messages (shown in a visible `role="status"` line)

| Event | Message (EN, provisional DE/ZH added) |
| --- | --- |
| Download handed to the browser | "Download started: music-tree-postcard-2026-12-05.png. Look in your downloads." (Android touch: "…It usually appears in your Gallery or Files app.") |
| System menu closed normally | "The phone menu has closed. If you chose Save Image, the postcard is in your Photos." Never "Saved to Photos". |
| User cancelled the menu (`AbortError`) | "Saving was cancelled. Your card is still here." |
| Menu or download could not start | "The picture could not be saved. Your card is still here. Try Download PNG, or press and hold the picture to save it." |

Studio copy that is no longer accurate changes: *This card is not saved* →
*Music Tree does not keep this card. Save it as a picture if you want to keep
it.*; the close confirmation adds that pictures already saved stay on the
device.

## File

- Name: `music-tree-postcard-YYYY-MM-DD.png` (device-local date). No child
  name, account ID, user ID or other identifier. The browser adds `(1)` for
  duplicates. iOS Save Image ignores the name.
- Type: the composed Blob is already `image/png`; the shared file is
  `new File([png], name, { type: 'image/png' })`. Bytes are not changed.
- The PNG keeps E1.1's transparent rounded corners (unchanged composition).

## Files and interfaces

| File | Change |
| --- | --- |
| `src/memories/postcards/postcardExport.ts` (new) | `postcardFileName(date)`, `detectSaveRoutes(png, platform)`, `downloadPostcard(url, fileName, container)` (temporary `<a download>`, clicked and removed in `finally`), `savePostcardToPhotos(png, fileName, platform)` (system menu; resolves `done` / `cancelled`, throws on failure). |
| `src/memories/postcards/postcardEnvironment.ts` | Adds a `savePlatform` entry (navigator share/canShare, user agent, platform, touch points, coarse pointer) with browser defaults; tests inject doubles. |
| `src/memories/postcards/PostcardStudio.tsx` | Preview state keeps the composed Blob next to its URL; save buttons, status line, double-activation guard, late-result guard. |
| `src/memories/postcards/postcardStudio.css` | Save row, status and hint layout (scoped classes), readable at 390 px. |
| `src/i18n/messages.ts` | New postcard save keys and the two revised strings in EN/DE/ZH (DE/ZH provisional, as in E1.1). |
| `src/memories/postcards/postcardExport.test.ts` (new), `PostcardStudio.test.tsx`, `postcardEntry.integration.test.tsx` | Tests below. |
| `docs/postcard-studio.md`, `MT-E1-2-SCOPE.md`, `MT-E-PO-DECISIONS.md`, `MT-E-STORAGE-PLAN.md` | Status lines and the temporary design vs. user-saved file vs. deferred album/cloud distinction. |
| `.ai/workflow/tasks/MUSIC-TREE-MT-E1-2-IMPL-001/evidence/**` | Browser harness and results. |

No other file changes. No dependency, no auth/cloud/storage/domain/page/App
change, no practice payload change.

## State lifetime, cancellation and cleanup

- **No async gap before hand-off.** The download link is created, clicked and
  removed synchronously in the click handler. The system menu is called
  synchronously in the click handler (iOS requires the user gesture). The only
  in-flight state is waiting for the menu to close. Content therefore cannot be
  produced or delivered after the studio has unmounted.
- **Late results.** A menu result is applied only if the studio is still
  mounted and the same preview is still shown (request token); otherwise it is
  dropped silently. Logout, switch, safe hold, Home or Back to editing while
  the menu is open never update a newer context.
- **Duplicates.** Both save buttons are disabled while the system menu is open.
  After a download hand-off the Download button is disabled for 1.5 s (timer
  cleared on unmount) so a double click does not save two files. Saving never
  re-runs composition.
- **URLs and elements.** Download reuses the preview's existing object URL; no
  new URL is created. The preview URL keeps E1.1's revocation (Back to editing,
  replacement, unmount). The temporary link is appended to the studio panel
  (the modal dialog makes the rest of the page inert) and removed in `finally`.
  `File` objects need no cleanup.
- **Failures keep the design.** Any save failure leaves the preview and design
  intact; the user can try again or go back to editing.
- **No persistence.** Nothing is written to localStorage, IndexedDB, cookies or
  the cloud; no network request is made. The saved file is outside Music Tree's
  control and is not synchronized or remotely deletable.

## Accessibility

Real `<button>`s with visible text; the status line is announced politely;
focus stays on the pressed button (or Back to editing if a button becomes
disabled). No action depends on long-press; the long-press hint is optional
help.

## Verification plan (synthetic data only)

| Test | Covers |
| --- | --- |
| `postcardExport.test.ts` | File name format, no identifiers; route detection matrix (desktop, iPhone, iPad desktop mode, Android, no `canShare`, `canShare` false); download link gets the given URL/name, is clicked once and removed even if click throws; system menu receives one `image/png` File with the exact bytes; `AbortError` = cancelled; other errors rethrown. |
| `PostcardStudio.test.tsx` | Editor has no save action; preview has Download PNG (desktop) or Save to Photos + Download PNG (iOS double); the downloaded/shared payload is the composed Blob byte-for-byte (real PNG signature fixture), never a recapture (capture count stays 1); truthful status texts for done/cancel/failure; no "saved to Photos" text; retry after failure; buttons disabled while menu is open and during the guard; Back to editing / unmount while the menu is open drops the result; no leftover link; URLs revoked. The existing "no download/share" assertion is narrowed to the editor and to *no share/album/export* labels. |
| `postcardEntry.integration.test.tsx` | Full account and guest sessions including a download: byte-identical scopes, practice payloads, backups, zero storage/cloud writes; logout and A → B with the system menu still open: studio gone, nothing delivered to the new context. |

Gates: focused tests during work; `npm run lint`; both
`tsc -p tsconfig.app.json` / `tsconfig.node.json --noEmit`; `npm run build`;
the full vitest suite once at the end with bounded workers
(`--maxWorkers=2`), reporting failures as they are (including the known E1.1
timing caveat). `git diff --check` and scope check.

**Real-browser evidence** (local headless Chrome, synthetic fixtures, temporary
127.0.0.1 server, throwaway profile, as in E1.1; needs your OK to run): real
composition, click Download PNG, capture the downloaded file via Chrome's
download directory, decode it and compare it byte-for-byte with the preview
Blob; screenshots at 1280 px and 390 px (iPhone and Android emulation) of the
save row. Emulation shows layout and route selection only.

**Not provable by me:** saving into real iOS Photos or Android Gallery. That
needs a real phone. I will write a 2-minute manual check for you (iPhone:
Save to Photos → Save Image; Android: Download PNG → Gallery) and report these
routes as **unverified** until you or a reviewer observe them.

## Known limits (to be documented)

- iOS: the system menu's entries vary by iOS version; older iOS without file
  sharing falls back to Download PNG (Files app) plus long-press.
- Android: whether a gallery app shows the Downloads folder depends on the
  maker; Files app is the guaranteed location.
- In-app browsers (e.g. inside messaging apps) may block downloads; long-press
  remains the fallback.
- Long-press on the preview image is browser behaviour, not an app action, and
  is unverified on real devices.

## Stop conditions

Stop and ask if the work needs an excluded file, a dependency, any persistence
or network path, or a product decision beyond this table (for example offering
the system menu on Android). After implementation: write
`developer-result.json`, stop for independent WORK review and PO acceptance.
No staging, commit, push, release switch or deployment.
