# Postcard Studio (MT-E1.1, local saving MT-E1.2)

Task `MUSIC-TREE-MT-E1-1-IMPL-001` (risk: high), built on the accepted
[Music Tree snapshots](tree-snapshots.md) (MT-E0). Technical plan:
[MT-E1.1 plan](planning/MT-E1-1-PROPOSAL.md). Product decisions:
[creative memories decisions](planning/MT-E-PO-DECISIONS.md).
**Status:** E1.1 accepted (2026-12-05T19:03:21.886Z). Local image saving
(task `MUSIC-TREE-MT-E1-2-IMPL-001`, risk: medium,
[MT-E1.2 plan](planning/MT-E1-2-PROPOSAL.md), plan approved by the PO
2026-12-05) is **implemented, not accepted**: independent WORK review and PO
acceptance are pending.
**Creative editing polish** (task `MUSIC-TREE-POSTCARD-POLISH-IMPL-001`,
risk: medium, [approved scope](planning/POSTCARD-POLISH-SCOPE.md)) is
**implemented, not accepted**: focused independent implementation review and
PO acceptance are pending. It adds three illustrated sceneries, five
decorations, an icon-only decoration palette, a soft selection glow instead of
the dotted ring, and a movable message.

Three different things, kept apart:

| What | Where it lives | Who controls it |
| --- | --- | --- |
| The **design** in the studio | Component memory only, while the studio is open | Discarded on close, leave, reload, logout or switch |
| A **saved picture** (E1.2) | A PNG file on the user's device (Downloads, Files, Photos) after a deliberate save | The user. Music Tree keeps no copy, does not synchronize it and cannot delete it |
| An in-app **album**, cloud records/images, guest-local memories, backup/import | Not built | Deferred to a separately approved task ([storage plan](planning/MT-E-STORAGE-PLAN.md)) |

## What the child can do

1. In the **child view** of a ready account or guest tree, press
   **Create a postcard**. The studio opens as a modal dialog and takes one
   picture of the actual tree through E0 (`useTreeMemoryCapture`): stage,
   remaining leaves (adaptive final canopies included), flowers, completed-piece
   fruits, reward fruits with their status, visiting friends and avatar.
2. Choose one of six sceneries: **Frosty morning** (default), **Starry
   night**, **Cozy cabin**, and the illustrated **Christmas Glow**, **Ice
   Palace** and **Enchanted Flower Garden**. Each paints only the card around
   the photo.
3. Add up to **8** stickers from nine kinds (star, music note, two notes,
   ribbon, snowflake, heart, smiley face, diamond, flower). The palette shows
   icons only; each button's name ("Add Heart") is its accessible name and
   tooltip. Each sticker lands on a free spot on the photo corners or the card
   margin. Move one by dragging, by selecting it and tapping a spot, or with
   the arrow keys (Shift: larger steps). Remove it with Delete/Backspace or
   the **Remove** button.
4. Type an optional message (at most 80 characters). It starts in the message
   area below the photo and can be moved anywhere on the card: drag it, select
   it and tap a spot, or focus it ("Message on the card: …") and use the arrow
   keys (Shift: larger steps). The whole wrapped message always stays inside
   the card, also after the text gets longer, wraps to more lines or changes
   script. Clearing the text forgets the place (the next message starts in
   the message area again); **Start over** resets everything.
5. **Preview card** composes the finished card image; **Back to editing**
   returns to the same design. **Start over** clears the design after a
   confirmation. **Close** (or Escape) asks first when the design has changes.
6. On the finished-card preview, save it as a picture (E1.2, below).

The studio always says: *Music Tree does not keep this card. It disappears
when you close the studio, leave this page or reload. To keep it, save it as a
picture from the preview.* The close confirmation adds that pictures already
saved stay on the device.

## Saving the finished card (MT-E1.2)

