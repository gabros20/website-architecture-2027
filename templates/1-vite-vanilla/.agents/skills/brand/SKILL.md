---
name: brand
description: Replace the placeholder look with a real brand from Figma, a brand book, a screenshot or a short brief. Use when someone says "apply our brand", "match this Figma", "change the colours or fonts", or when a new project still uses the House style.
---

# Apply a brand

The look lives in `DESIGN.md`. Code only uses token names, so changing values there restyles everything.

1. **Collect the values.** Figma: read the file's variables and text styles through the Figma MCP. Brand book or screenshot: take the colours, type and corner shapes. Brief only: pick one accent, one display face and a reason for each.
2. **Map them to the existing names** in the front matter of `DESIGN.md`. Fill `light` and `dark`. Keep every name. If the brand needs a role that does not exist, add it to both themes and to the table in the same file.
3. **Rewrite the prose** so it describes this brand: the overview, what the accent is for, what to avoid.
4. **Fonts.** Self-host WOFF2 files, subset, at most two families. Add `@font-face` with `font-display: swap` and put the name first in `fontFamily`. Check the licence covers web use.
5. Run `bun run tokens`. It stops on contrast that is too low. Fix the value, never the check.
6. Look at the result at 360, 768 and 1280 px, in light and dark, then run `bun run check`.

Designer's sizes: `[phone, desktop]` in `steps` and `spacing` are the values at 360 and 1440 px. Put the Figma frame's numbers there.

Done when no placeholder name, colour or text is left: search the project for `House style` and for the name in its page titles (`Toolshed` and `Print studio`, or the name of the template).
