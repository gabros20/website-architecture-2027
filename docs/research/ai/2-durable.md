# Durable runs, workflows, schedules and resumable streams

Checked 24 December 2026. Versions and licences from `npm view` and `gh api`; docs read as raw pages. Nothing was installed or run, so every behaviour below is from docs or source, not tested here.

## Recommendation (my view)

**Default: our own run engine on Postgres.** Three or four tables, built on the tested `jobs` recipe, in the app process (or one extra worker process from the same image):

- `runs` (status, agent, code version, lease `locked_until`, `cancel_requested`, `wake_at`, parent run)
- `run_events` (`run_id, seq, type, data`): the one log. It is both the checkpoint and the stream the browser reads.
- `run_inbox` (steering messages, approval answers, child results), read between steps
- `schedules` (`owner, cron, timezone, next_at`)

The agent loop is one function: load the log, do **one step** (one model call, or one tool call), append the result, repeat until done, waiting, or out of time. Waiting is a row, not a process. This gives Docker + Postgres, Vercel, Bun and PGlite with no new dependency (a cron parser at most).

**Why not an engine by default:** no candidate covers all four of Postgres only, Bun, PGlite, and Vercel. An agent loop is a simple state machine whose history we must store anyway (chat, traces, usage).

**Runner-up: Vercel Workflow SDK** (`workflow` 5 + `@ai-sdk/workflow`). The only option with the same code on Vercel (managed) and self-hosted (Postgres). Offer it as a recipe, not the base: see the open crash-recovery issue below.

**Second runner-up, server only: DBOS Transact.** The best fit if a template drops Vercel and PGlite. pg-boss is the runner-up if only the *queue and cron* part should be bought, not written.

**When to move up**

| Named need | Move to |
|---|---|
| Queue features: fairness, per-key concurrency, dead letters, RRULE | pg-boss |
| Long multi-step business flows with branching, fork/replay from a step, always a server | DBOS |
| Vercel-first product with day-long flows and no wish to run a worker | Workflow SDK |
| Several services or languages, regulated audit history, a team to operate it | Temporal (MIT); Hatchet (MIT) if the need is mainly fan-out on Postgres |

## Comparison

| Option (version, date) | Licence | Needs | Bun / PGlite dev / Vercel | Notes |
|---|---|---|---|---|
| Own tables + `SKIP LOCKED` | ours | Postgres | yes / yes / yes (cron wakes it) | we write leases, cron, cancel, stream |
| pg-boss 12.43.0 (17 Dec) | MIT | Postgres 13+ | yes (documented) / yes (`fromPglite`) / "serverless compatible" (claimed) | queue + cron, **no step checkpoints**; 4 direct deps |
| graphile-worker 0.18.1 (1 Dec) | MIT | Postgres 12+ | unverified / unverified / no long-lived worker there | cron is a static crontab: unfit for per-user schedules; 8 deps |
| DBOS 5.9.0 (18 Dec) | MIT; Conductor (dashboard, distributed recovery) is proprietary, licence key | Postgres | Bun bugs reported and fixed; its test workflow does not use Bun / **no** ("not currently planned") / no (worker model; must not be bundled) | library, step checkpoints; 5 deps |
| Workflow SDK 5.13.2 (21 Dec) | Apache-2.0 | Vercel, or Postgres (`world-postgres` 5.9.0 + graphile-worker) | unverified on self-host / no, dev uses file-based Local World / **yes** | compiler step, build plugin; 13 deps; 467 open issues+PRs |
| Absurd 0.5.1 (20 Oct) | Apache-2.0 | Postgres + one SQL file | unverified / unverified / only with a polling worker | zero deps, checkpoints in SQL functions; 0.x, small team |
| Inngest server 1.59.0 / SDK 4.28.1 | server **SSPL** (Apache later); SDK Apache-2.0 | extra server; SQLite + in-memory Redis by default, Postgres/Redis optional | SDK yes (claimed) / own dev server / yes | extra service; SDK 23 deps |
| Trigger.dev 4.9.10 (18 Dec) | Apache-2.0 | webapp, Postgres, Redis, registry, object store, supervisor; docs size 3 vCPU/6 GB + 4 vCPU/8 GB | tasks run in their containers / no / only as client | **no checkpoints when self-hosted** |
| Hatchet (SDK 1.53.0) | MIT | engine (`hatchet-lite` image) + Postgres + workers | unverified / no / workers cannot | heavier SDK (14 deps, gRPC) |
| Restate 1.8.2 (17 Dec) | **BSL 1.1** (no public Restate platform service) | own binary with its own storage + your handlers | SDK runs on Bun (docs) / no / yes, documented | agent harness with steering, sub-agents |
| Temporal 1.33.0 / TS SDK 1.28.0 | MIT | server cluster + database + workers | worker on Bun unverified / no / workers cannot | worker has 19 deps incl. webpack, SWC |
| Cloudflare Workflows + Agents 0.38.1 | SDK MIT, platform closed | Cloudflare only | n/a | not self-hostable |
| Rivet 3.1.5 (23 Dec) | Apache-2.0 | Rivet engine with persistent disk; 3+ instances recommended for production | unverified / no / app side only | actors, a different programming model |