The save row appears only on the ready preview, never in the editor. It
exports **the exact PNG Blob the preview shows** (1000 × 1400, `image/png`):
nothing is recomposed, recaptured or read from the live tree.

| Device (decided when the preview is ready) | Buttons | Route |
| --- | --- | --- |
| Desktop / laptop | **Download PNG** | Temporary `<a download>` with the preview's own object URL, clicked and removed at once. |
| iPhone / iPad that can share this PNG file | **Save to Photos**, **Download PNG** | Save to Photos opens the system menu (`navigator.share({ files })`); the user chooses **Save Image** there. Download goes to the Files app. |
| Android and other touch devices | **Download PNG** | Download (Downloads folder; gallery apps usually show it). The system menu is not offered: Android's menu has no plain save entry and leads to apps, including cloud upload. |

Detection (`postcardExport.ts`): Apple touch device = iPhone/iPad/iPod user
agent, or `MacIntel` with more than one touch point (iPadOS desktop mode);
Save to Photos additionally needs `navigator.share` and
`navigator.canShare({ files: [png] })` to be true for the actual file. Every
check fails closed to the download. Touch devices also show *You can also
press and hold the picture to save it.*

**File:** `music-tree-postcard-YYYY-MM-DD.png` (device-local date), no child
name, account or user ID. The bytes are the composed PNG unchanged.

**Truthful status** (visible, announced politely; failures as an alert):

| Event | Message |
| --- | --- |
| Download handed to the browser | *Download started: {file}. Look in your downloads.* (touch: *…On a phone or tablet, look in the Files or Gallery app.*) |
| System menu open | *The menu is open. Choose "Save Image" to add the postcard to Photos.* |
| Menu closed normally | *The menu has closed. If you chose "Save Image", the postcard is in your Photos.* Never "saved to Photos": the menu does not report what was chosen. |
| Menu dismissed (`AbortError`) | *Saving was cancelled. Your card is still here.* |
| Download or menu failed | *The picture could not be saved. Your card is still here, so you can try again.* |

**Lifetime and safety.** The download link is created, clicked and removed
synchronously, and the system menu is requested synchronously inside the same
click, so no content is produced after the studio is gone. A menu result is
applied only while the same preview is still shown (request token); Back to
editing, a new preview, close, logout, account switch, guest pause or safe
hold drop it. Both buttons are inactive (`aria-disabled`, focus kept) while
the menu is open; a second Download within 1.5 s is ignored. No new object
URL is created for saving; the preview URL keeps its existing revocation. A
failed save keeps the preview and design. Nothing is written to
localStorage, IndexedDB, cookies or the cloud, and no network request is
made.

## Where the entry appears

`CloudApp` passes `{ kind: 'account', userId, status: 'ready' }` (App is mounted
only by `CloudGate` in its ready phase, inside the user-keyed provider).
`GuestApp` passes `{ kind: 'guest', status: 'ready' }` from the loaded,
unpaused guest session, and nothing while Home hides that session. `App`
forwards the context to `ChildPage` except while the DEV stage preview is
active. `PostcardEntry` re-checks it with E0's `assertSnapshotContextEligible`.
Ownership is never derived from names or the child ID; the studio never calls
Supabase or any repository writer.

No entry: Welcome and its samples, the growth story/tutorial, parent and
teacher views, loading, safe hold, ownership block, failed load, paused guest
session, and the developer preview.

## Card composition

