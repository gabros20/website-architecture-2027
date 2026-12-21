# Paperweight

Use the [specimen](/_specimen) in development to check both themes, narrow cards and long words.
The site is the starter's own demo, code and test (decision 0011). Every number it prints comes from
`content/shared/facts.json` or from the reader's browser. The photographs are fictional studies kept from the first
version; see [the image prompts](docs/studio-studies.md).

## Art direction

Treat the site like a printer's proof that also carries its own bill. The name, set at poster scale, sits above a
full-width fold of vermilion paper seen through reeded glass. Below it the pages read as a specification: ruled
ledgers, tiles of figures, bars with their table, six drawn rungs and six stones. Numbers are set large in Fraunces
with their unit small beside them, and every figure names its source. The ladder index draws its rungs instead of
photographing them, so no image claims more than the page measured. One idea per section, then a figure that
proves it.

## Type

- Inter Variable carries the name, headings, captions and body. Tight tracking ties the name together at
  poster scale. Its size follows the available column. Preload Inter's latin file on pages whose first screen is a hero (decision 0012 explains how).
- Use the softer Fraunces Variable for figures, pull quotes and the statement, where a change of voice matters.
- Hungarian letters outside latin (ő ű Ő Ű) come from a 2 KB file per family; any other latin-ext letter
  loads Fontsource's full latin-ext file. Run `pnpm fonts:hu` after a Fontsource upgrade.
- Use fluid steps from `--step--1` for small labels to `--step-3` for titles. Body text stays within 58ch.
- Hungarian headings use automatic hyphenation. Split words keep their line breaks in every motion state
  and can wrap internally in emergencies. Check Megszentségteleníthetetlenségeskedéseitekért at 320 px.

## Copy lengths

| Element | Hungarian | English |
| --- | --- | --- |
| Case-study title | ≤ 70 characters | ≤ 60 |
| Card summary | 20–220 characters, one or two sentences | same |
| SEO description | 50–170 characters | same |
| Button label | ≤ 3 words | ≤ 3 words |
| Hero heading | ≤ 8 words | ≤ 8 words |

## Colour and themes

Warm near-white paper and charcoal ink leave room for the figures and photographs. The `ink` theme reverses the
pair for a section or a rung that needs it. Choose `paper` or `ink` in the rung metadata. Use the surface, surface-raised, text, text-muted,
border, accent, on-accent and focus roles. The brighter `--color-mark` is for the symbol, dots and decorative
arrows only. The darker red on paper and coral on ink keep accent text above 4.5:1 on both surfaces.

## Images

Use media ids, bilingual alt text and normalised focal coordinates in `content/media.json`. Covers are 3:2.
A focal point keeps that part of the photograph in view wherever a frame crops it (cards, galleries, pinned
photographs, scene posters and their canvas), in every browser. It anchors the crop; it does not centre the frame on
the subject, so for a subject near an edge set the point at that edge. Whole percents are enough: 0.37, not 0.3712.
The hero switches from 2.4:1 to 4:5 on phones, so request a wide enough source for the portrait crop.
The first image is eager, high priority and at most 150 KiB as AVIF.

## Motion

The old sheet leaves in 320 ms. Only then do the words rise, 45 ms apart over 760 ms, followed by the
description. Leave the picture and navigation in place. Reserve one-shot reveals for headings and copy.
Let covers settle into their crop as they enter. The stones and the chair are pinned scenes: scrolling walks
and turns them, and they draw only when the scroll position changes. The hero light can be paused. Keep native scrolling. History skips entrances and reduced
motion leaves every image and text at rest. See [the motion ledger](ANIMATION.md).

## Do / don't

| Do | Don't |
| --- | --- |
| Use a role token (`--color-text-muted`) | Use a primitive (`--color-ink-500`) or a hex value |
| Let a section's container decide its layout (`container-type`) | Add viewport breakpoints to components |
| Put the poster in the HTML, enhance with the scene | Render an empty box until WebGL loads |
| Type „…” in Hungarian and “…” in English | Type `"…"` and rely on a converter |
| Keep focus rings visible (`--color-focus`) | Remove outlines |
