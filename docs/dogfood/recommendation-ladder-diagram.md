# The ladder diagram from the recommendation Doc

The owner's recommendation, "Website architecture for the agentic era: recommendation" (Claude Doc
`YQx9zbF7487ah1HY58oQ4h`, 17 December 2026), had one figure. The HTML export
(`docs/recommendation-by-astra.html`) lost it. Recovered on 21 December 2026 from the Doc itself, to guide the
`ladder` section (home H9) and the Ladder page.

**Caption:** "complexity ladder · five questions, six setups".

**Title inside the figure:** "The first yes picks the setup; if every answer is no, one .html file is enough".

**Layout** (SVG, 760 × 540):

- **Left column (420 wide):** five question boxes, one per row (row pitch 80, box height 56, rounded 8). They are
  joined by downward "no" arrows from each box's centre-bottom to the next.
- **Right column (248 wide):** six rung boxes, rung 5 at the top and rung 0 at the bottom.
- **Arrows:** a horizontal "yes" arrow leads from each question to the rung on the same row. The fifth question's
  "no" goes down and then right, into rung 0. The "yes" and "no" labels are small and muted.
- **Rung 2 is the only highlighted box:** a 2 px accent stroke and a 12 % accent fill, with the subtitle in
  primary ink.

| Row | Question | Yes leads to | Rung subtitle |
| --- | --- | --- | --- |
| 1 | Public pages plus a logged-in app with server-side data and changes? | Rung 5: full-stack framework | Next.js, React Router, SvelteKit |
| 2 | An app behind a login, where search engines do not matter? | Rung 4: framework app + Vite | React or Svelte single-page app |
| 3 | A few components with complex state, or real React components to show? | Rung 3: Astro with islands | React only where it is needed |
| 4 | Several languages, or many pages of the same kind (case studies, posts)? | Rung 2: vanilla + Astro (highlighted) | the Designatives website → on this site: "this site" |
| 5 | npm packages, TypeScript, heavy WebGL, or a few pages that share parts? | Rung 1: HTML + Vite | npm, TypeScript, a few pages |
| (all no) | | Rung 0: one .html file | artifacts, reports, campaigns |

**How the starter rebuilds it.** `src/components/sections/Ladder.astro` turns the figure into a working form:
radio pairs per question, `:has()` fills the rung of the first yes, and no script runs. Questions sit on the left
and the rung staircase on the right, as in the figure. The highlight that was fixed on rung 2 now follows the
reader's answers; the page copy names rung 2 as "this site".

The Doc's other content (options compared, the same page built three ways, where single files work and break,
the ladder table, common jobs, "not reasons to climb", risks) is already folded into `IA.md` and `copy-en.md`.