## 1. What runs where

**Postgres only:** own tables, pg-boss, graphile-worker, DBOS, Workflow SDK Postgres world, Absurd. The rest need their own server.

**PGlite:** own tables (the repo's `jobs` tests already run on it) and pg-boss, which documents a PGlite backend with in-process LISTEN/NOTIFY ([docs](https://github.com/timgit/pg-boss/blob/master/docs/database-backends.md)). DBOS declined it ([#784](https://github.com/dbos-inc/dbos-transact-ts/issues/784), 11 March 2026). `pglite-socket` can fake multiple connections through a multiplexer ([README](https://github.com/electric-sql/pglite/tree/main/packages/pglite-socket)), which warns not all uses work.

**Vercel limits** ([limits](https://vercel.com/docs/functions/limitations)): default 300 s; Hobby max 300 s; Pro/Enterprise 800 s, 1800 s in beta.

**A 30-minute or 3-day run on Vercel**

- *Own engine:* each invocation runs steps until about 70% of its limit, releases the lease, and calls itself again (or the minute cron picks it up). A 3-day wait is a `wake_at` or an empty inbox: no compute. One single step (one model or tool call) must fit inside the limit. Hobby cron is once a day and Hobby is non-commercial, so durable runs on Vercel need Pro or an outside clock.
- *Workflow SDK:* suspends between steps; no limit on run or sleep duration, step length bounded by the function limit; 25,000 events per run on the Node runtime; replay capped at 240 s ([limits](https://vercel.com/docs/workflows/pricing)). Price: $0.02 per 1,000 events, $0.50 per GB written, $0.50 per GB-month kept; Hobby includes 50,000 events and 1 GB.
- *Inngest, Restate:* their server calls your function once per step, so they also fit, but you host (or rent) the server.

## 2. Checkpoints and a tool call cut off by a crash

Every system here is **at-least-once** for a step that was running. Nothing can make an outside side effect exactly-once without the other service's help.

| System | Checkpoint | Cut-off step |
|---|---|---|
| Own engine | what we choose: per model call and per tool call | lease expires, another worker reads the log |
| Workflow SDK | each `"use step"`; `WorkflowAgent` makes each model call and tool call a step | retried up to 3 times; stable `stepId` as idempotency key ([idempotency](https://workflow-sdk.dev/docs/foundations/idempotency)) |
| DBOS | each step: one write per step plus two per workflow ([architecture](https://docs.dbos.dev/architecture)) | re-run on recovery; an executor recovers its own runs at start, across servers needs Conductor or your own call ([recovery](https://docs.dbos.dev/production/workflow-recovery)) |
| pg-boss | whole job only | retried after `heartbeatSeconds` or `expireInSeconds` |
| Inngest, Temporal, Restate, Hatchet | per step/activity/journal entry | retried |

**For our design:** write a `tool_started` event with the call id *before* running. On recovery, a started but unfinished call is re-run only if the tool is marked safe to repeat (read-only, or takes our id as idempotency key); otherwise the model gets "it may or may not have happened", or a person is asked. None of the engines decides this for you.

**Workflow SDK self-hosted, negative evidence**

- [#6250](https://github.com/vercel/workflow/issues/6250), opened 22 Dec, open: with default settings a killed process's step job stays locked for **4 hours**. Workaround: set `WORKFLOW_POSTGRES_JOB_LOCK_STALE_SECONDS`.
- The docs call the Postgres world a reference implementation "not tuned for scale, speed, or security"; its workflow routes accept any request unless you block them; data is unencrypted unless a key is set ([docs](https://workflow-sdk.dev/worlds/postgres)).
- Needs a direct or session-mode connection; behind a transaction pooler live streams break silently ([production](https://workflow-sdk.dev/worlds/postgres-production)).
- [#3387](https://github.com/vercel/workflow/issues/3387): a retried step re-appends its stream chunks.

## 3. Waiting, cancelling, steering, child runs, versions

| | Wait days for a person | Cancel | Steer | Child runs | Code change in flight |
|---|---|---|---|---|---|
| Own | row, no process | flag + `AbortController`, checked between steps and passed to `fetch` | inbox read before each model call | `parent_id`; parent wakes on child result | store a `version` per run; event shapes only grow; no replay, so new code continues old runs |
| Workflow SDK | hooks, approvals | run cancel; `AbortSignal` is cooperative | by hooks | yes | pinned to deployment on Vercel; self-hosted only with `WORKFLOW_POSTGRES_DEPLOYMENT_ID`, and then old processes must stay up |
| DBOS | `recv`, durable sleep | preempts before next step; `cancelSignal` inside a step | `send` | yes | versioning or `DBOS.patch()` |
| Trigger.dev | waitpoints, but self-hosted has no checkpointing, so they hold resources | yes | input streams | yes | deploys are versioned |
| Temporal | signals, timers | yes | signals | yes | patching / worker versioning |

A plain log has an advantage here: there is **no determinism rule**. Replay engines (Workflow SDK, DBOS, Temporal, Restate) require the step order to match old history.

## 4. Streams that survive a reload

**Recommended: the event log itself, over SSE with a cursor.** The browser sends `Last-Event-ID` (or `?after=seq`); the server replays rows with `seq > after`, then follows. One writer per run assigns `seq`, so there are no gaps from concurrent commits. Stop must be its own request; closing the tab must not cancel ([AI SDK note](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams)).

**Following new rows**

- *Same process writes and reads* (the usual single server): an in-memory emitter; no database signal needed.
- *Several processes:* `LISTEN/NOTIFY` as a wake-up only, payload = run id (limit 8000 bytes, delivered on commit, [docs](https://www.postgresql.org/docs/17/sql-notify.html)), plus a slow poll as a safety net. One shared listening connection per process, never one per browser.
- *Poolers and Neon:* transaction pooling (Neon's `-pooler` host is PgBouncer in transaction mode) does not carry `LISTEN` ([Neon](https://neon.com/docs/connect/connection-pooling)); use a direct connection or poll.
- *NOTIFY under load:* a committing transaction that notified takes a database-wide lock, so commits queue up; recall.ai reports outages from this ([post](https://www.recall.ai/blog/postgres-listen-notify-does-not-scale), claimed; March 2025 incidents; the post was later updated to say a core commit removed the bottleneck). With batched flushes and one server this is far off; do not call NOTIFY per token.
- *Vercel:* poll every 300-500 ms inside the streaming function and let the client reconnect at the time limit. A polling worker or an open listener also keeps Neon from scaling to zero (suspends after 5 minutes idle) (my inference).

**Write load** (my arithmetic, assuming about 80 tokens/s per answer)

| Flush policy | Inserts/s per live answer | 100 live answers | Rows for a 2,000-token answer |
|---|---|---|---|
| one row per token | 80 | 8,000 | 2,000 |
| every 250 ms | 4 | 400 | about 100 |
| every 500 ms | 2 | 200 | about 50 |

So: push tokens to the connected reader at once, **persist every 250-500 ms**, and replace the chunks with one final message row when the step ends. A crash loses under a second of text, and the model call is repeated anyway. Use a new attempt id on retry so the client discards the partial text (the AI SDK workflow transform does the same with `reset-step`).

**Alternatives**

- `resumable-stream` 2.2.13 (MIT per repo, ISC on npm): needs Redis; buffers in the producer's memory. Open: unbounded replay buffer ([#59](https://github.com/vercel/resumable-stream/issues/59)), silent loss past request size ([#55](https://github.com/vercel/resumable-stream/pull/55)). Adds a service we do not want.
- Durable Streams (`client` 0.2.7): a protocol; production server is a Caddy plugin with file storage, the Node server is for development ([deployment](https://durablestreams.com/deployment)). Interesting since we already use Caddy, but it is 0.x, a second store, and not on Vercel.
- Electric (repo now under `neondatabase/electric`): syncs Postgres rows over HTTP; separate service needing logical replication; 2026 advisories include a critical SQL injection (14 April) and a high auth bypass (11 September). Too much for one stream.

## 5. Schedules per user (thousands)

- **Own `schedules` table, index on `next_at`:** each minute, claim due rows with `SKIP LOCKED`, insert a run and compute the next `next_at` in the same transaction. Cost follows due rows, not total rows. Use `croner` (11.2.0, MIT, no deps) for next-time with time zones. Spread identical times with a small offset. **This is the pick.**
- pg-boss: `schedule(name, cron, data, {tz, key})`, checked every 30 s, deduplicated, catch-up options. Source reads all schedule rows per pass (`getSchedules()` in `timekeeper.ts`): fine for thousands (my view), grows linearly.
- DBOS: schedules created at runtime, one executor fires each.
- graphile-worker: static crontab, UTC; no.
- Vercel cron: 100 jobs per project; Hobby once a day, Pro every minute ([limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)). One per-minute entry drains the table; never one cron per user.

## 6. Other candidates, briefly

- **Absurd** is the closest to "our own thing, done by someone else" (Armin Ronacher's design: tasks, steps, sleeps and events in SQL functions; TS SDK is essentially one file). Worth reading for the schema. 0.x, and it brings its own SQL migrations beside Drizzle.
- **Trigger.dev self-hosted** breaks the one-server-with-Postgres rule. Advisories in Nov and Dec 2026 include a high one disclosing environment API keys.
- **Inngest** SDK had a high advisory (5 May 2026): environment variables exposed by `serve()` on unhandled methods.
- **pg-boss** had four medium advisories in December 2026, apparently its proxy/dashboard parts plus one SQL injection needing a non-default setting; keep current.
- **Cloudflare:** 10,000 steps per workflow by default (25,000 max), 1 MiB per step result, waits up to 5 years, state kept 30 days at most ([limits](https://developers.cloudflare.com/workflows/reference/limits/)). Its Agents "Streams" capability (durable chunk log, cursor replay) is the same design as section 4.

## Not verified

- Nothing was run. Bun support for graphile-worker, Absurd, Workflow SDK Postgres world, Hatchet, Temporal worker, Rivet.
- Whether Workflow SDK local world is safe for a small production server (I assume not).
- Trigger.dev, Inngest, Restate behaviour from docs only; Inngest's limits when self-hosted.
- Which PostgreSQL release carries the NOTIFY commit-lock fix (assume Postgres 17 still has it).
- Neon scale-to-zero with a listener open.
- Write-load figures are arithmetic, not a benchmark.