| Part | Detail |
| --- | --- |
| Card | One portrait layout, 1000 × 1400 units; the composed PNG is 1000 × 1400 px with rounded (transparent) corners. |
| Photo | The E0 PNG (800 × 920, opaque) at (100, 120), unscaled and unaltered; only a clip to rounded corners and a thin frame line. |
| Scenery | Background gradient, faint snow dots, photo mat and (cabin) frame lines. The three illustrated sceneries (`postcardScenes.tsx`) add original, deterministic SVG art in the same layer, clipped to the card and drawn **under** the photo mat, so it only shows around the photo: *Christmas Glow* (strings of warm lights with glow, holly, bows, bokeh, presents in snow), *Ice Palace* (blurred aurora ribbons, icicles, crystal towers with glowing windows, ice crystals, sparkles), *Enchanted Flower Garden* (blossoming vines along the top and sides, tulips/daisies/bellflowers, grass, butterflies, fireflies). Leaves, branches, avatar and friends are never recoloured or redrawn. |
| Message | Plain SVG text nodes (React escaping; never HTML). Control and bidi-override characters become spaces; whitespace collapses. Deterministic wrapping (conservative per-glyph estimate) into at most 3 lines, font size 46 → 22, always at the 820-unit wrap width. Its centre (`messagePosition`, card units, design state only) is clamped by `messageLayout` so the estimated block (widest line × all lines) keeps a 28-unit margin to the card edge; the unmoved default is exactly the previous message-area placement. A soft outline in the treatment's colour keeps it readable over the photo or scenery. |
| Stickers | 84 units, flat colours with a white outline and soft shadow; clamped so the whole sticker stays on the card. All nine are SVG paths (no emoji or fonts). No leaf, fruit or creature shapes. Stickers are drawn above the message. |
| Editor-only marks | Selected sticker or message: a soft radial glow. Keyboard focus: a solid white-and-blue ring, shown only while the last input was the keyboard (`data-input` on the dialog). Transparent hit areas. None of these exist in the composed markup, so the preview and PNG never contain them. There is no dotted ring. |
| Footer | A small fixed "MUSIC TREE" line. No name or date is inserted. |

The editor and the composed image use the **same** `PostcardCard` SVG. For the
preview, `composePostcardPng` reads the captured PNG as a `data:` URL, renders
the card offscreen, checks that it is self-contained (the only image is that
photo; every paint reference is local) and rasterizes it once with E0's
`rasterizeWithCanvas`. No E0 file was changed.

## State lifetime and safety

- **Fixed source.** The capture happens once per opening (and once per
  deliberate Try again after a failed capture). Editing, previewing and
  retrying a preview use only that frozen capture; later practice or leaf
  changes cannot change an open card.
- **Memory only.** The design is component state inside `PostcardStudio`. No
  `localStorage`, IndexedDB, cookie, cloud call or practice payload change.
  The only way a card leaves the studio is a deliberate save as a local
  picture (above).
- **Discarded on every exit.** Close, leaving the child view, Home (the guest
  session cannot be hidden while the studio is open; once closed, a hidden
  session shows no entry), logout, account switch, guest → account, ownership
  block, cross-tab pause, guest reload and unmount all remove the studio. The
  E0 hook cancels a capture in flight; the studio aborts a composition in
  flight. A late result is never shown in a new context.
- **URLs.** The photo URL and every preview URL are revoked on replacement,
  Back to editing, failure, cancellation and unmount; composition's own
  temporary URLs are revoked when it ends.
- **Failures.** A failed capture shows an error with Try again. A failed
  preview keeps the design and offers Try again and Back to editing.
- **Accessibility.** Modal dialog with focus on its heading, Escape and Tab
  kept inside, focus returned to the entry after Close. Scenery is a radio
  group with visible names; the decoration palette is icon-only with
  localized accessible names and tooltips (52 px buttons). Stickers and the
  message on the card are focusable buttons with names such as "Star 2" and
  "Message on the card: …"; add and remove are announced politely. No action
  needs dragging. The dialog is anchored to the top so the card never moves
  under a pointer when the controls change height.

## Verification

Synthetic data only.

