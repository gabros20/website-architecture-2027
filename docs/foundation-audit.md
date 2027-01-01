# Foundation audit for Web Templates

**Agent checklist · 240 checks · 10 templates and every block**  
Reviewed 31 December 2026 against [gabros20/website-architecture-2027 at f07de93](https://github.com/gabros20/website-architecture-2027/commit/f07de93da923ce5bcb54f4b2aed7d0c6a25365a2). Results stand in [the report](audits/foundation.md), what is done about them on [the board](tasks.md).

Use this to decide whether a template can be copied safely, whether a feature works in a particular copy, and whether that product can launch. Give each decision separately. A static site can pass without an account system. A paid agent service needs evidence for money, authority and recovery together.

**Review boundary.** I checked the manifest, guides, repository wiki, design docs, block references and selected implementation and verification files. I did not run the template suites, install blocks or verify live environments. The descriptions of current behavior below are tied to the linked revision. The checkboxes describe what an auditor should verify. All start open.

[Start the audit](#start-the-audit) · [Pick a template](#pick-a-template) · [Check coverage](#check-coverage) · [Report results](#report-results)

[Architecture and copies](#architecture-and-copies) · [UI](#browser-and-layout) · [APIs](#api-and-business-logic) · [Data](#data-and-recovery) · [Identity](#identity-and-ownership) · [Security](#security-and-privacy) · [Blocks](#block-contracts) · [Commerce](#commerce) · [AI](#models-and-chat) · [Agents](#agents-and-services) · [Release](#release-and-operations) · [Sources](#sources)

## In this repository

This list is the standard, the report has the results, and the board has the work. `bun run audit` shows how far it is and what is open and dangerous.

**With every task,** and not as a round of its own:

1. Find the checks that the change touches: `bun run audit 1.9` for a card, `bun run audit AUTH` for an area.
2. Look first whether an atom does it already: `bun run add` lists them, [blocks.md](blocks.md) says how they fit.
3. Ask what the change does to its neighbours. Most faults we found were between two blocks that each worked alone.
4. Write the test that fails, then mend.
5. Write the result into the report: what was run, what came out, what is left. A new gap gets a card.

**Where a pattern belongs.** Take the first that is true: a product needs it and nobody else does, so it stays there. Two templates need it, so it goes into `shared/`. Several blocks need it, so it is an atom. Some products need it, so it is a block. Every product needs it on its first day, so it is in the template. Nobody needs it yet, so it is a sentence that says where it would go.

**Our own limits stand above this list:** no tests on GitHub, heavy runs one after another and never beside each other, no real mail, purchase or deployment without a yes, and everything that a run downloaded or built is deleted afterwards. The push gate already runs in a clean copy of the commit, so its result counts as evidence with that commit and date.

## Start the audit

> Read the applicable `AGENTS.md` files. Identify the revision, supported use cases, generated variant, blocks and target. Follow the relevant checks in this document. Start with the failures that could leak data, spend money, duplicate an action or prevent recovery. Use disposable copies and synthetic data. Report what you verified, the evidence you still need, and the smallest change that would resolve each blocker. Leave the source and shared environments unchanged during review.

**Suggested first pass for this collection.** Generate a clean copy, install one block by itself and rehearse recovery from a partial install (GEN-02 through GEN-09 and BLK-02 through BLK-04). Then follow the highest-impact boundary each template exposes. Start with verified email (AUTH-02), owner isolation (DATA-04), fulfillment (PAY-06), approvals (TOOL-03) and delegated identity (SVC-02) where applicable.

Choose the question first.

1. **Can we distribute the collection?** Check ARCH, GEN, BLK, SEC and REL across the advertised inventory. Test each template’s own capabilities in generated projects. Include blocks offered to consumers even if the demos omit them.
2. **Can we use this copy?** Identify the source from `template.json` when present. Review local changes, dependencies and the enabled features. Skip collection-only tooling unless the copy depends on it. A product does not inherit a passing result from its source template.
3. **Can we launch on this host?** Add the real deployment configuration, provider contracts, data recovery, access controls, alerts and cutoff procedures. Name the exact environment and the remaining uncertainties.
4. **Did this change break anything?** Follow the changed contract to its consumers and their tests. Record exclusions. A focused review only answers the question for that change.

Read the [root guide](../AGENTS.md), the selected project’s guide, relevant [decisions](../wiki/decisions.md) and block limits. Where the project has `project-context`, load the relevant scope with `ctx context --scope <scope>` or `ctx context --path <path>`. Use the actual checkout for the audit. If it differs from this snapshot, refresh the inventory and report drift.

Run checks in a disposable checkout. Keep test output, generated copies, dependency installs and disposable databases outside the original working tree. Review scripts before running them. Use approved test environments, local stand-ins and dummy credentials. Keep live mail, purchases, deployments, remote writes and real user records out of the audit. If a necessary environment is unavailable, state what remains unverified.

## Pick a template

Start with the smallest one that owns the required behavior. Every profile includes its applicable architecture, security and release checks. Follow external dependencies to the service that enforces the rule, or record the boundary as unverified.

- [`0-single-html`](../templates/0-single-html/AGENTS.md) — single-file delivery. Check the actual HTML, embedded assets and hosting policy.
- [`1-vite-vanilla`](../templates/1-vite-vanilla/AGENTS.md) — vanilla site. Check its build, interactions and page assets.
- [`2-astro-vanilla`](../templates/2-astro-vanilla/AGENTS.md) — content and languages. Check generated routes, scenes, budgets and the separate Node/pnpm toolchain.
- [`3-astro-react-islands`](../templates/3-astro-react-islands/AGENTS.md) — static pages with interactive islands. Verify what hydrates and what stays usable before hydration.
- [`4-react-spa`](../templates/4-react-spa/AGENTS.md) — client for an existing API. Check UI, session transitions and API assumptions. Its permissive mock cannot establish backend authorization.
- [`5-tanstack-start-fullstack`](../templates/5-tanstack-start-fullstack/AGENTS.md) and [`5-nextjs-fullstack`](../templates/5-nextjs-fullstack/AGENTS.md) — owned accounts, server and data. Check each framework’s actual routing, server boundary and installed blocks separately.
- [`6-ai-chat`](../templates/6-ai-chat/AGENTS.md) — add saved conversations, model usage and enabled lookup tools. Ordinary background jobs and chat lookups do not establish durable, approved actions.
- [`7-ai-agents`](../templates/7-ai-agents/AGENTS.md) — account-backed agents. Add run recovery, tool policy, approvals and any enabled agent teams or workflows.
- [`8-agent-service`](../templates/8-agent-service/AGENTS.md) — headless service with caller keys and delegated identity. Include API, data, AI, run, tool and SVC checks. Add UI checks for the optional widget or an actual client. It has its own extensions.

**Block scope.** Both 5s, 6 and 7 support the full-stack installer. The `ai` block adds a bounded model call. The `agents` block connects a front end to 8. Audit both sides when a site uses an external service. Use TEN for people and their organizations, TEAM for cooperating agents.

**Choosing between 6 and 7.** The [README](../README.md) and [selection skill](../skills/web-templates/SKILL.md) give them a different order (card 1.59). For saved chat with durable actions use 7, or 8 when the caller needs a separate service. Keep ordinary lookup-only chat on 6.

## Check coverage

These are the limits of the scripts at the linked revision. Separate their results from the additional tests the checklist asks for.

### Collection commands

In a clean disposable checkout, follow the current guide for prerequisites, including template dependencies and browsers. The pinned root toolchain at this revision uses Bun 1.5.0. Use a fresh temporary directory for the run because the gate replaces its previous failure output. Run commands individually, stop on a dirty checkout or failed step, and capture each exit status.

```sh
audit_tmp="$(mktemp -d)"
export TMPDIR="$audit_tmp"
npx bun@1.5.0 install
export PATH="$PWD/node_modules/.bin:$PATH"
git rev-parse HEAD
git status --short
bun run check
bun test scripts
bun run gate --all --commit="$(git rev-parse HEAD)"
```

- **Root check.** [The checker](../scripts/check.ts) checks sync and generated block documentation, plus selected document links. Verify links in this file separately. [The block generator](../scripts/blocks.ts) writes changed output. With `--check` it only compares.
- **Selection.** [The affected template calculation](../scripts/lib.ts) covers template paths and certain blank overlays. Confirm that shared edits reached their copies. Use the full gate for changes affecting many templates, tooling, manifest or release scope. A [local pre-push hook](../.githooks/pre-push) has a narrower scope than remote enforcement. `bun run push` actually pushes.
- **Isolation.** [The gate](../scripts/gate.ts) can reuse installed dependencies and invokes helper code from the checkout. Use the same clean revision throughout. If a generated-copy check stops because the host lacks `cp -cR` or a runtime, report that environment limitation and the unverified cases. Also install from scratch outside the collection.
- **Variants.** [Blank and English checks](../scripts/gate.ts) depend on demo metadata. The blank project for 2 gets a check and build. The English pass for 1, 3, 4, both 5s, 6 and 7 uses check, build, budget and desktop browser tests. Consult the [job selection](../scripts/gate.ts) before claiming other coverage.
- **Blocks.** The gate runs the [combined installation](../scripts/all-blocks.ts) on blank copies whose shared list includes `fullstack`. At this revision that selects the two 5s. It cannot establish independent installation of each block or cover installation on 6 and 7. Start with BLK-02 and BLK-12.
- **Containers.** Follow the root guide for `bun run images` on releases and relevant deployment, Dockerfile or lockfile changes. Use a trusted isolated Docker host. [The image tests](../scripts/images.ts) select race tests in the tested trees. Confirm installed block tests separately. The [runner test](../scripts/images.ts) with Docker access and `runc` cannot establish production sandbox isolation.

### Copied project commands

Use each manifest entry’s `setup`, `check` and `ci` from the copy. For 2 use Node 24 and pnpm 10.32.1 with `pnpm install --frozen-lockfile`, `pnpm -s check` and `pnpm -s ci:local`. The others specify `bun install`, `bun run check` and `bun run ci`. Inspect the stages. A quick check may be only the first stage. Single HTML has no separate build requirement.

For example, from a clean collection root with the documented tooling installed, use a fresh destination outside the checkout. Run this in a disposable shell, stopping on failure.

```sh
set -eu
dest="$(mktemp -d)/shop"
bun run new 5-tanstack-start-fullstack "$dest" --blank
cd "$dest"
bun install
bun run check
bun run add selling --dry-run
```

Compare files before and after the preview. Then test the actual install, generated changes, migration and project checks in that disposable copy. Repeat with a fresh destination for each independent case. A successful preview alone covers only the preview.

## Report results

**B** is required within its section’s scope. **C** is required when the capability is advertised, configured, reachable or needed for the decision. **D** records an optional design choice. If its trigger exists, evaluate the resulting requirement as conditional. Do not implement every option to fill a checklist.

Record one result for each check ID, template, variant, block set and environment under review. Split materially different outcomes. Group omissions by ID range with reasons. Leave this master checklist unchecked. Use separate dated reports for results.

- **PASS** — the exact claim has sufficient current evidence.
- **FAIL** — observed behavior violates the requirement. A failed assertion takes precedence over passing subcases.
- **PARTIAL** — only part of the promised behavior was verified. Name the gap.
- **UNVERIFIED** — evidence is missing, stale or blocked. Include the missing prerequisite.
- **N/A** — the feature or boundary is outside this scope. Explain why.
- **DEFERRED** — an optional decision has no current trigger. Record when to revisit it. An unmet active requirement stays open.

Evidence should match the question. Use **E0** for a claim or historical report, **E1** for direct inspection of a path and symbol, **E2** for a reproducible current test, **E3** for a relevant negative, race, interruption or recovery test with a checked outcome, and **E4** for a dated observation on the named target or provider. E1 can settle an inventory question. Runtime behavior needs execution. E4 in a provider sandbox covers only that mode. Keep separate evidence for failure handling and the actual deployment.

**Proposed release rule.** Call a copy ready when its advertised core behavior, clean install, applicable baseline and critical failure cases are verified. Launch requires additional evidence for the product, configured host, services and recovery. Assign severity to gaps and state the consequence. P0 includes unauthorized access, leaked secrets, corruption, duplicate financial effects, unsafe execution or failure of a core promise. A failed, partial or unverified P0 blocks the affected claim. Require E3 for critical behavior and E4 when a provider or host is essential. P1 covers material gaps requiring a fix or explicit exception with owner, mitigation and expiry. P2 covers improvements with tolerable residual risk. Record risk separately from whether a defect was observed. Never average blockers into a score.

**Report format**

- Date, revision and local changes, decision, profiles, blocks, data store, provider mode and host.
- For each result, record ID, scope, status, severity if open, evidence level, path or test, command, expected and actual outcome, remaining action and owner. Redact secrets and personal data.
- Give separate verdicts for the copy, installed capability and launch. List blockers first, then exceptions, omissions and the smallest regression tests and fixes in dependency order. Reuse shared evidence with explicit scope.
- For example, if the only evidence is a combined install on 5, report **BLK-02 · 6-ai-chat · blank · selling · UNVERIFIED**. The missing evidence is an independent install with only its declared dependencies, a passing project check and a working purchase flow on 6.

## Architecture and copies

### Choosing the foundation

- [ ] **ARCH-01 B** — State each template’s user, job, supported environments, exclusions and one example that requires the next level of capability.
- [ ] **ARCH-02 B** — Trace each framework, database, queue, model and account dependency to a current requirement. Show how a simpler project can omit it.
- [ ] **ARCH-03 B** — Locate the editable source for content, design tokens, translated words and transactional records. Regeneration must preserve edits in those sources.
- [ ] **ARCH-04 B** — Keep framework adapters small. Verify that element markup, style hooks and scene lifecycles survive a page change or component replacement.
- [ ] **ARCH-05 B** — Trace a feature from its public entry point to its implementation. Check import cycles, hidden startup work and accidental server code in browser bundles.
- [ ] **ARCH-06 B** — Match runtime and package manager versions to project metadata. Install from the lockfile in a clean environment and explain any drift.
- [ ] **ARCH-07 B** — Record why each new dependency or build step earns its size, license obligations, update burden and execution privileges. Check advisories separately from release delays.
- [ ] **ARCH-08 B** — Trace tokens, classes, components, atoms, blocks, templates and services where used. State each atom’s promise in one sentence and check that it imports no consumer.
- [ ] **ARCH-09 D** — Introduce a new stack, CMS, runtime abstraction, event bus or service when a concrete requirement and comparison justify the maintenance cost.
- [ ] **ARCH-10 B** — Compare changed commands and architectural claims with the manifest, guides and wiki. Record new decisions separately from measured release outcomes.

### Generation and independence

The [generator](../scripts/new.ts) can include non-ignored untracked files and preserve symlinks. Start clean. Compare the actual file set with what the user should receive.

- [ ] **GEN-01 B** — Reconcile template directories, IDs, versions, status, commands and shared mappings against `templates.json`. Check chooser examples and overlapping selection rules.
- [ ] **GEN-02 B** — Copy a plain template outside the repo. Install and run without root dependencies, workspace aliases, siblings, history or links into the source.
- [ ] **GEN-03 B** — Repeat through `bun run new`. Follow only the generated guide through setup, checks, applicable build, launch and one essential user journey.
- [ ] **GEN-04 B** — Exercise default, `--blank` and `--english` where supported. Verify removed demos, routes, imports, words and retained account flows. Template 2 keeps both languages with a blank start. Template 8 has no demo list.
- [ ] **GEN-05 B** — Test bad IDs, non-empty destinations, interrupted copies and setup failure in scratch space. Preserve unrelated files, detect incomplete output and give a safe retry path.
- [ ] **GEN-06 B** — In a disposable checkout, run `bun run sync` twice. The second run should produce no further changes. Compare affected copies and detect unsynced edits.
- [ ] **GEN-07 B** — Use known-bad fixtures for a manifest mismatch, shared-file drift and a missing required file. Check for the expected failure message and exit code.
- [ ] **GEN-08 B** — Verify [generated provenance](../scripts/new.ts) against template ID, version and short source commit. Check Git initialization separately. An initial commit is not guaranteed. Block entries record the source template version when files are added.
- [ ] **GEN-09 B** — Inspect copied files and resolved symlinks. Exclude secrets, private logs, personal data, build caches, machine settings, upstream Git metadata and links outside the project.
- [ ] **GEN-10 B** — Record tested OS, architecture, tool versions and host. Separate generator portability from the runtime portability of an already generated project.
- [ ] **GEN-11 B** — Follow the copy’s README, agent instructions, applicable design guide and skills offline. Flag broken relative paths and missing instructions for essential changes.
- [ ] **GEN-12 C** — Match distributed artifacts to tested revisions. Show how a consumer finds a security fix, compares versions and applies it without replacing project edits.
- [ ] **GEN-13 B** — Run every example that a guide tells people to copy, or mark it as a sketch. Send it twice where a visitor could.

### Installing blocks

Use the [composition rules](blocks.md) and [installer](../shared/fullstack/scripts/add.ts). Keep a before-and-after file list. A block’s own feature files, merged registrations and generated artifacts are separate parts of the result.

- [ ] **BLK-01 B** — Reconcile block files with generated inventory, dependencies, tables, settings, pages, jobs, tests, limits and extension rules. Regenerate only in scratch space.
- [ ] **BLK-02 B** — Install each supported block into its own fresh blank copy with only declared prerequisites. For the full collection, start with every block across four installers. Document any exclusions and verify the resulting route or operation.
- [ ] **BLK-03 B** — Confirm `--dry-run` leaves the tree unchanged and identifies direct edits and manual steps. Separately compare metadata, formatting, lockfile, generated SQL, routes and build output.
- [ ] **BLK-04 B** — Verify [hard conflicts and missing files](../shared/fullstack/scripts/add.ts) stop before writes. A [missing insertion point](../shared/fullstack/scripts/add.ts) can produce `By hand` and exit 1 after edits. Test recovery, repeated installs, order changes, unknown names and invalid dependencies without losing local edits.
- [ ] **BLK-05 B** — Review block sources like code. Use disposable fixtures to verify that paths and links keep all file operations inside the intended project.
- [ ] **BLK-06 B** — Inspect generated and custom SQL. Apply in order to empty and populated databases. Repeat an install and confirm prior rows and migration history remain intact.
- [ ] **BLK-07 B** — Verify merged settings, examples, environment validation, package metadata, translations, route imports and registries. A required missing setting must lead to clear, safe behavior.
- [ ] **BLK-08 B** — Check feature ownership, server-only files, database handle passing, provider boundaries and import direction. Reuse an existing transaction where the use case requires atomicity.
- [ ] **BLK-09 B** — Trace each owner string to a verified caller, membership or valid code. A correctly formatted owner ID alone grants no rights.
- [ ] **BLK-10 B** — Race two requests on real Postgres for the last unit. Assert one success and the final balance. Force a later operation to fail and check rollback across atoms.
- [ ] **BLK-11 B** — Inspect explicit schema, jobs, keep, rounds, watches and repairs lists where applicable. Registrations should appear exactly once and resolve after customization.
- [ ] **BLK-12 B** — Exercise the combinations below in relevant framework and AI variants. Change install order and test one shared failure per combination.
- [ ] **BLK-13 B** — Compare stand-ins to documented provider behavior for duplicate events, partial responses, errors and retries. Record separately which real integrations were exercised.
- [ ] **BLK-14 B** — Follow the copied block’s `Where it stops`, `Build on it` and `Keep` sections. A new developer should be able to extend it without the collection.
- [ ] **BLK-15 D** — Extract another service, adapter or plugin layer only when a consumer, repeated behavior or a safety requirement justifies it.
- [ ] **BLK-16 B** — Find the answers of an atom that a caller can overlook, such as `false` for a repeated ID. Overlooking one must fail a check, or do no harm.

**Suggested combination tests**

- `forms + staff + jobs + limits` — mail fails after storage. Staff can still find the submission and a retry routes it to the correct site.
- `selling + access + jobs + limits + watch + webhooks` — delayed events and retries converge on one grant. Compare local state with the provider separately.
- `booking + holds + jobs + limits + staff` — two people choose one slot. Only the winner receives confirmation.
- `teams + lists + public-api` — switching teams leaves no rows or counts from the previous team. Check each exposed machine operation.
- `ops + faults + watch` — a repeated incident stays visible, redacted and repairable by the intended role.
- `access + jobs + history` — a rolled-back grant leaves no pending delivery or misleading success record.
- `staff + public-api + teams` — a suspended person's key stops, and works again after they are restored. The only owner can't delete the account while others are in the team.
- `selling + access`, a year later — credits of each month arrive without a gap, and a seat from last year can be given back.

## Browser and layout

Apply to each shipped UI, including embedded clients. Match states to the interaction. A single static document needs no application router, theme selector or skeleton screen.

- [ ] **UI-01 B** — Trace raw values through semantic CSS variables to components. Change a brand token and verify text, focus, borders and interaction states update together.
- [ ] **UI-02 B** — Test supported themes, contrast, long translations, touch targets, text enlargement and narrow reflow. Check that sticky bars, safe areas and the software keyboard leave actions reachable.
- [ ] **UI-03 B** — Check labels, names, landmarks, heading order, visible focus, Tab order, dismissal and focus return. Use automated checks plus keyboard and screen-reader journeys against applicable WCAG 2.2 AA criteria.
- [ ] **UI-04 B** — Check loading, empty, missing, disabled, failed, retry and success states where relevant. Errors survive a disappearing toast and remain understandable without color.
- [ ] **UI-05 B** — With scripts slow or unavailable, public HTML retains essential content and links. Script-dependent experiences give useful feedback when initialization fails.
- [ ] **UI-06 B** — Open deep links directly. Verify navigation, back and forward, redirects, focus, scroll position and missing routes on the deployed routing model.
- [ ] **UI-07 C** — Exercise validation, autofill, keyboard submission, repeated taps, unsaved edits and interrupted requests. Preserve safe fields, explain errors and confirm or allow undo for consequential actions.
- [ ] **UI-08 C** — Test long rows, stable sorting, filtering, empty pages and selection across pages. A bulk action must disclose its scope and any partial failure.
- [ ] **UI-09 C** — Identify ownership of URL, form, UI and server state. Switch users or teams while a request is pending. Late results and optimistic rollback must respect the new context.
- [ ] **UI-10 C** — If offline writes exist, test queued operations, retries, conflicts and logout cleanup. Static asset caching alone establishes only offline asset access.
- [ ] **UI-11 C** — Check language routes, document language, shared facts, missing keys, plurals, date and currency formats, localized errors and long text in every advertised locale.
- [ ] **UI-12 C** — Inspect built metadata, canonical links, alternate languages, sitemap, previews, robots rules and 404s. Protect private pages and content independently of crawler instructions.
- [ ] **UI-13 C** — Check responsive images, dimensions, loading priority, meaningful alternatives, captions and cache policy. Missing scripts and assets must return appropriate errors without cached fallback HTML.
- [ ] **UI-14 C** — Mount, navigate away and return. Check scene disposal, listeners, timers, animation frames, GPU resources, resize, reduced motion and a usable fallback without WebGL.
- [ ] **UI-15 B** — Exercise the built UI in representative browsers. Include Safari on iPhone when supported. Label simulated viewports and desktop WebKit separately from real-device results.
- [ ] **UI-16 B** — Record page-specific transfer, JavaScript and rendering budgets. Compare repeated lab runs under matching conditions. Report field LCP, INP and CLS separately when measured. Lab blocking time alone cannot establish INP.
- [ ] **UI-17 D** — Show every state of a shared page without an account or a database, from the same components that ship. Add complex grids, offline synchronization or an interactive island when a demonstrated interaction or maintenance need warrants it.

## API and business logic

- [ ] **API-01 B** — Identify the public, signed-in, staff, machine, worker and model entry points in scope. Name the trusted authority for each decision, including externally owned APIs.
- [ ] **API-02 C** — Validate method, content type, size, parameters, request fields and bounds before expensive processing. Verify malformed input leaves stored state unchanged.
- [ ] **API-03 C** — Derive the actor from verified context. Authorize the requested action, resource and fields on the server. Compare allowed and denied fixtures through the real handler.
- [ ] **API-04 C** — Keep request, success and error contracts stable. Translate user-correctable errors and withhold internal stacks, provider details and sensitive identifiers.
- [ ] **API-05 C** — Define business transitions in the owning feature. Recompute authoritative prices, quantities, ownership and roles. Reject an invalid transition with no side effect.
- [ ] **API-06 C** — Make local changes atomic. Persist intended remote work durably where needed. Check transaction boundaries and explain any remote call made while holding locks.
- [ ] **API-07 C** — Repeat a request after a timeout and concurrently. The same intent produces one effect. Reusing an operation key for a different intent cannot silently change the original.
- [ ] **API-08 C** — Check HTTP status, pagination bounds, stable ordering, version compatibility and handling of unknown fields or states. Verify supported older clients still work.
- [ ] **API-09 C** — Set deadlines, response limits, cancellation and bounded backoff. Distinguish safe transient retries from permanent errors and actions with an unknown outcome.
- [ ] **API-10 C** — Correlate requests, actors and jobs using safe identifiers. Inspect logs for unnecessary personal data, credentials, raw payloads and private error details.
- [ ] **API-11 C** — Separate machine and browser credentials. Check revocation, per-caller quotas, exposed operations, object access and returned fields against the API contract.
- [ ] **API-12 C** — Check counts, exports, search, filters and batch operations against owner scope and resource limits. An empty filter must preserve the authorization constraint.
- [ ] **API-13 D** — Add an API gateway, GraphQL, CQRS or another abstraction when consumer requirements or measured complexity justify it.
- [ ] **API-14 C** — Act from a page that is older than the data: the slot was moved, the right was taken, somebody else decided. The action refuses with a sentence, and never applies to something the person hasn't seen.

## Data and recovery

- [ ] **DATA-01 C** — Map each entity’s owner, lifecycle, relationships, nullable fields, uniqueness, allowed states and deletion behavior. Verify the constraints relied upon by application code.
- [ ] **DATA-02 C** — Check effective runtime role and network exposure on the selected database. Verify non-superuser operation and review any privileges shared with migrations.
- [ ] **DATA-03 C** — Use the same transaction across dependent writes. Race concurrent updates and verify persisted outcomes for overlaps, duplicate grants, lost updates and negative balances.
- [ ] **DATA-04 C** — Use two people and two teams with similar data. Confirm joins, search, exports, counts, object paths and caches never return another owner’s records.
- [ ] **DATA-05 C** — Define ID stability, timestamp precision, interval boundaries and monetary units. Test daylight-saving changes, rounding, currencies with different minor units and exact totals.
- [ ] **DATA-06 C** — Page through identical timestamps and concurrent inserts or deletions. Check the unique tie-breaker, preserved database precision and documented consistency guarantees.
- [ ] **DATA-07 C** — Inspect representative query plans, indexes, query count, batch size and connection pool saturation. Measure the slow path before choosing an optimization.
- [ ] **DATA-08 C** — Test migrations from both empty and populated prior releases. Bound locks, resume interrupted backfills and verify old and new processes can coexist during rolling changes.
- [ ] **DATA-09 C** — Trace deletion across shared records, active jobs, files, indexes, integrations, logs and retained business records. Check that retries and restores respect deletion policy.
- [ ] **DATA-10 C** — Restore a protected backup into isolation. Verify application invariants and sample workflows. Record actual data loss window and recovery time against the agreed objectives.
- [ ] **DATA-11 C** — Name the database and version used in each test. Recheck material locks, races, types and precision on real Postgres when development uses PGlite or another stand-in.
- [ ] **DATA-12 C** — Check private cache and search keys, expiry, rebuilds and invalidation. Revoked access must stay revoked during lag, retries and concurrent refreshes.
- [ ] **DATA-13 D** — Add Redis, search infrastructure, another database, event sourcing or a distributed queue when an observed workload or lifecycle requirement warrants it.
- [ ] **DATA-14 C** — Compare each clearing-up period with the longest time in which its row is still needed: to repeat, give back, reconcile or prove something.

## Identity and ownership

### Authentication and account recovery

Both 5s, 6 and 7 use Better Auth. Check the actual copy. In the [TanStack configuration](../templates/5-tanstack-start-fullstack/src/server/auth-options.server.ts), the mail sender controls verification and reset behavior. Password reset is configured to revoke sessions. Test both configured and unconfigured profiles before relying on verified addresses.

- [ ] **AUTH-01 C** — Follow signup, sign-in, verification, recovery, password change, sign-out and deletion where offered. Record exactly when an account becomes usable and what it can access.
- [ ] **AUTH-02 C** — Trace `mailWorks` and sender configuration. A product relying on verified email must withhold dependent rights until verification works. Confirm the trusted site URL and actual delivery in an approved test mailbox.
- [ ] **AUTH-03 C** — Check duplicate signup, unknown addresses, invalid credentials, expired links and throttling. Limit account disclosure and prevent one visitor from easily locking out another.
- [ ] **AUTH-04 C** — Inspect the library’s active session settings. Verify secure cookie handling, expiry, rotation, sign-out, origin checks and protection against cross-site changes in the deployed browser flow.
- [ ] **AUTH-05 C** — Inspect reset, confirmation and invitation links for scope, expiry and safe redirects. Verify single-use links reject replay and concurrent reuse. Keep tokens out of logs and referrers.
- [ ] **AUTH-06 C** — Test an old session after password reset, address change, suspension and sign-out. Document which sessions should survive. Preserve a safe recovery path when unlinking the last credential.
- [ ] **AUTH-07 C** — For OAuth or OIDC, check registered redirects, authorization code flow with PKCE where applicable, request binding, issuer, audience, nonce and account linking. Unexpected callbacks must leave identity unchanged.
- [ ] **AUTH-08 C** — Decide which privileges require stronger authentication or a fresh confirmation. Test enrollment, lost-device recovery, fallback and privilege changes with the actual configuration.
- [ ] **AUTH-09 C** — Exercise deletion with sole team ownership, active billing and pending runs. Check access revocation, retried cleanup, unresolved obligations and retained records.
- [ ] **AUTH-10 D** — Add enterprise SSO, SCIM, passkey-only onboarding or complex identity linking when customer policy or assessed risk requires it.
- [ ] **AUTH-11 C** — List everything that acts in a person's name without their login: keys, connected apps, schedules, jobs, tasks elsewhere. Suspend and delete the person, and verify each of them stops.

### People, organizations and projects

For a shared product, draw the actual path from organization to team, project and resource. Name the membership that grants access at each level. Include personal ownership, staff, guests and machines where applicable. A flat team model needs no invented organization layer.

- [ ] **TEN-01 C** — Assign each durable object a clear owner. Explain what happens to it when its creator leaves, the parent moves, or the organization closes.
- [ ] **TEN-02 C** — Open two teams in separate tabs. Bind each request to its intended team and recheck membership for that team. Switching tabs must preserve scope.
- [ ] **TEN-03 C** — Write a small role-by-action matrix for read, edit, share, export, delete and administration. Check inherited grants, explicit exceptions and a denied case for each sensitive action.
- [ ] **TEN-04 C** — Invite a verified address. Check the wrong account, expiry, duplicate membership, concurrent acceptance and revocation where offered. Only the intended current identity can join.
- [ ] **TEN-05 C** — Before supporting membership changes, test leave, removal, transfer, last-owner protection, project archive and retained access. The [teams block](../shared/fullstack/blocks/teams/README.md) covers the deleting of an account. Leaving, removal and transfer are left to the product (card 4.2).
- [ ] **TEN-06 C** — For paid seats, check simultaneous acceptance at capacity, downgrade below occupancy, removal and ownership change. Require both membership and the relevant entitlement.
- [ ] **TEN-07 C** — Check staff-only actions, sensitive support visibility, reasons and audit history. Define where cross-customer access is intentional and prevent ordinary members from inheriting it.
- [ ] **TEN-08 C** — Check key generation, one-time display, protected storage, rotation and revocation. Assess full-person authority and indefinite lifetime before exposing a machine API to customers.
- [ ] **TEN-09 C** — Trace ownership into jobs, events, files, threads, caches and notifications. When permissions can change, recheck authority before delivering the result or committing an effect.
- [ ] **TEN-10 D** — Add nested organizations, advanced role policies, cross-company sharing or custom permissions only when actual relationships and an enforceable permission matrix demand them.

## Security and privacy

- [ ] **SEC-01 B** — For each profile identify actors, sensitive assets, entry points, trust boundaries, a plausible failure and who can stop or recover the affected operation.
- [ ] **SEC-02 B** — Match validation and output encoding to the destination. Check rendered text, rich content, SQL parameters, links and file paths with safe fixtures. Keep untrusted data separate from executable instructions.
- [ ] **SEC-03 B** — Compare the intended content security policy, framing, MIME, referrer and transport rules with actual responses. Include redirects, error pages, embedded clients and changed inline scripts.
- [ ] **SEC-04 C** — For browser writes, verify protections against cross-site requests, including cookie and origin behavior. Restrict credentialed CORS to intended callers. Enforce authorization independently.
- [ ] **SEC-05 C** — For URL readers, validate allowed protocols and destinations through resolution and redirects. Enforce outbound network policy, request deadlines and size limits at the actual fetch boundary.
- [ ] **SEC-06 B** — Inspect the public build, source maps, logs, examples, generated copies and error paths for private configuration. Missing required secrets must never select a permissive production fallback.
- [ ] **SEC-07 B** — Check lockfile integrity, dependency provenance, lifecycle scripts, licenses, update policy and relevant advisories. Include copied blocks, skills, build tools and container base images.
- [ ] **SEC-08 C** — Scope database, storage, mail, payment, model, Git and tool credentials to their environments and operations. Verify revocation and replacement without displaying credential values.
- [ ] **SEC-09 C** — For each sensitive field record purpose, access, transmission, storage protection, external processors, retention and deletion. Check exported records, backups and logs against that policy.
- [ ] **SEC-10 C** — Put bounded limits before costly or repeatable work. Check shared IPs, trusted proxy configuration, invitations, public forms, account recovery, model calls and expensive batches.
- [ ] **SEC-11 C** — Check owner-controlled upload and download paths, expiry, verified size and content, isolation of untrusted files and cleanup. Treat client MIME and filename as claims.
- [ ] **SEC-12 C** — Verify the original webhook body with the provider’s supported verifier. Check endpoint, environment, event class, freshness where supported, duplicate delivery and durable acceptance.
- [ ] **SEC-13 B** — Keep regression tests for important denial and recovery cases. Assert final state, side effects and absence of sensitive output, including in test reports.
- [ ] **SEC-14 C** — Identify affected template and block revisions when a fix ships. Document the contact, mitigation, compatible patch, consumer notification path and retest for older copies.
- [ ] **SEC-15 D** — Assess specialized controls, certification programs and additional security infrastructure against risk, hosting model and required obligations. Record triggers and compensating controls.

## Block contracts

The block names below link to their implementation references. Review the dependency chain and the code that calls each block. Treat each extension as a separate product decision.

### Jobs, webhooks and messages

- [ ] **JOB-01 C** — [`jobs`](../shared/fullstack/blocks/jobs/README.md) — commit queued work with its business change and wake the worker after commit. A rolled-back write must leave no deliverable job.
- [ ] **JOB-02 C** — Race two workers, then stop one after claiming work. Verify recovery, bounded retries, timeouts, final failure visibility and a controlled way to retry.
- [ ] **JOB-03 C** — Stop a handler after a provider accepts work and before the result is stored. Use a stable operation ID or reconcile the outcome before repeating the action.
- [ ] **JOB-04 C** — Demonstrate clock and worker progress without incoming user traffic. Check deployment time limits, credentials, concurrency and delayed schedules on each claimed host.
- [ ] **JOB-05 C** — [`webhooks`](../shared/fullstack/blocks/webhooks/README.md) — verify Standard Webhooks at intake. Record the event ID and work in one transaction. Rollback must allow redelivery. Stripe uses its own verifier and can reuse `once`.
- [ ] **JOB-06 C** — [`smtp`](../shared/fullstack/blocks/smtp/README.md) — check sender, recipient, reply address, rendering and delivery errors in a mail sink. Distinguish provider acceptance from inbox delivery. Bounce handling needs a separate integration.
- [ ] **JOB-07 C** — [`notices`](../shared/fullstack/blocks/notices/README.md) — verify recipient scope, localized rendering, read state, polling and refresh after reconnect. Record list limits and cleanup. Background push delivery is a separate capability.
- [ ] **JOB-08 C** — Inspect scheduled cleanup. Keep active work and required receipts through their retry windows. Test a missed schedule, resumed cleanup and bounded deletion.
- [ ] **JOB-09 C** — Let the system rest. Count requests, queries and provider calls of an hour without work. Nothing may call itself again without something to do.

### Reusable building blocks

- [ ] **ATOM-01 C** — [`limits`](../shared/fullstack/blocks/limits/README.md) — verify concurrent counts within one fixed window. Measure the possible burst across a boundary and check shared-address and proxy assumptions.
- [ ] **ATOM-02 C** — [`access`](../shared/fullstack/blocks/access/README.md) — grant, replace and revoke by source. Overlapping rights from a different purchase or trial must survive. Check the exact expiry boundary.
- [ ] **ATOM-03 C** — Race two spends for the last credit. Verify the remaining balance and source. If a calling operation can retry, prove where duplicate spending is prevented.
- [ ] **ATOM-04 C** — [`holds`](../shared/fullstack/blocks/holds/README.md) — verify the `one_at_a_time` exclusion in Postgres. Test adjacent slots and concurrent reservations. A failed move must preserve the original reservation.
- [ ] **ATOM-05 C** — [`history`](../shared/fullstack/blocks/history/README.md) — check trusted actor, action, owner, timestamps, redaction and visibility. This mutable support history cannot establish tamper-resistant evidence by itself.
- [ ] **ATOM-06 C** — [`agreed`](../shared/fullstack/blocks/agreed/README.md) — verify the receipt identifies who accepted which words and when. Check withdrawal, display, retention and legal review separately when required.
- [ ] **ATOM-07 C** — [`staff`](../shared/fullstack/blocks/staff/README.md) — the block has one staff privilege tier. Check controlled assignment, suspension, reactivation and the handling of previously active sessions.
- [ ] **ATOM-08 C** — [`profile`](../shared/fullstack/blocks/profile/README.md) — validate name changes. For an address change confirm old-address approval, new-address proof and duplicate handling. Check dependent billing and mailing records separately.
- [ ] **ATOM-09 C** — [`lists`](../shared/fullstack/blocks/lists/README.md) — verify forward cursor order, ties and filtering. It knows no owner, so check that every list built on it asks for one. Check export escaping and spreadsheet safety. Page counts and reverse navigation require separate work.
- [ ] **ATOM-10 C** — [`uploads`](../shared/fullstack/blocks/uploads/README.md) — the block signs URLs. Verify storage enforcement of type and size separately. Test ownership, private retrieval, content validation, abandoned objects, replacement and deletion in the consumer.
- [ ] **ATOM-11 C** — [`public-api`](../shared/fullstack/blocks/public-api/README.md) — the example has one route. Verify that the address answers in a new project, and check current membership and limits.
- [ ] **ATOM-12 C** — [`teams`](../shared/fullstack/blocks/teams/README.md) — verify owner and member operations through the server functions. Check consumers against TEN. Pages, member removal and transfer need separate product coverage.
- [ ] **ATOM-14 C** — [`keys`](../shared/fullstack/blocks/keys/README.md) — a key acts as its person and has no built-in expiry. Verify revocation and suspension. Record whether narrower grants are required.

### Forms and booking

- [ ] **FORMS-01 C** — [`forms`](../shared/fullstack/blocks/forms/README.md) — submit with and without JavaScript. Check validation, persistence and queued mail together. Suspected spam remains recoverable. Visitor-controlled text must never be echoed to an arbitrary address.
- [ ] **FORMS-02 C** — The operator’s staff inbox spans all sites. Verify site-specific recipients, allowed return locations and limits. Site owners receive mail. If customers need their own inbox, require separate authorization and data isolation.
- [ ] **BOOK-01 C** — [`booking`](../shared/fullstack/blocks/booking/README.md) — race two offers sharing a person or room. Verify all required resources, buffers, closures, adjacent slots and daylight-saving transitions using the venue’s time zone.
- [ ] **BOOK-02 C** — Treat the emailed link as authority over one booking. Opening it must leave the booking unchanged. Test move, cancellation, stale links, repeated actions and the effects of rotating the signing secret.
- [ ] **BOOK-03 C** — Test `asks: true` with the two-day hold, reminder, decision and expiry. Check calendar updates and cancellation. Calendar attachment delivery is one-way. Inbound calendar blocking, deposits and overnight stays require added design.

### Operations and model integrations

- [ ] **OP-01 C** — [`faults`](../shared/fullstack/blocks/faults/README.md) — repeat one eligible server error and introduce a distinct one. Check grouping, counts, redaction and notifications. Record which browser and server errors are outside coverage.
- [ ] **OP-02 C** — [`watch`](../shared/fullstack/blocks/watch/README.md) — seed a broken local invariant. Check detection, repeated alerts and recovery. A local database check cannot establish agreement with a remote provider.
- [ ] **OP-03 C** — [`ops`](../shared/fullstack/blocks/ops/README.md) — verify restricted incident data and named repairs, including retrying jobs. Check authorization, repeat safety and audit history. Keep server, code and configuration changes outside this interface.
- [ ] **OP-04 C** — [`agents`](../shared/fullstack/blocks/agents/README.md) — verify the service bridge against SVC. For [`ai`](../shared/fullstack/blocks/ai/README.md), verify one bounded answer against AI-04. Neither block alone supplies a durable run engine.
- [ ] **ATOM-13 D** — Add media processing, inbound calendar synchronization, additional delivery channels or physical logistics only when a consumer needs them and owns the resulting failure modes.

## Commerce

The [selling block](../shared/fullstack/blocks/selling/README.md) covers **one item per purchase and one seller**, using Stripe Checkout and local rights in `access`. See the [product design](selling.md). Audit the actual product, payment methods, refund rules and integrations enabled for the launch.

Follow one purchase from offer to order, provider state, job, grant and use. Then follow the reversal. At each step record the purchase ID, provider reference, expected local state and effective rights. Verify final balances and access even when the buyer never returns to the site.

### Checkout and fulfillment

- [ ] **PAY-01 C** — Check the server’s product and price lookup against the intended provider account and mode. Verify eligible discounts, invalid codes, tax settings, currency conversion if enabled, and a legitimate zero total.
- [ ] **PAY-02 C** — Identify a purchase before a remote request. Exercise two tabs, retry after timeout, changed promotion and an existing plan. Verify the number of open sessions, orders and charges.
- [ ] **PAY-03 C** — Check the hosted Checkout destination, return paths and customer portal ownership. Keep raw card data, secret keys, private purchase links and full provider responses out of the application’s logs.
- [ ] **PAY-04 C** — Verify Stripe events with the Stripe verifier. Correlate provider state with buyer, product, amount, discounts and currency. A return URL or completed browser redirect alone must never grant rights.
- [ ] **PAY-05 C** — Map provider outcomes to local `open`, `left`, `waiting`, `paid`, `late` and `over`. Test abandoned checkout, pending debit, later success, failure and expiry. A pending payment cannot unlock paid content.
- [ ] **PAY-06 C** — Deliver duplicate and out-of-order notifications. Verify jobs read current provider state, stale responses cannot overwrite newer ones, and one purchase yields one intended grant. Mail goes out at least once: with the key of the provider twice only after its window, so its words must be true both times.
- [ ] **PAY-07 C** — Verify guest delivery, gift transfer and code redemption. Test simultaneous claims, re-opening, wrong recipient assumptions and link disclosure. The block excludes gifted plans. Treat possession of a claim link as sensitive.
- [ ] **PAY-08 C** — Test a full refund through the app and partial refund at Stripe. The block keeps access for a partial refund. Check one-time dispute suspension and reinstatement after a win. Subscription disputes follow separate cancellation policy.
- [ ] **PAY-09 C** — Check pages, APIs and downloads at the next authorization decision after expiry or revocation. Measure how long a previously signed URL remains usable. Decide whether that interval fits the product.
- [ ] **PAY-10 C** — Reconcile provider payments, refunds and disputes with orders and grants by source ID. Simulate a missed event and clock catch-up. Flag paid-but-unfulfilled orders and verify a repeat-safe repair.

### Renewals, cancellations and customer support

- [ ] **BILL-01 C** — Verify renewal, failed collection, late recovery and cancellation at period end. The block gives three days beyond the last paid period after renewal failure. Check monthly credit delivery on annual plans where offered.
- [ ] **BILL-02 C** — For enabled plan changes, compare price, proration, effective date and rights. Test an old subscription after a price change, a switch with a pending invoice and concurrent portal changes.
- [ ] **BILL-03 C** — Name the seller and owners of tax, invoice, receipt, refund and recordkeeping decisions. Confirm the selected market and product rules with the responsible specialist. Check actual customer documents.
- [ ] **BILL-04 C** — Follow renewal disclosures, cancellation and `/withdraw` as an account holder and eligible guest. Check unused credits versus manual review, failed refund communication and clock-driven subscription cleanup after account deletion.
- [ ] **BILL-05 C** — Run approved provider test-mode purchase, fulfillment, refund and reconciliation flows for each enabled method. The [block’s recorded limits](../shared/fullstack/blocks/selling/README.md) include bank debit and restricted-key testing. Seek newer evidence before relying on either.
- [ ] **BILL-06 D** — Add carts, variants, stock, shipping, partial fulfillment, returns, marketplace payouts or metered billing only on demand. For physical commerce, include stock races, reservation expiry, split shipments and partial return totals.

## Models and chat

Apply only to model-backed functions. Check server enforcement independently of the model’s output. Use the actual provider configuration and distinguish chat history, model usage accounting and customer credits.

- [ ] **AI-01 C** — Verify server ownership of allowed providers, models, endpoints, price data and credentials. A client can choose only enabled options within its authorization and budget.
- [ ] **AI-02 C** — Check thread, message, file, document and stream ownership on create, list, resume, share and delete. Verify two users cannot receive each other’s partial output.
- [ ] **AI-03 C** — Preserve message order, roles, IDs and tool-result relationships. Exercise duplicate sends, concurrent tabs and interruption between storing a user message and receiving an answer.
- [ ] **AI-04 C** — For `ai`, check limits before spending one answer credit, credit return on early failure and the documented loss after a midstream server stop. For 6–8, trace usage reservation and settlement through `holdFor` and `bill` where present. Check concurrent calls and missing usage.
- [ ] **AI-05 C** — Set and enforce relevant input, output, request, time, cost and concurrency limits. Race the last available allowance across requests. Verify rejected calls do no billable work.
- [ ] **AI-06 C** — Test early provider failure, partial output, disconnect and cancellation. The UI distinguishes incomplete and complete answers. Render untrusted Markdown safely and restrict remote resources.
- [ ] **AI-07 C** — For retrieval, check ingestion limits, provenance, permission filters, citations and deletion. Revoke a document while a conversation is active and verify future retrieval respects the change.
- [ ] **AI-08 C** — Treat user text, model output, documents and tool results as untrusted. Verify content cannot change server policy, expose secrets or authorize a tool. Keep private data out of unnecessary prompts.
- [ ] **AI-09 C** — Distinguish an unavailable provider from a partially consumed, potentially billable response. Bound retries, deadlines and fallback spend. Avoid duplicating the reply or any tool effects.
- [ ] **AI-10 C** — Identify provider data sharing, storage, trace redaction, retention and deletion. Check exported transcripts, uploaded files, model logs and cached results against the stated policy.
- [ ] **AI-11 C** — Maintain representative cases for answer quality, languages, unsupported questions, sensitive content, tool choice and cost. Record model and configuration when comparing regressions.
- [ ] **AI-12 C** — Verify the exact enabled model, streaming protocol, structured output, tool support and modalities in an approved provider environment. Record any simulated paths separately.
- [ ] **AI-13 D** — Introduce a vector service, fine-tuning, another model gateway, persistent memory or new modalities only after demonstrating a need, evaluation criteria and acceptable cost.

## Agents and services

Use RUN and TOOL for the durable engine in 7 and 8. Also apply relevant TOOL checks to lookups elsewhere. The model proposes work. The server owns permission, budget, state transitions and execution.

### Durable execution

- [ ] **RUN-01 C** — Draw the allowed task, run, step, approval and terminal transitions. Check invalid transitions, repeated input and late provider responses against persisted state.
- [ ] **RUN-02 C** — Determine which instructions, tools, versions, prices and limits are captured for a run. Verify a deployment cannot silently expand a pending task’s authority.
- [ ] **RUN-03 C** — Record intent and operation ID before an external effect. Interrupt before dispatch, after dispatch and before persisting the result. Inspect the recovery decision at each point.
- [ ] **RUN-04 C** — Race workers on the same step. Expire one lease and let another worker proceed. Verify stale writes are rejected and account separately for already dispatched external effects.
- [ ] **RUN-05 C** — Check retry limits, backoff, permanent errors and ambiguous outcomes. A nonrepeatable operation with unknown outcome pauses for reconciliation before another attempt.
- [ ] **RUN-06 C** — Exercise stop, pause for human input, queued follow-ups, disconnect and resume. Confirm no new work starts after cancellation and explain any effect already in flight.
- [ ] **RUN-07 C** — Bound steps, elapsed time, cost, context, retry count, child count, depth and concurrency where relevant. Check loop termination and accounting when a child fails.
- [ ] **RUN-08 C** — Handle invalid tool arguments, missing tools, repeated provider IDs, unsupported content, refusal and truncated streams. Preserve an understandable terminal or recoverable state.
- [ ] **RUN-09 C** — Restart real workers against persistent Postgres after interruption. Check task progress, durable events, final usage, pending approvals and user-visible output for omissions or duplicates.
- [ ] **RUN-10 C** — Resume a prior-version task after a schema or engine upgrade. Revalidate changed permissions. Invalidate obsolete approvals and preserve the history needed for recovery.

### Tool policy and approval

The [policy in 7](../templates/7-ai-agents/src/features/runs/policy.ts) and [policy in 8](../templates/8-agent-service/src/features/runs/policy.ts) distinguish refusal, confirmation and execution. Missing risk defaults to `confirm`. An `always` rule can satisfy ordinary confirmation. An explicit `deny` wins. A tool marked `sends` must ask when both `strangers` and `private` have been seen, even with that standing rule. Check that the metadata accurately describes each tool.

- [ ] **TOOL-01 C** — Compare actual tool behavior with declared inputs, output, scope, risk, data sources, outward effects, repeatability, time and cost. Check that unknown tools cannot execute.
- [ ] **TOOL-02 C** — Authorize each invocation outside the model using current caller, resource, role and policy. Test allowed, denied and revoked access through the executor.
- [ ] **TOOL-03 C** — For actions requiring fresh approval, bind the decision to actor, tool, destination, amount or content, resource, run and validity window. Confirm that standing rules cannot override this product requirement.
- [ ] **TOOL-04 C** — Test refusal, expiry, a different approver, changed arguments, concurrent answers and repeated approval delivery. One approval can authorize only the intended action within its permitted lifetime.
- [ ] **TOOL-05 C** — Check policy with public input alone, private content alone and both together before a send. Repeat with a standing allowance. Verify untrusted content never changes permissions.
- [ ] **TOOL-06 C** — Verify filesystem, process, network, credential, time and resource limits for untrusted tasks. Distinguish the privileged runner from each sandbox. Keep host control sockets and unrelated workspaces outside the sandbox.
- [ ] **TOOL-07 C** — Treat generated HTML, artifacts and previews as untrusted. Verify isolated rendering, access control, content type, download handling, expiration and safe behavior in the parent application.
- [ ] **TOOL-08 C** — Check MCP servers, skills and tool schemas against reviewed origins and versions. Reassess changed capabilities before enabling them with credentials or persistent access.
- [ ] **TOOL-09 C** — Trace proposed, authorized, executed, refused and ambiguous actions to actor, operation ID and sanitized outcome. Verify support can reconcile an effect without raw private payloads.
- [ ] **TOOL-10 C** — Exercise the actual selected runner, sandbox runtime, browser isolation and external tool contracts in a controlled environment. Record exactly what the stand-in and deployment each covered.

### Memory, agent teams and software delivery

- [ ] **TEAM-01 C** — Verify memory ownership, source, review, correction, retention and deletion. Check retrieval after account changes. Remembered content cannot confer authority.
- [ ] **TEAM-02 C** — Keep learned skills and policy changes reviewable and versioned. Verify a suggestion cannot silently become an executable instruction or acquire a new privilege.
- [ ] **TEAM-03 C** — Trace parent and child grants, tools, ownership and budgets. Check that concurrent children cannot collectively spend beyond the parent’s limit or widen its scope.
- [ ] **TEAM-04 C** — Test duplicate task claims, dependency cycles, a failed child and excessive fan-out. Check cancellation propagation, bounded retries and completion criteria.
- [ ] **TEAM-05 C** — Check deterministic flow replay. Put time, randomness, provider calls and effects in durable steps. Replaying a flow must preserve the intended sequence and completed effects.
- [ ] **TEAM-06 C** — For code-writing agents, isolate directories, branches, credentials and execution. Check unrelated projects remain inaccessible and generated changes stay within the intended scope.
- [ ] **TEAM-07 C** — Verify publication relies on independent tests and the configured review and merge policy. A model’s own review alone cannot authorize release.
- [ ] **TEAM-08 C** — Limit automated repair to named actions. Require observable outcomes, rollback or recovery, independent evaluation and escalation when a repair fails or changes the wrong thing.
- [ ] **TEAM-09 D** — Adopt more orchestration infrastructure or autonomous deployment only when a measured need, bounded authority and demonstrated recovery justify the additional risk.

### Headless service and callers

Use the [HTTP handler](../templates/8-agent-service/src/app.ts), [caller lookup](../templates/8-agent-service/src/features/callers/store.server.ts), [browser adapter](../templates/8-agent-service/src/front.ts) and [service guide](../templates/8-agent-service/AGENTS.md). A bearer key authenticates a caller. The `For` header is a delegation made by a trusted caller. It provides no independent proof of the end user.

- [ ] **SVC-01 C** — Map each exposed route to required caller rights and task ownership. Check access with two callers and ensure agent keys cannot grant themselves approval through the `answer` right.
- [ ] **SVC-02 C** — Verify only a caller with `for` can delegate. Check the `caller/person` namespace with identical person IDs under two callers. Trace how the front end establishes the person.
- [ ] **SVC-03 C** — For task creation, the browser supplies `id` and `text`. The adapter sets caller key, identity, agent and budget. Verify answers are off by default and public visitors can use only public read tools.
- [ ] **SVC-04 C** — Test task creation, status, event resume, follow-up, approval and stop as supported. Verify reconnect, duplicate IDs, expired access and compatibility across actual clients.
- [ ] **SVC-05 C** — For each channel, verify provider identity, permitted sender and conversation, duplicate delivery and reply routing. Voice can request work. Require the separate on-screen approval action for sensitive effects.
- [ ] **SVC-06 C** — Bound request and attachment size, remote reads, stream duration, concurrent work and outbound traffic. Verify fair service when one caller consumes its allowance.
- [ ] **SVC-07 C** — Prove work progresses without traffic using the selected daemon or worker. Scheduled task creation in 8 requires an external client such as cron. Check duplicate scheduling, missed runs and restart.
- [ ] **SVC-08 C** — Measure simultaneous tasks, open streams, database connections, queue delay and child fan-out in a controlled target-like environment. Record saturation behavior and recovery.
- [ ] **SVC-09 C** — Compare current evidence with [documented service limits](../templates/8-agent-service/README.md). List actual providers, channels, sandbox runtimes, browser, voice and factory paths verified, with dates and remaining gaps.
- [ ] **SVC-10 C** — Give two callers different purposes. Verify a key starts only the agents and reaches only the outside systems that are meant for it, also through helpers.

## Release and operations

- [ ] **REL-01 B** — Record the exact commands and stages for quick checks, template CI, the collection gate and slower release exercises. Save each outcome and the selected templates.
- [ ] **REL-02 B** — Match the tested revision and artifact to the intended release. Compare affected-template selection with the real dependency graph. Run full coverage for global changes.
- [ ] **REL-03 B** — Inspect the active hook and remote merge, push and deployment settings. Revisit decision D6 when contributors or automatic releases change. Record unobservable settings as unverified.
- [ ] **REL-04 B** — Inspect actual test stages before claiming coverage. Check types, format, lint, build, browser and artifacts where promised. A deliberately broken local fixture should fail for the intended reason.
- [ ] **REL-05 B** — Isolate test users, clocks, ports, files, database state and cache. Repeat flaky cases and document the cause. Record skipped tests, retries and quarantined suites.
- [ ] **REL-06 C** — For sensitive journeys, combine happy paths, failures, realistic persistence and approved provider or host tests. Record which parts were simulated and which ran end to end.
- [ ] **REL-07 B** — Match failure modes to unit, integration and browser checks. Turn significant resolved defects into minimal regression cases. Verify meaningful assertions on output and durable state.
- [ ] **REL-08 C** — Identify the built artifact or reproducible build inputs, release-time configuration, injected secrets and target. Keep environments separate. Ensure debug tools and test providers cannot activate accidentally.
- [ ] **REL-09 C** — Verify actual host responses, redirects, caching, origin rules, cold starts, runtime limits, migrations, health checks and rollback. Record host, mode, configuration and date.
- [ ] **REL-10 C** — For self-hosting, confirm effective runtime users, capabilities, firewall, TLS, administration, updates, private database access, storage and backups. Test hardening on a disposable host before relying on it.
- [ ] **REL-11 C** — Run the applicable image tests in isolation. Inspect effective ports, users, volumes, secrets, runner privileges and shutdown behavior. State which Postgres races and runtime modes actually executed.
- [ ] **REL-12 C** — Rehearse forward migration, restore or roll-forward and version compatibility. Check the intended target before applying changes in the exercise. Verify previous data and application behavior afterward.
- [ ] **REL-13 C** — Correlate requests, jobs and tenant-safe identifiers. Monitor errors, latency, queue age, consumption and broken business promises. Verify a redacted alert reaches its named test recipient.
- [ ] **REL-14 C** — Exercise relevant dependency outages, delays, throttling, pool limits and capacity exhaustion in isolation. Verify bounded retries, degraded behavior, recovery and no amplification or repeated effects.
- [ ] **REL-15 C** — Rehearse incident triage, isolation, credential replacement, restore, provider reconciliation and customer communication planning. Record the owner, elapsed time, unresolved gaps and next drill.
- [ ] **REL-16 C** — Set workload-specific budgets for route weight, p95 latency, throughput, queue lag, memory, database connections and model cost. Measure representative and peak use under repeatable conditions.
- [ ] **REL-17 B** — Compare release claims with evidence, revision and known limitations. A manifest status such as `ready` is metadata. Check the version bump, `<template>@<version>` tag and wiki release measurements against the root guide. Preserve dated evidence without secrets.
- [ ] **REL-18 D** — Add multi-region failover, orchestration clusters or separate scaling infrastructure when reliability targets, customers or measured capacity justify the operational cost.
- [ ] **REL-19 B** — Verify the working rules themselves: no test files for GitHub, no skipped hook, no leftover worktrees, images, servers or downloads after a gate.
- [ ] **REL-20 B** — Repeat a test that failed once until its cause is known. Name the cause, show the failure rate before and after, and never answer it with a retry.

## Keeping the checklist current

Keep one canonical checklist. Link it from the collection guide if adopted. Outcomes go into [the report](audits/foundation.md), each with its date. `bun run check` compares both and the board. Preserve IDs when wording changes. Give new requirements new IDs and document retired ones so earlier reports remain readable.

Add the smallest missing regression case to the existing test suite. Revisit the affected checks after changes to code, shared files, permissions, providers, hosts, tooling or deployment ownership.

## Sources

Repository links lead to the current files. The first reading was at `f07de93`. For new evidence, record the revision actually tested. Use the [wiki index](../wiki/README.md) to distinguish reported, measured and proposed results. Check [releases](../wiki/releases.md) for newer evidence before carrying an old limitation forward.

- **Collection** — [manifest](../templates.json), [root commands](../package.json), [sync](../scripts/sync.ts), [fast checks](../wiki/topics/fast-checks.md), [agent files](../wiki/topics/agent-files.md), [hosting and security](../wiki/topics/hosting-security.md).
- **Sites and features** — [Astro vanilla architecture](architecture-final.md), [building blocks](building-blocks.md), [forms and media](forms-and-media.md), [booking](booking.md), [selling](selling.md).
- **AI and services** — [AI architecture](ai-architecture.md), [agent architecture](agent-architecture.md), [integration with existing projects](ai-in-existing-projects.md).

Use these external references to deepen relevant checks. Record the version or date used in the audit. Completing this checklist alone does not establish certification, legal compliance or a guarantee of security.

- **Application and release security** — [OWASP ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/) and [NIST SSDF v1.1](https://csrc.nist.gov/pubs/sp/800/218/final).
- **Access and identity** — [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [transaction authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) and [OAuth 2.0 Security Best Current Practice, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html).
- **Files and agents** — [OWASP file uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/).
- **Browser experience** — [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [Core Web Vitals](https://web.dev/articles/vitals).
- **Payments** — Stripe’s guidance on [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment), [webhook delivery](https://docs.stripe.com/webhooks) and [refunds](https://docs.stripe.com/refunds). Provider guidance and this block’s entitlement policy are separate decisions.
