<!-- fluid-design 3.1.1 · GENERATED from fluid.config.json (range mode, frame 1440×900, phone 360) — do not edit. Run `fluid generate`. -->

# fluid-design output

Mode **range**: every size runs linearly from its phone value at 360px to its desktop value at 1440px, clamped at both ends.

## Use it

1. Import `fluid.css` once, globally:

```
---
import '../styles/fluid/fluid.css'   // in the layout every page uses (adjust the path)
---
```

2. Read the tokens in any stylesheet: `font-size: var(--space-section);`. Band media queries: `@media (min-width: 1024px)`.
3. A section that must stay one screen (a hero, a pinned scene's stage): `data-fluid-fit` on it, `min-height: var(--fluid-screen)`.

## Tokens

| Token | Role | Desktop | Phone |
|---|---|---|---|
| `--space-section` | space | 128 | 48 |
| `--space-gutter` | space | 40 | 18 |
| `--step-0` | copy | 18 | 16 |
| `--step-1` | copy | 26 | 20 |
| `--step-2` | display | 68 | 34 |
| `--step-3` | display | 132 | 52 |
| `--fluid-gutter` | space | 80 | 20 |

Also: `--fluid-k` (one drawn px), `--fluid-screen` (the frame's height at the current scale; one
screen inside `[data-fluid-fit]`), `--fluid-page-max`, and `.fluid-page`.

Every file here is generated: change `fluid.config.json` and run `fluid generate`.
