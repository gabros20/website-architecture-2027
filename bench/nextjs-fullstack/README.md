# Next.js twin

The print studio of `templates/5-tanstack-start-fullstack`, built again with Next.js 16.5.3 (App Router) for a fair
comparison. Copied from the original at commit `b4fc620`. It has no explaining home page and no race: `/` leads to `/tools`.

## Run it

Use Bun 1.5.0, in this folder. Build and server both run on Bun, like the original.

    bun install
    bun run build
    bun run preview   # port 4406, an empty database in memory
    bun run types && bun run unit && bun run e2e

`start` is for production. It needs `DATABASE_URL`, `SITE_URL` and `BETTER_AUTH_SECRET`, and answers with errors that name
a missing one. For a real Postgres run `db:migrate` before each release and `db:seed` once, both with `DATABASE_URL` set. `e2e` starts the built server itself.

## The same as the original

Schema, migrations, seed, queries, checks, login settings and limits, class names, CSS and photos. Every page is made
per request. No page or data cache is switched on. Photos use a plain `<img>`, as in the original.

## What differs, and why

- **Language:** this one is only in English, with the wording of version 1.1. The original also has Hungarian under `/hu/`.
  An English visitor of the original downloads no Hungarian, so the English pages can be compared.
- **Reading:** Server Components call the database directly. `cache()` shares the session and the machine within one request.
- **Changes:** two Server Actions. They return a message instead of throwing it, because Next.js hides error texts in
  production. The answer to an action already holds the fresh page, so there is no second request.
- **Signing in and out** call the Better Auth address from the browser, as in the original, so its limit applies.
- **Database:** one pool kept on `globalThis`, because Next.js bundles pages and route handlers apart.
- **Headers:** the fixed ones are in `next.config.ts` and also reach static files. The nonce is made in `src/proxy.ts`.
- **A forged action** gets status 500 from Next.js. The original answers 403. Both refuse it.
- **Next.js defaults left on:** links in view are prefetched (the original waits for the pointer), pages are sent with gzip
  (the original sends them plain), and metadata may arrive after the first part of the page.
- **React:** the App Router runs the React that ships inside Next.js, not the 19.3.1 from `package.json`.
- **Sitemap and robots.txt** use the Next.js file format. The sitemap is not cached for an hour.
- **Error in the layout:** `global-error.tsx` replaces the whole page, so the site bar is missing there.

## Compare the two

Build both, then `bun compare.ts` (weight) or `bun compare.ts --speed` (also speed and memory, on a throwaway Postgres in
Docker). It writes `results.json`. Run the speed part on a quiet machine: it warns when the load is too high.
