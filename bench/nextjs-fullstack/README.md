# TanStack Start and Next.js, the same app

Compares `templates/5-tanstack-start-fullstack` with `templates/5-nextjs-fullstack`. Both are the same print studio with
the same database code, words, styles, photos and booking tests, each written the way its framework wants it.

Build both, then in this folder:

    bun compare.ts            # what a browser downloads
    bun compare.ts --speed    # also speed and memory, on a throwaway Postgres in Docker

It writes `results.json`, and `bun run check` in the repository compares the figures on the pages with it. Run the speed
part on a quiet machine: it warns when the load is too high.

- Every file is compressed by the script in the same way, so the settings of the servers do not matter.
- Each app runs as its template runs it on a server: TanStack Start on Bun, Next.js on Node.
- Next.js loads the pages behind visible links in advance. That is most of its extra requests.
- Measured on the English pages.
