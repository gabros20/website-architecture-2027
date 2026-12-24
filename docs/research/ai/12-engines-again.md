# Does "our own durable engine" still hold? (checked 24 Dec 2026)

V = verified by reading source, docs or registry. A = assumed. Nothing was installed or run from the repos.

## Verdict: keep ours. Don't offer a second engine as an option. Correct three statements in our docs.

None of the three meets the four conditions together. HarnessAgent v2 is the nearest, and it is experimental,
needs a sandbox object, and on Vercel cannot use the Postgres World. But part of our D22 reasoning is out of date
(section 6), and the harness has two ideas worth taking. Ours should go only if the condition becomes "Postgres on
our own server, the platform's store on Vercel is fine" AND the harness leaves experimental.

Links: H = https://ai-sdk.dev/docs/ai-sdk-harnesses/harness-agent ; AI = github.com/vercel/ai ; WF = github.com/vercel/workflow

## 1. HarnessAgent v2 + Postgres World

What it is (V)
- A wrapper around a whole agent runtime (Claude Code, Codex, Pi, OpenCode, fx, or "AI SDK" = your own ToolLoopAgent
  through `@ai-sdk/harness-ai-sdk`). AI content/docs/03-ai-sdk-harnesses/05-harness-adapters.mdx
- "Harness packages are **experimental**. Expect breaking changes" (01-overview.mdx). npm says 2.0.14 anyway.
- `getSandboxSession` is required, and `createSession` needs a stable sandboxId (AI packages/harness/src/agent/v2/
  harness-agent.ts:628-631, 1036-1039). Every host tool call resolves the sandbox first
  (v2/internal/create-execute-tool-functions.ts:706). So even "place an order" needs a sandbox provider.
  A: a stub or in-process provider (`@ai-sdk/sandbox-just-bash`) would do; not tried.
- Models are strings (AI Gateway slugs by default, providers/02-ai-sdk-harnesses/12-ai-sdk.mdx).

Where it runs (V, WF docs/content/worlds/v5/postgres*.mdx)
- Postgres World 5.9.0: tables in schemas `workflow` and `graphile_worker`; queue = graphile-worker. The workers
  run INSIDE your server process (no extra service), call `world.start()` at boot, and deliver jobs over HTTP to
  your own route. Needs a direct or session-mode connection (LISTEN/NOTIFY).
- "serverless platforms don't work. On Vercel, workflows use the Vercel World instead" (postgres-production.mdx).
  So on Vercel the sessions are NOT in our Postgres.
- The queue route has no authentication; block it at the proxy (same page; WF issue 5258). The harness mounts its own,
  `/.well-known/harness-agent/v1/flow` (v2/internal/durable-agent-queue.ts).
- A killed process's job stays locked 4 hours by default; `WORKFLOW_POSTGRES_JOB_LOCK_STALE_SECONDS=30` brings it
  to about 45 s (same page). WF issue 6250 is still open and is about the default.
