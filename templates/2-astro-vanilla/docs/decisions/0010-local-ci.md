# 0010: CI runs locally

**Status.** Accepted (21 December 2026).

**Decision.** There is no hosted CI (no GitHub Actions). The whole pipeline is one command, `pnpm ci:local`, and
a git `pre-push` hook runs it before any push that updates `main`. A failure refuses the push.

**Why.** The checks are deterministic and need no secrets, so a developer's machine runs them as well as a
hosted runner, without spending a CI budget or waiting in a queue. The host deploys from `main`, so guarding
`main` guards production.

**What runs** (`scripts/ci.ts`, stops at the first failure):

1. `pnpm verify`: `check --release` → one build → `test:site` on that build (HTML validation, output scan,
   budgets, fonts, Playwright, screenshots) → the fixture suite.
2. The same build in Firefox and WebKit (`test:engines` projects).
3. Lighthouse CI on that build (`lighthouserc.json`, median of five simulated-mobile runs), served by
   `scripts/serve.ts` with the hosting policy's compression and headers.
4. A SHA-256 manifest of the tested `dist/` in `.astro/dist-manifest.txt`.

**Setup.** `pnpm install` runs `prepare`, which sets `core.hooksPath` to `templates/2-astro-vanilla/.githooks` (or `.githooks` once
`templates/2-astro-vanilla/` is its own repository). `pre-commit` runs the fast checks; `pre-push` runs the pipeline for `main` only,
and only when the working tree is exactly the commit being pushed. Playwright browsers:
`pnpm exec playwright install chromium firefox webkit`. Lighthouse uses `CHROME_PATH`, an installed Chrome or
Playwright's Chromium.

**Screenshots.** Baselines are committed for one platform, the machine that runs the gate (`*-darwin.png`
today). A second platform adds its own baselines on its first run, reviewed like any other diff.

**Trade-offs.** `git push --no-verify` skips the gate. That is a deliberate act, and the person doing it owns
it. A team that needs enforcement it cannot skip adds branch protection with a hosted runner. That runner
executes the same `pnpm ci:local`, so this record is then superseded, not rewritten.
