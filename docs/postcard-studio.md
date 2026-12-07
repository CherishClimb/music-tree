# Postcard Studio

Built on the accepted [Music Tree snapshots](tree-snapshots.md) (MT-E0).
Product decisions: [creative memories decisions](planning/MT-E-PO-DECISIONS.md).

| Step | Status |
| --- | --- |
| E1.1 studio ([plan](planning/MT-E1-1-PROPOSAL.md)) | Accepted 2026-12-05 |
| E1.2 local saving ([plan](planning/MT-E1-2-PROPOSAL.md)), [editing polish](planning/POSTCARD-POLISH-SCOPE.md), [sharing and signature](planning/POSTCARD-SHARING-SCOPE.md) | Superseded by the redesign, which the PO accepted. Their screens and sceneries are replaced by the redesign |
| **Redesign "Paper Garden"** ([approved scope](planning/POSTCARD-REDESIGN-SCOPE.md), risk: medium) | **Accepted 2026-12-07**, publication approved by the PO the same day. Optional independent review skipped |

This page describes the redesign. Earlier behaviour and evidence are in Git
history and in the task folders named in the plans.

## What the child can do

1. In the **child view** of a ready account or guest tree, press **Create a
   postcard**. The studio takes one picture of the actual tree and shows the
   whole card at once. There is no separate preview step: the live card is the
   preview.
2. Four tabs below (phones, upright tablets) or beside (wider screens) the
   card show one category at a time:

| Tab | Choices |
| --- | --- |
| **Scene** | **Natural:** Spring, Summer, Autumn, Winter (default). **Magical:** Starry night, Christmas glow, Ice palace, Flower garden, Lavender mist, Enchanted winter, Pastel sunset, Celestial dreams. Small square thumbnails; a check mark shows the chosen one |
| **Frame** | Leaves (default), Fine line, Blossoms, None |
| **Decor** | Nine small stickers, at most 8 on a card, and Remove for the selected one |
| **Text** | Optional message (80 characters) and the Music Tree signature on/off |

3. Move a sticker or the message by dragging it, by selecting it and tapping a
   spot, or with the arrow keys (Shift: larger steps). Delete/Backspace removes
   a sticker. Picking something on the card opens its tab.
4. Press the one action button: **Share & Save** or **Download PNG** (below).
5. **Start over** and **Close** (or Escape) ask first when the card has changes.

The design lives in component memory only and is discarded on close, leaving
the page, reload, logout or account switch. A saved picture belongs to the
user: Music Tree keeps no copy, does not synchronize it and cannot delete it.
An in-app album is not built ([storage plan](planning/MT-E-STORAGE-PLAN.md)).

## Share & Save, or Download

| Device | Button | What happens |
| --- | --- | --- |
| Phone or tablet whose browser can share a PNG file | **Share & Save** | The device's own menu opens with the picture: save it to Photos or share it through an app (the device decides which). |
| Computers, and phones whose browser cannot share files | **Download PNG** | The browser downloads the picture. |

- The card is composed in the background 300 ms after the last change, so the
  menu can open directly in the tap, as browsers require. Until then the button
  is inactive (`aria-disabled`).
- Exactly one file is handed over: `music-tree-postcard-YYYY-MM-DD.png`, 1000 ×
  1400. No text, link, title, recipient or name.
- A closed or dismissed menu shows nothing, because the browser does not report
  what was chosen. If the menu fails, the button becomes Download PNG.
- Notices ("Download started.", errors) are short and disappear by themselves.
- "Share together with a parent." is the button's description for assistive
  technology. It is not visible on the screen, and there is no parental check.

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

## How the card is made

