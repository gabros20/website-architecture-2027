# Paperweight

Use the [specimen](/_specimen) in development to check both themes, narrow cards and long words.
The work and imagery are fictional studies. See [the image prompts](docs/studio-studies.md).

## Art direction

Treat the site like a printer’s proof. A cut-paper sun, an oversized name and one short studio description
sit above a full-width fold of vermilion paper. Give each project its own material and colour. Use a pair
of covers on Home, then open out the last odd cover on Work. Keep names, disciplines and years below
the pictures so the artwork stays intact. The studio photograph is monochrome to reset the eye.

[Porto Rocha](https://www.portorocha.com/) pairs a project with a short idea.
[Order](https://order.design/) makes disciplines easy to scan. [Studio Lin](https://studiolin.org/)
separates selected projects from the archive. [Studio Mut](https://www.studiomut.com/) alternates
images and short lists. Here one print fills the opening, then the pace picks up in the grid.

## Type

- Inter Variable carries the name, headings, captions and body. Tight tracking ties the name together at
  poster scale. Its size follows the available column. Preload Inter on the masthead and project openings.
- Use the softer Fraunces Variable for studio observations and pull quotes, where a change of voice matters.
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

Warm near-white paper and charcoal ink leave room for the photography. Tempo reverses the pair so its blue
posters glow. Choose `paper` or `ink` in the project metadata. Use the surface, surface-raised, text, text-muted,
border, accent, on-accent and focus roles. The brighter `--color-mark` is for the symbol, dots and decorative
arrows only. The darker red on paper and coral on ink keep accent text above 4.5:1 on both surfaces.

## Images

Use media ids, bilingual alt text and normalised focal coordinates in `content/media.json`. Covers are 3:2.
A focal point keeps that part of the photograph in view wherever a frame crops it (cards, galleries, the pinned
photograph, scene posters and their canvas), in every browser. It anchors the crop; it does not centre the frame on
the subject, so for a subject near an edge set the point at that edge. Whole percents are enough: 0.37, not 0.3712.
The hero switches from 2.4:1 to 4:5 on phones, so request a wide enough source for the portrait crop.
The first image is eager, high priority and at most 150 KiB as AVIF.

## Motion

The old sheet leaves in 320 ms. Only then do the words rise, 45 ms apart over 760 ms, followed by the
description. Leave the picture and navigation in place. Reserve one-shot reveals for headings and copy.
Let covers settle into their crop as they enter and open the studio photograph to the edges over a short
sticky passage. The hero light can be paused. Keep native scrolling. History skips entrances and reduced
motion leaves every image and text at rest. See [the motion ledger](ANIMATION.md).

## Do / don't

| Do | Don't |
| --- | --- |
| Use a role token (`--color-text-muted`) | Use a primitive (`--color-ink-500`) or a hex value |
| Let a section's container decide its layout (`container-type`) | Add viewport breakpoints to components |
| Put the poster in the HTML, enhance with the scene | Render an empty box until WebGL loads |
| Type „…” in Hungarian and “…” in English | Type `"…"` and rely on a converter |
| Keep focus rings visible (`--color-focus`) | Remove outlines |
