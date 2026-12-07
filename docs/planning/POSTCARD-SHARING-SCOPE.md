# Postcard sharing and Music Tree signature (MT-E1.2 enhancement)

Requested and approved by the PO in the Claude chat on 2026-12-06, after the concrete proposal. Developer: Claude. Risk: **medium** (changes the exported image and how it leaves the app; no storage, account, authentication or progress change).

**Status:** accepted by the PO on 2026-12-07, who also approved publishing it. Optional independent implementation review (risk: medium): skipped. Behaviour: [Postcard Studio](../postcard-studio.md).

**Partly superseded (2026-12-07)** by the [redesign](POSTCARD-REDESIGN-SCOPE.md): one Share & Save or Download button instead of several, a centred signature, and new scenes. The wording, the hide option and the rule that only the picture is shared are unchanged.

## Decisions

- **Sharing now.** This replaces two 2026-12-05 statements in [the creative memories decisions](MT-E-PO-DECISIONS.md): "sharing is not prioritized" and offering the system menu only on iPhone/iPad. Parent-assisted sharing was already approved there.
- **The signature replaces the "MUSIC TREE" footer**, so hiding it removes all branding.
- **Placement:** the bottom-right corner; just inside the corner artwork in Christmas Glow, Ice Palace and Enchanted Flower Garden.
- **The child's work wins:** the signature disappears while the message or a sticker is on its spot. Nothing is moved or resized for it.

## Scope

- **Share Postcard** beside Download PNG wherever the browser can share this PNG file; Download PNG everywhere. Guests and accounts alike.
- The exact wording *Grown with love and music* / music.curigrove.com, with a checkbox to hide it (not stored).
- Not included: backend, cloud storage, paid services, messaging integrations, recipient details, a separate signature field, legal pages, deployment.

## Open before release

- Share from a real iPhone and a real Android phone to WhatsApp, WeChat and email.
- The unpublished draft `public/datenschutz/index.html` says there is no function for sharing data with other people. Correct it before that page is published.
