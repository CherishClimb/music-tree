# MT-E1.1 Postcard Studio: technical plan

Task `MUSIC-TREE-MT-E1-1-IMPL-001` (risk: high). Product scope, exclusions and
acceptance criteria were approved by the PO on 2026-12-04 in the task
instruction; this document is Claude's technical plan inside that scope, not a
new product decision. Prerequisite MT-E0 is accepted
(`MUSIC-TREE-MT-E0-IMPL-001/report.json`, 2026-12-04T12:09:11.554Z, review 2
Accept). Status: **implemented in this task; independent WORK review and PO
acceptance pending.** Implementation details and guarantees:
[Postcard Studio](../postcard-studio.md).

## Reused, not re-planned

- E0 capture: `useTreeMemoryCapture(context)` inside the keyed
  `RepositoryProvider` returns one frozen `{ snapshot, png }`. Its eligibility
  check, provider binding and cancellation are reused unchanged.
- E0 rasterizer: `rasterizeWithCanvas` (exported by `snapshotImage.ts`) draws a
  self-contained SVG once on a canvas and rejects blank or failed draws.
- Decisions: hybrid storage stays E1.2, no guest transfer, proportionality
  (no generic editor), existing dialog pattern (`MusicTreeStory`), locale
  messages in `messages.ts`.

No E0 file changes: `SnapshotScene.tsx` and `snapshotImage.ts` need no hook,
because the E0 PNG is used as an opaque photo inside a separate card layer.

## Files and interfaces

| File | Change |
| --- | --- |
| `src/memories/postcards/postcardDesign.ts` | Card geometry, three treatments, four decoration kinds, limits, default slots, pure design reducer, message normalization and deterministic wrapping. |
| `src/memories/postcards/PostcardCard.tsx` | One SVG card component used by the editor and by composition (same markup, so editor and preview match). |
| `src/memories/postcards/composePostcard.ts` | `composePostcardPng(design, sourcePng, { signal, environment })`: embeds the E0 PNG as `data:`, renders `PostcardCard` offscreen, serializes, rasterizes once (1000 × 1400). |
| `src/memories/postcards/postcardEnvironment.ts` | React context with the production capture/composition environment; tests inject doubles. |
| `src/memories/postcards/PostcardStudio.tsx` | Entry button (`PostcardEntry`) and the modal studio: capture, edit, preview, return to editing. |
| `src/memories/postcards/postcardStudio.css` | Studio and entry styles (scoped class names; no global CSS change). |
| `src/memories/postcards/*.test.ts(x)` | Unit, component and real entry-chain tests. |
| `src/pages/ChildPage.tsx` | Optional `postcards?: { context, locale }`; renders `PostcardEntry` only when given. |
| `src/App.tsx` | Optional `postcards` prop forwarded to `ChildPage` with `developerPreview` set from the DEV preview state. |
| `src/cloud/CloudApp.tsx` | Passes `{ kind: 'account', userId, status: 'ready' }` (App is mounted only by `CloudGate` in its ready phase). |
| `src/guest/GuestApp.tsx` | Passes `{ kind: 'guest', status: 'ready' }` from the loaded, unpaused session, and nothing while hidden. |
| `src/guest/GuestEntry.tsx` | Lifetime signal only: tells `GuestApp` whether the retained session is visible. |
| `src/i18n/messages.ts` | Studio and entry copy in EN/DE/ZH. |

The Welcome samples, tutorial/growth story and every other `ChildPage` or
`MusicTree` use receive no `postcards` prop, so they never show the entry.

## Layout and composition

One portrait card, 1000 × 1400 units (PNG 1000 × 1400 px): the E0 PNG
(800 × 920, opaque, never altered) as a framed photo at (100, 120); a message
area below it; a small "Music Tree" footer. Each treatment only paints the card
around the photo (background, mat, frame line, small snow dots):

| Treatment | Card | Photo mat / frame | Text |
| --- | --- | --- | --- |
| Frosty morning (default) | pale ice-blue gradient, white snow dots | white mat, soft blue line | deep blue |
| Starry night | indigo gradient, faint snow dots | warm cream mat | cream |
| Cozy cabin | warm paper | pine-green and berry-red frame lines | dark brown |

Decorations: star, music note, double note, ribbon bow; flat "sticker" glyphs
with a white outline and soft shadow, 84 units (8.4 % of the card width), at
most **8** per card, centres clamped inside the card. New decorations go to the
first free of eight default slots on the photo corners and card margins, so
the tree and friends stay in focus. Nothing leaf- or fruit-shaped is offered.

Message: optional, at most **80** characters (code points), control and bidi
override characters removed, whitespace collapsed; rendered as SVG text nodes
(React escaping, never HTML). Wrapping is deterministic (conservative per-glyph
width estimate) in up to 3 lines, stepping the font size down (46 → 22) until
it fits, identically in the editor and the composed image.

## State lifetime

All design state is React state inside the studio; the captured source is a
frozen E0 result held in a ref-like state set once. The entry lives in
`ChildPage`, so leaving the child view, logout, account/mode switches,
ownership block, pause, guest reload and provider remounts unmount the studio;
the E0 hook cancels a capture in flight, and the studio aborts composition and
revokes every object URL on unmount, replacement, error and return to editing.
The context becoming ineligible (or the guest session being hidden) removes the
entry and the studio. Close and Start over ask for confirmation when the design
has changes. No storage, cloud, download, share or export path exists.

## Tests and evidence

Unit (design reducer, bounds, normalization, wrapping), component (card
markup per treatment, plain text, editor actions by pointer/tap/keyboard,
reset/close confirmation, preview round trip, failure/retry, URL revocation,
fixed source after live changes) and integration through the real
`AuthenticatedApp` chains with populated synthetic A/B/guest/legacy scopes
(entry presence/absence, zero writes, byte-identical scopes and backups,
cancellation on logout/switch/pause/home). Browser evidence of the real
composition path, at 390 px and 1280 px, uses synthetic data in local headless
Chrome (authorized by the PO on 2026-12-04; results in
[Postcard Studio](../postcard-studio.md#verification)).

## Risks

- System fonts differ by device; wrapping is conservative, so text may wrap
  earlier than needed but does not overflow.
- The composed image inherits E0's limits (fixed 620 px composition,
  unverified Safari/Firefox/mobile/high-DPI).
- A browser's own "save image" menu on the preview is not an app action and is
  not blocked.
