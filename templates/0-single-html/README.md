# One HTML file

Stone 0 of the [template collection](../../README.md). A page or small tool in a single file: open it, send it, host it anywhere, or publish it as a Claude Artifact. No build and no dependencies in the page.

```bash
bun install      # test tools only
bun run dev      # open the page, reloads on save
bun run check    # after every edit
```

**Good for** a landing page, a calculator, a report, an internal tool, an event page.
**Not for** many pages, languages that search engines must find, logins or shared data. The `climb` skill says where to go next.

## What is inside

- The house design system in light and dark, inlined from `DESIGN.md` and `kit.css`.
- A page that explains the template and shows it at work: in English and Hungarian, an invitation editor that prints, travels in a link and saves itself as a file. 16 KB compressed. The same page with React weighs 68 KB ([how we measured](https://github.com/gabros20/website-architecture-2027/tree/main/bench/single-html)).
- Small helpers: safe templates, state that survives a reload, redraw with focus kept, state inside a link.
- A strict security policy that allows only this page's own scripts, written for Vercel, Cloudflare and Caddy.
- Browser tests that use Bun's built-in WebView, so there is no browser to download on a Mac.

## Where it stops

- It is one page at one address, and search engines see only its English text.
- What a visitor types stays in their browser, or in the link that they pass on. Nobody else sees it.
- It can't send a form anywhere.
- The page has no npm packages and no TypeScript.
- **Take another one when** a second page needs the same header, or you want a package from npm: `1-vite-vanilla`.

## Build on it

- **Another text or number** is in `Data` and `Words`, in every language.
- **Another button** is a function in `actions`. Whatever comes from a link or from storage goes through `clean()`.
- **Keep:** everything stays in the one file, and `html` prints every value. Write the behaviour into `tests/page.test.ts` first.

## Put it online

To host it on your own server see [deploy/VPS.md](deploy/VPS.md).