| File | Covers |
| --- | --- |
| `postcardDesign.test.ts` (17) | Six treatments, nine decoration kinds with the eight-item cap, unmoved message placement identical to the previous layout, message move/nudge clamping, re-clamping after longer/wrapped/CJK/emoji text, clearing and reset of the message place, decoration limit/slots/IDs, move/nudge clamping, remove, reset, message limit (code points, emoji, CJK), unsafe characters, markup kept literal, wrapping bounds for widest glyphs/CJK/emoji, determinism. |
| `composePostcard.test.tsx` (12) | Photo placed once unscaled, six distinct treatments in their own layer, the three illustrated scenes (many shapes, distinct, clipped, no image/text) and the original three without scene art, all nine stickers as SVG shapes without text/image, no editor-only or dotted marks, message drawn at its chosen place, layer order, escaped message, no names, stickers without interactive markup, self-contained markup, rejected non-PNG photos, rasterization once at 1000 × 1400, failures and cancellation without partial results, URL revocation. |
| `postcardExport.test.ts` (11, E1.2) | Neutral dated file name; File wraps the PNG bytes unchanged as `image/png`; empty/non-PNG refused; route matrix (iPhone, iPadOS desktop mode, `canShare` false/missing/throwing, Android, desktop, Mac without touch); download link URL/name, clicked once while attached, removed even when the click throws; system menu called synchronously with exactly one file; `AbortError` = cancelled; other failures rejected. |
| `PostcardStudio.test.tsx` (34) | Polish: six sceneries; nine icon-only palette buttons with names, tooltips and no visible words while essential labels stay; adding/removing the new kinds; selection glow without dotted rings and a solid keyboard ring that follows input modality; message drag (keeps grab offset), tap-to-place, arrow keys; whole message inside the card after long/CJK/German edits; clearing and Start over; preview markup and Back keep the exact scene, sticker and message positions with no editor-only marks. Earlier: entry eligibility (9 ineligible contexts), single capture and zero writes, capturing status, fixed source after a live practice change through edit/preview/retry with zero repository reads, capture failure/retry, treatments, add-to-limit, keyboard move/delete with focus, drag and tap-to-place, Remove button, message bounds and plain text, Start over confirmation, preview round trip, no save action in the editor and no share/export/album action anywhere, preview failure/retry, late composition discarded, close with/without confirmation and Escape, Tab containment, ineligible context closes and never reopens, unmount during capture/composition. E1.2: desktop download of the composed Blob (real PNG signature bytes, preview URL, no new URL, no recapture/recomposition, no writes, focus kept); double-click guard; blocked download keeps the design and retries; iPhone Save to Photos with the composed bytes, inactive buttons while open, never "saved to Photos"; cancelled and failed menu with retry; iPhone without file sharing and Android fall back to Download PNG; menu results after Back to editing, a new preview or unmount dropped; context loss while the menu is open. |
| `postcardEntry.integration.test.tsx` (11) | Real `AuthenticatedApp` chains and the real App with populated A, B, guest and legacy scopes: entry only in the child view; full studio sessions **including a Download PNG** with byte-identical scopes, practice payloads and backups, zero storage/cloud writes and no names in markup (with an idle control); DEV preview hides the entry; safe hold; logout, A → B switch, guest pause and guest → sign-in each close the studio and discard late results; E1.2: A → B switch and logout while the iPhone system menu is open deliver nothing and write nothing; Home with the studio open and after closing. |

**Real browser (PO-authorized 2026-12-04).** The harness in
`.ai/workflow/tasks/MUSIC-TREE-MT-E1-1-IMPL-001/evidence/harness/browser/`
runs the unmodified studio with the production environment in local headless
Chrome (temporary 127.0.0.1 Vite server without the project config or `.env`;
fresh throwaway profile, deleted afterwards). Results in
`evidence/browser/browser-report.json`: five synthetic cases (2-leaf start;
stage 3 with friends and a reward fruit; stage 5 exceptional with 6 friends,
reward fruits, 8 stickers and an 80-character message; stage 4 final canopy
with a CJK message; stage 2 without a message) across all three sceneries, at
1280 px and (three cases) 390 px. Every composed image was a 1000 × 1400
`image/png`; its photo window matched the captured E0 PNG exactly (mean
channel difference 0, outside sticker areas); no sentinel text; every
temporary URL revoked; no offscreen host left; no download or share element;
no console errors or warnings. Editor, preview and sheet screenshots are in
`evidence/browser/`.

