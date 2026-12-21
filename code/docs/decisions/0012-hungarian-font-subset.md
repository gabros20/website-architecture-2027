# 0012: Hungarian letters come from a 2 KB file, not Fontsource's latin-ext

**Status.** Accepted (21 December 2026).

**Context.** Fontsource splits each family into `latin` and `latin-ext`. Hungarian needs four letters outside
`latin`: ő ű Ő Ű. Every Hungarian page therefore downloaded both latin-ext files, 86 KB for Inter and 34 KB for
Fraunces, to draw those four letters. After the dogfood rebuild (0011) the Hungarian home page's simulated LCP sat
at 2.03 s against the 2.0 s gate in four runs out of five, because those 120 KB started before the hero image
painted. The English home page, which never needs latin-ext, measured 1.58 s.

**Decision.** Both families use Astro's `local` font provider with three faces each, declared in this order in
`astro.config.ts`:

1. Fontsource's latin file, imported from the package (first, because Astro measures the fallback font's
   `size-adjust` from the first face: measured from latin-ext it came out at 134% and shifted the layout);
2. Fontsource's latin-ext file, imported from the package, with its own unicode-range;
3. a file with only U+0150, U+0151, U+0170 and U+0171, cut from latin-ext by `pnpm fonts:hu`
   (`scripts/fonts-hu.ts`, fonttools), committed in `src/assets/fonts/`.

Where unicode-ranges overlap, the browser uses the face declared last, so ő and ű come from the small file and
the latin-ext file is fetched only for a letter outside Hungarian (a name in Czech, say). `pnpm fonts:check` still
proves that every Hungarian and English character is covered. The latin preload for pages whose first screen is a
hero is written in `Base.astro` from `fontData`, because local faces carry no subset name for `<Font preload>`.

**Result.** Hungarian pages fetch 2.6 KB and 3.0 KB instead of 86 KB and 34 KB. The Hungarian home page's
simulated LCP went from 2.03 s to 1.58 s (median of five), the same as the English one.

**Costs.** Two generated binaries in git (5 KB together) and a regeneration step after a Fontsource upgrade. That
step needs Python's fonttools, which nothing else in the build uses. Kerning between ő or ű and their neighbours
was already lost across Fontsource's file split and still is.

**Revisit when** a third language needs letters outside latin (add its letters to the small file, or go back to
the full subset for it), or when the Fonts API can cut subsets itself.
