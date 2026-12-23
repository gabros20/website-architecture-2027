---
name: climb
description: Decide whether this project has outgrown its template and move it one stone up (or down) without a rewrite. Use when a request does not fit the current stack, such as logins on a static site, many pages in one file, or React for a single widget.
---

# Climb one stone

The templates form a ladder: `0-single-html` → `1-vite-vanilla` → `2-astro-vanilla` → `3-astro-react-islands` → `4-react-spa` → `5-tanstack-start-fullstack` or `5-nextjs-fullstack`. `template.json` says which one this project came from.

**Climb only when a named need forces it.**

| The need | Go to |
| --- | --- |
| npm packages, TypeScript, or the one file is hard to work in | 1-vite-vanilla |
| Many pages of a kind, several languages, content as files | 2-astro-vanilla |
| A few parts with complex state on a content site | 3-astro-react-islands |
| Mostly behind a login, talking to an API that exists | 4-react-spa |
| Its own accounts and data, plus public pages | 5-tanstack-start-fullstack |
| The same, and the team or the host works with Next.js | 5-nextjs-fullstack |

First say which need it is and what stays cheaper below. If a small addition covers the need, do that instead.

## How

1. Create the target beside this project: `bun run new <template> <folder>` in the template collection.
2. Carry over what every stone shares, unchanged: `DESIGN.md`, the CSS and its class names, the content data, the plain logic functions and their tests.
3. Move one page or one task at a time. Keep every public address, or add a redirect. After each move run the project's check and compare with the old one side by side.
4. Bring the browser tests over first. They describe behaviour, so they should pass on both versions.
5. Switch over: deploy the new one to a preview address, test it, point the domain at it, keep the old one running for two weeks, then remove it.

Climbing down follows the same steps. It is the right move when a project carries a server nobody needs.
