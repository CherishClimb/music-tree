# Postcard Studio redesign "Paper Garden"

Requested by the PO in the Claude chat and approved there on 2026-12-07, after the concrete proposal. Developer: Claude. Risk: **medium** (changes the exported image and the editor; no storage, account, authentication or progress change).

**Status:** accepted by the PO on 2026-12-07, who also approved publishing it. Optional independent implementation review (risk: medium): skipped. Behaviour: [Postcard Studio](../postcard-studio.md).

## Decisions

- **Look:** warm ivory paper, muted sage, quiet typography. The tree is the main subject. Reference: [four seasons mockup](inputs/postcard-redesign/four-seasons-mockup.png), used for style only, never as a background (it contains trees; the four later pictures do not).
- **Scenes:** two collections, approved by the PO on 2026-12-07 as an extension of the first decision (five scenes replacing the six earlier sceneries).
  - **Natural:** Spring, Summer, Autumn, Winter (default).
  - **Magical:** Starry Night, Christmas Glow, Ice Palace and Flower Garden (earlier "Enchanted Flower Garden", shortened to fit under its thumbnail). Their earlier artwork is reused, quieter behind the tree and still clearly magical at the edges, with ground under the tree.
  - **Also Magical,** approved by the PO on 2026-12-07: Lavender Mist, Enchanted Winter, Pastel Sunset and Celestial Dreams. They use the pictures of the [reference sheet](inputs/postcard-redesign/magical-scenes-reference.jpg) themselves, generated for Music Tree with ChatGPT; the PO approved their use and publication. The small versions are used for now and [can be replaced](../../scripts/postcard-scenes/artwork/README.md).
  - Frosty Morning and Cozy Cabin stay out.
- **Tabs:** Scene, Frame, Decor, Text. The PO removed the proposed Spirits tab; visiting friends appear as they are in the child's tree.
- **Snowman:** in every snowy scene, so not in Spring, Summer, Autumn and Flower Garden. Confirmed by the PO on 2026-12-07 ("keep the snowman wherever fit").
- **One action:** Share & Save on phones that support it, Download PNG otherwise.
- **No separate preview step:** the live card is the preview.

## Follows from the mockup or the approved scope

- The round avatar badge and the tree's own winter sky, glow and flat ground shadow are not on the card.
- On cards, a friend that would stand in front of the child by default stands beside the child instead. Friends the child has placed stay where they are.
- On phones, friends in the picture no longer bunch at one height.

## Not included

Accounts, storage, tree growth, the normal child view, legal pages, new services, deployment.

## Open before release

- Higher-resolution versions of the four pictures, when available (not blocking).
- Check on a real iPhone: typing with the keyboard open, saving to Photos, sharing to the family's apps.
- The unpublished draft `public/datenschutz/index.html` says there is no function for sharing data with other people. Correct it before that page is published.