- Vercel Hobby: Workflow includes 50,000 events and 1 GB written a month, about 3 events a step
  (https://vercel.com/docs/workflows/pricing). Queues and Sandbox are billed separately (their free amounts: not checked).

Packages, size, licence (V, registry metadata; closure = sum of unpackedSize, peers left out)
- ai + @ai-sdk/harness 2.0.14 + harness-ai-sdk 1.0.14 + world-postgres 5.9.0: 135 packages, 72 MB
  (`ai` alone: 31 packages, 21 MB). All Apache-2.0. Node >=22. The harness pins `ai` 7.1.20 exactly; we have 7.1.16.

Bun, PGlite
- Bun: the docs show `bun add` and `bunx ... bootstrap`. Running it under Bun: not verified.
- PGlite: the World takes a `pg.Pool`. eve runs this World's storage on PGlite with its own 280-line socket adapter
  (eve packages/eve/src/testing/pglite-pool.ts), but with `skipWorkers: true` (world-test-backends.ts). So storage
  on PGlite: proven by others. The graphile queue on PGlite: not verified. For tests, `@workflow/world-local` or no
  world at all (InMemoryWorld) avoids Postgres, but then tests do not test production.

Behaviour (V)
- Cut-off tool call: tools have `replay: 'never'` by default. Not run again. The model reads "Tool call was interrupted
  before producing a result." (harness-ai-sdk/src/ai-sdk-drive.ts, about line 260). `replay: 'safe'` runs it again.
  There is no "it may have happened" wording and no state a person resolves. A call that crashed before its
  `tool-execution-start` record is known never to have run and is retried (create-execute-tool-functions.ts:388-391).
  => Our published demo ("the AI SDK loop orders again") is true for ToolLoopAgent, NOT for HarnessAgent.
- Model call cut off: `replay: 'safe'`, asked (and paid) again (ai-sdk-drive.ts:1935). `replay: 'safe'` effects get 3
  attempts on transient errors.
- Approvals: `toolApproval` -> `stoppedBy: 'approval'`; answered later from any process with
  `sendToolApprovalResponses` + `drive` (H, 03-tools.mdx). `needsApproval` on a tool is refused.
- Steering, queue, pause, cancel: `steer`, `prompt`, `pause`/`continue`, `cancel`, `withdraw` (H).
- Streams after reload: `readStream({ session, start })` from any process; you keep sessionId, sandboxId, runId (H).
  `useChat` routes documented for Next.js (07-ui.mdx).
- Limits per person / cost: none. Only `stopWhen`, checked after tool steps. A: a reservation could be written in
  `prepareStep` or model middleware on a wrapped ToolLoopAgent; not verified.

## 2a. pi-durable 1.11.0 (MIT, repo at 583bd40)

- Still NO Postgres. Backends: memory, IndexedDB, SQLite, JSONL, Cloudflare Durable Object (README.md "Storage").
  A custom backend is possible (`commit`/reads + a conformance suite), but "One process writes a storage at a time;
  there is no cross-process locking", so several servers on one database is out without our own lease.
- "Experimental. The API changes without notice." 92 packages, 103 MB with pi-ai. No queue or worker process: a
  library; `harness.resume()` after restart. Node >=22.19; SQLite and JSONL cores run on Bun given a facade (README).
- Cut-off tool: intent committed before `execute()`; reruns only with `replay: "safe"`, else `interrupted` error
  result with the output so far (README "Tools").
- Approvals: `beforeTool` returns `{ sleep: { signals, until } }`, survives restarts, waits for days (README).
- Steer, follow-up, abort, `requestId` idempotent submit, watches that catch a late client up (README).
- Limits: `maxTurns` only. No money budget; a throwing `beforeRequest` hook is skipped, so it cannot block a call.
- Vercel: nothing documented. A function could open storage, but there is no Postgres storage to open.

## 2b. eve 1.27.0 (Apache-2.0, repo at fb3a876)

- Runs sessions as Workflow runs: Vercel Workflow on Vercel, local SQLite files or Postgres World elsewhere
  (docs/guides/deployment/workflow-worlds.md). Node >=24; the eve CLI under Bun fails with an explicit error
  (docs/guides/upgrade, releases-1x). 118 packages, 73 MB with world-postgres. It is a whole framework (Nitro,
  file layout, channels), not a library.
- Newer than our research: a "world actor" host of its own (packages/eve/src/hosts/world/world-actor.ts) with
  serverless tests. A: still in the making; not documented for users as far as I read.
- Cut-off tool: the step runs again from the last checkpoint; a call whose start is in the recovered stream is not
  run again and the model is told its status; a call whose start had not reached the stream CAN run again. "Recovery
  doesn't make external effects exactly-once" (docs/concepts/execution-model-and-durability.mdx:71-90). Weaker than
  intent-before-effect.
- Approvals: `never/once/always/auto`, "can last seconds or days" (docs/human-in-the-loop.md). Steering is the
  default turn policy; cancel; NDJSON stream per session with a cursor (docs/channels/eve.mdx).
- Limits: `limits.sessionUsage`, called before each model call, on usage ALREADY spent, per session, not per person,
  no reservation (docs/_parts/agent-config/runtime-limits-and-caching.md).
- Security: the critical unauthenticated RCE (advisory 18 Dec 2026, self-hosted local world) is patched in 0.83.0
  (`gh api repos/vercel/eve/security-advisories`).

## 3. Table

| | Ours | HarnessAgent + Postgres World | eve | pi-durable |
|---|---|---|---|---|
| Only Postgres | yes | own server yes; Vercel no (Vercel World) | same as left | no Postgres storage |
| Bun | yes | A: probably | no (Node 24) | cores yes, with facade |
| PGlite in tests | yes | storage yes via adapter; queue unproven | same | no |
| Vercel | yes; agents need Pro or an outside clock | yes, other storage, plus a sandbox | yes, other storage | no |
| Tool with side effect after a crash | marked `unknown`, "may have happened" | not rerun, "interrupted" | usually not rerun; unrecorded start can rerun | not rerun, "interrupted" |
| Approval waits days | yes, a row | yes | yes | yes, a sleeping task |
| Cost limit before each call | hold + settle, per person | none built in | after-the-fact, per session | none |
| Size | ~3,300 non-test lines in chat, runs, usage + `ai` (31 pkgs, 21 MB) | 135 pkgs, 72 MB | 118 pkgs, 73 MB | 92 pkgs, 103 MB |
| Maturity | ours to maintain | experimental | 1.x, fast moving | experimental |

(Our column: docs/ai-architecture.md section 3 and templates/7-ai-agents/src/features/{chat,runs,usage}; "yes" for Bun,
PGlite and Vercel is the template's design, not re-run here. Vercel itself is under "Not proven yet", section 16.)

## 4. Patterns to take over

1. "Started" as its own fact. Harness: a call that died before `tool-execution-start` is retried safely. Ours marks
   `running` right before `use()` (runs/operate.server.ts, `perform`) and treats `ready` as never run, so we already
   have this. Keep it; nothing to do.
2. Fewer writes (V for the sources, A for our gain):
   - Idle heartbeat: `savePiece` runs every 350 ms and always locks the run and updates the lease, also with no new
     parts (runs/store.server.ts:81-90, work.server.ts `timer`). Renew the lease only when a third of it has passed,
     read `stop` cheaply (or LISTEN). This is the cheapest win.
   - pi-durable defers partial output to the next real commit, at the latest after 1,000 ms (README "Watching").
     Ours could put the last unsaved parts into the step's own transaction.
   - Every `mine()` is a transaction with `FOR UPDATE` first (store.server.ts:64-78). Put the lease check into the
     write's WHERE clause, or join neighbouring `mine()` calls (renew, take words, hold) into one. Measure with
     bench/agent-steps first (63 queries, 17 ms a step).
   - pi's group commit (docs/group-commit.md) is for many conversations in ONE process. Not for us now.
   - eve's `modelCallsPerStep` batches checkpoints at the price of a bigger replay unit. Not for side effects.
3. A `replay` word on the tool. We have `mayRepeat`; same idea, nothing to do.
4. From pi: `requestId` on submit, so a retried send cannot create a second run. Check whether ours has it (not checked).
5. From eve: on a usage limit, ask the person "continue or stop" instead of only ending with `limit`.

## 5. Adding these to an existing project (for docs/ai-in-existing-projects.md)

- eve (V, docs/guides/frontend/index.mdx, tanstack.mdx, channels/eve.mdx): one origin, routes under `/eve/v1/*`; a Vite
  plugin (`eveTanStack()`) mounts an `agent/` folder into TanStack Start in dev and on Vercel, NOT on a self-hosted
  server (there: second process + `baseUrl`, or a reverse proxy). Headless client (`Client`, sessions, stream cursor)
  separate from React/Vue/Svelte/Solid hooks. Auth is a list of functions on the channel.
- Harness (V): no server or routes of its own; a module-level agent plus your route handlers (Next.js examples);
  the client is `useChat`; the app keeps three ids in its own table.
- pi-durable (V): pure library, no HTTP, no client; the host writes both (pi-durable-cloudflare is such a host).

Lessons for our door (opinion):
- Our plan matches the good part of eve: one origin, a versioned prefix, plain HTTP. Put the version in the path
  (`/ai/v1/...`) now; the doc promises "only gains fields within a version" but shows no version in the address.
- Ship the client core without React first (already step 2), with a stored cursor as the only state.
- eve's table of routes with the guard of each is a good format for documenting the door.
- Test the self-hosted mount as well as Vercel; eve's plugin only covers one of them.
- Name our "beside" route list explicitly: background-run routes (`/api/runs`) must not be forwarded.

## 6. Statements in our docs to correct

1. D22 / ai-architecture section 3 "None ... runs with ... the in-process database of our tests": the Postgres World's
   storage does run on PGlite through an adapter (eve does it). The reasons that remain: Vercel uses another store,
   sandbox required, experimental, no money limits.
2. "a killed step can stay locked for four hours": only with default settings; 30 s setting exists.
3. "eve: A critical hole ... published on 18 December": add "fixed in 0.83.0", or replace with the real reasons
   (Node 24, no Bun, whole framework).
4. Add HarnessAgent to the "Why no framework" table, and narrow the page's claim about "the loop of the AI SDK" to
   ToolLoopAgent.

Not verified: any of the three actually running on Bun/PGlite/Vercel; harness cost reservation through hooks; the
graphile queue on PGlite; Sandbox/Queues free allowances.