**Real browser, saving (PO-authorized 2026-12-05).** The harness in
`.ai/workflow/tasks/MUSIC-TREE-MT-E1-2-IMPL-001/evidence/harness/browser/`
uses the same isolation (temporary 127.0.0.1 Vite server without project
config or `.env`, fresh throwaway headless Chrome profile, synthetic data).
Results in `evidence/browser/browser-report.json`: five cases (two desktop at
1280 px; iPhone emulation EN and DE and Android emulation at 390 px). Every
**Download PNG** went through Chrome's real download path as
`music-tree-postcard-2026-12-05.png`; each downloaded file was a 1000 × 1400
RGBA PNG **byte-identical** to the preview Blob, with no sentinel text. No new
URL was created for saving, every URL was revoked, no link or offscreen host
was left, no console errors or warnings. Emulation is desktop Chrome with a
phone user agent, platform and touch, **not a phone**; in the iPhone cases the
system menu is a recording stub, which received exactly one `image/png` file
with the preview's bytes.

**Real browser, creative editing polish (2026-12-06).** The harness in
`.ai/workflow/tasks/MUSIC-TREE-POSTCARD-POLISH-IMPL-001/evidence/harness/browser/`
uses the same isolation (temporary 127.0.0.1 Vite server without project
config or `.env`, fresh throwaway headless Chrome profile and download
folder, synthetic data) and moves the message with **real DevTools mouse,
touch and keyboard input**. Results in `evidence/browser/browser-report.json`:
six cases (Christmas Glow, Ice Palace and Flower Garden at 1280 px; Flower
Garden in Chinese with an 80-character CJK message on iPhone emulation, Ice
Palace in German and the unchanged Frosty morning on Android emulation at
390 px). Every composed image was a 1000 × 1400 PNG; mouse drag, touch drag
and touch tap landed exactly on target, keyboard moves clamped a three-line
message at the top edge, and a drag into the corner clamped inside; the card
did not move during a drag; the real rendered text box (`getBBox`) was inside
the card and narrower than the estimate in every case; no dotted mark outside
the scenery, the focus ring appeared only after keyboard input; palette
buttons 52 × 52 px with no visible words and no horizontal overflow at 390 px;
Back to editing kept every position; downloads (desktop and Android) were
byte-identical to the composed preview; every URL revoked, no console errors.
Screenshots and the composed PNGs are in `evidence/browser/`.

## Known limits

- System fonts differ by device. Wrapping is conservative, so text can wrap
  earlier than needed but stays inside the card.
- The scene description used for accessible names comes from E0 and is
  English in every locale. German and Chinese studio copy is provisional.
- The browser's own image context menu on the preview is not an app action
  and is not blocked.
- Inherited from E0: the photo is the fixed 620 px desktop composition; Safari,
  Firefox, real mobile devices and high-DPI output are unverified.
- **Not observed on a real device (E1.2):** iOS Save Image into Photos,
  Android download into the Gallery, and long-press saving. The system menu's
  entries vary by iOS version; iOS without file sharing falls back to Download
  PNG (Files app) and long-press. Whether an Android gallery shows the
  Downloads folder depends on the maker; the Files app always has it. In-app
  browsers (for example inside messaging apps) may block downloads.
- The message may be placed over the photo, the footer or scenery art, and
  stickers are drawn above it; this is the child's choice, not clipped.
  Chinese wrapping breaks between any characters, so a line can start with
  punctuation (unchanged from E1.1).
- Touch dragging was checked in desktop-Chrome emulation only, not on a real
  phone or tablet. The new German and Chinese names are provisional.
- A saved picture is outside Music Tree: it is not synchronized, not listed in
  the app and cannot be deleted by Music Tree (including on account deletion).
