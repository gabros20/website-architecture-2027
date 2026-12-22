# One HTML file

Stone 0 of the [template collection](../../README.md). A page or small tool in a single file: open it, send it, host it anywhere, or publish it as a Claude Artifact. No build and no dependencies in the page.

```bash
bun install      # test tools only
bun run dev      # open the page, reloads on save
bun run check    # after every edit
```

**Good for** a landing page, a calculator, a report, an internal tool, an event page.
**Not for** many pages, several languages, logins or shared data. The `climb` skill says where to go next.

## What is inside

- The house design system in light and dark, inlined from `DESIGN.md` and `kit.css`.
- Four small helpers: safe templates, state that survives a reload, redraw with focus kept, a bar chart.
- A strict security policy that allows only this page's own scripts, written for Vercel, Cloudflare and Caddy.
- Browser tests that use Bun's built-in WebView, so there is no browser to download on a Mac.

To host it on your own server see [deploy/VPS.md](deploy/VPS.md).