| Layer | Detail |
| --- | --- |
| Background | One watercolour picture per scene (`scenes/*.webp`, 31 to 76 KB each), made by our own script (`scripts/postcard-scenes/`). No tree, character or text is in it. Christmas glow, Ice palace and Flower garden reuse the shapes of the first studio's sceneries (`art.js`), drawn softer and at the edges, with painted ground under the tree. Lavender mist, Enchanted winter, Pastel sunset and Celestial dreams are the PO's own pictures, fitted to the card: only the calm middle of the sky is shortened, so the tree stands on their snow, and the snow fades into light paper under the text. [Replacing one with a higher resolution](../scripts/postcard-scenes/artwork/README.md) means swapping one file and running the script. |
| Tree | The E0 **subject** capture: the live renderer's own tree with its leaves, flowers, fruits, child and visiting friends, on a transparent ground. Never redrawn or recoloured. See [subject capture](tree-snapshots.md#subject-capture). |
| Frame | Thin SVG lines in the scene's soft tone, optional. |
| Signature | *Grown with love and music* / music.curigrove.com, small and centred, never translated. Left out when switched off, or while the message or a sticker is on its spot. |
| Message | Plain SVG text (React escaping, never HTML), at most 3 lines, always fully inside the card. |
| Stickers | 62 units wide, SVG paths only (no emoji or fonts), always fully inside the card. |

The snowman appears in every snowy scene: all except **Spring**, **Summer**,
**Autumn** and **Flower garden**. The child character is always there.

The live card and the export use the same `PostcardCard` and the same geometry.
The export draws background, tree and the rest on a canvas one after the other,
because Safari may paint pictures nested in one SVG before they are decoded.
Selection glow, focus ring and hit areas exist only in the editor.

## Small screens

The studio is exactly as high as the visible screen (`visualViewport`), and the
card takes whatever height the controls leave. The page never scrolls. On phones
the scenes are one row to swipe sideways, Natural first; on other low screens each
collection is its own row; the chosen one is always
scrolled into view, and the card keeps its size in every tab. While the
message is being typed with an on-screen keyboard, only the card and the text
field remain, directly above the keyboard. The field uses a 16 px font so iOS
does not zoom the page.

## State lifetime and safety

- **Fixed source.** One capture per opening (and per deliberate retry). Later
  practice or leaf changes cannot change an open card.
- **Memory only.** No `localStorage`, IndexedDB, cookie, cloud call or practice
  change. A card leaves the studio only through the action button.
- **Discarded on every exit.** Closing, logout, account switch, guest sign-in,
  guest pause, ownership block and unmount remove the studio, cancel work in
  flight and ignore late results.
- **URLs.** Every temporary object URL is revoked on replacement and unmount.
- **Accessibility.** Modal dialog with focus and Tab kept inside; tabs with
  arrow keys; radio groups with visible names; stickers and message are
  focusable buttons; adding and removing are announced. No action needs
  dragging. Controls are at least 44 px.

## Verification

Synthetic data only.

| File | Covers |
| --- | --- |
| `postcardDesign.test.ts` | Scenes and collections, frames, snowman rule, stickers, message wrapping and clamping, signature placement and contrast |
| `composePostcard.test.tsx` | Layer order, undistorted tree, export identical to the live card, escaped text, self-contained markup, failures, cancellation, URL revocation |
| `postcardExport.test.ts` | File name, share/download decision per device, download link, system menu |
| `PostcardStudio.test.tsx` | Opening, tabs, both scene collections in EN/DE/ZH, keyboard layout, editing, background composition, sharing and download, signature, closing and lifetime |
| `postcardEntry.integration.test.tsx` | Real account and guest chains: zero writes, no names in the picture, logout and account switch |
| `snapshotImage.test.tsx` | The subject capture keeps the renderer's own shapes and leaves out only the setting |

**Real browser.** `.ai/previews/postcard-redesign/` (harness, `report.json`,
pictures) runs the unmodified studio in local headless Chrome: all twelve scenes
compared with the live card, six trees from two leaves to six visiting friends
(each also in seven magical scenes),
and ten screen sizes from 320 × 568 to 1280 × 720 in EN, DE and ZH. The phone
keyboard is simulated by a shorter viewport and `navigator.share` is a recorder,
so **no real phone, keyboard or share menu was used**.

## Known limits

- Not checked on a real device: Safari rendering, the iOS keyboard, saving to
  Photos, sharing to WhatsApp, WeChat or email. Apps may recompress a picture.
- The PO's four pictures are about 460 px wide and enlarged for the card, so they
  are slightly soft until higher-resolution versions replace them.
- Many in-app browsers cannot share files and may block downloads.
- System fonts differ by device, so text can wrap earlier than needed.
- The tree description in the card's accessible name is English in every
  locale (inherited from E0). German and Chinese texts are provisional.
