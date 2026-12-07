# Artwork for four magical scenes

`lavender.png` (Lavender Mist), `enchanted.png` (Enchanted Winter), `sunset.png`
(Pastel Sunset) and `celestial.png` (Celestial Dreams) are the individual
pictures from the PO's
[reference sheet](../../../docs/planning/inputs/postcard-redesign/magical-scenes-reference.jpg),
cut out without changes. The PO had them generated for Music Tree with ChatGPT
and approved their use and publication on 2026-12-07.

They are only about 460 x 637 px, so they are enlarged for the 1000 x 1400 card.

## Replacing one with a higher resolution

1. Put the new picture here under the same name (`.png`, `.jpg` or `.webp`) and
   remove the old file. Use the picture alone: no border, title, tree or text.
   Best is at least 1000 px wide with the same composition.
2. Run `node scripts/postcard-scenes/render.mjs <scratch-dir>`. It repaints the
   background and its thumbnail in `src/memories/postcards/scenes`; every other
   scene stays byte-identical. No app code changes.
3. Look at the card. If the new picture's snow line or open sky is elsewhere,
   adjust that scene's `horizon` and `calm` in `paint.js`.
