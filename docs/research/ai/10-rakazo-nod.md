# Rakazo and Nod: seams and modules (read 24 Dec 2026, shallow clones; nothing run)

[read] = seen in code or docs. [opinion] = my judgement. Paths are repo-relative. R = rakazo, N = nod.

## Short version
- R is multi-user and headless by design. N is a one-owner app: its server is a backend for its own page.
- Neither has an anonymous web visitor chat. Nothing to copy there; our design is on new ground.
- Neither saves every model step in Postgres as we do, so their query counts are not like for like.

## 1. Server, types, reconnect, headless
R
- [read] Own screens use oRPC under `/rpc/*` with a shared typed contract (`apps/api/src/http/rpc-route.ts:49`, `packages/contracts/src/rpc/app-contract.ts:24-43`). No version in the path.
- [read] Skew is handled by a client-build header: too old gets "update required", and every answer names the server build (`apps/api/src/http/client-build.ts:36-67`).
- [read] A second, public surface for others: `/api/v1/{models,chat/completions,tasks,tasks/:id,tasks/:id/events,tasks/:id/messages,openapi.json}` (`apps/api/src/bot-access/public-api-routes.ts:160-239`), API keys that act as the user, 60/min (`apps/api/src/env.ts:136`, `docs/bot-api.md`). Approvals cannot be given there, only in the app (`docs/bot-api.md`). Also an MCP server.
- [read] Stream: `threads.subscribe({cursor})` yields events with a per-thread `seq` (`packages/contracts/src/threads/threads-rpc.ts:124-125`, `events.ts` ProductEventSchema). Server replays rows after the cursor, then waits for a push; catch-up every 30 s, or 400 ms without push (`packages/db/src/threads/event-stream.ts:9-10,75-107`).
- [read] Client: one React-free `followStream` with backoff 1 s to 30 s, stops on a refusal (`packages/core/src/primitives/follow-stream.ts:66-135`). The server rechecks the session on long streams (`rpc-route.ts:27-45`).
N
- [read] Plain unversioned Fastify `/api/*` (`src/server/app.ts:489-1710`). One SSE `/api/events` for everything (`app.ts:1273-1308`): text deltas, else just "refresh", and the page refetches `/api/state` (`app.ts:543,643`; `src/web/hooks/use-app-state.ts:215`). Deltas live in an in-process emitter (`src/server/events.ts:19-32`): no replay, one process.
- [read] Client reconnects with 1 s doubling to 30 s (`src/web/lib/app-events.ts:25-90`); the first frame is "refresh", so state heals.
- [read] Headless: a server token turns on `Authorization: Bearer` (`app.ts:437-439`, `src/server/access.ts:64-72`). Missing for other screens: more than one person, versions, a published contract; other origins get 403 (`access.ts:110-128`).

## 2. Who is asking, and cost
R
- [read] Chat apps: table `MessagingIdentity(provider, address unique, userId, botId)` (`packages/db/prisma/schema.prisma:3403-3431`). Known people link with a single-use code (`packages/db/src/messaging/messaging.ts:370-440`).
- [read] Unknown sender, only with `MESSAGING_OPEN_SIGNUP=true` (default false, `apps/api/src/env.ts:509`): a synthetic user with a hashed id and `msg-…@messaging.invalid` mail that cannot log in, plus space and bot (`messaging.ts:35-99`). Runs use the deployment's model (`docs/self-host-integrations.md:390`). Every step is safe to repeat after a crash.
- [read] I found no per-sender rate or money limit in `apps/api/src/messaging`. Their hosted guides say keep open signup off (`docs/hosted-telegram.md:25`). (Not proven that none exists elsewhere, e.g. credits.)
- [read] Team chat: anyone else in the Slack workspace is answered by the owner's bot, without the owner's memory and notes; approvals go to the owner by link (`docs/messaging-apps.md:63-68`).
- [read] Money limits: monthly credit budget per organization member (`packages/db/src/billing/member-budget.ts:30-49`), per-key request rate. `SpendingLimit` in the schema is for purchases, not model cost (`packages/adapters/src/billing/spending-gate.ts`).
- [read] Visitor address: forwarded header read right to left, only from trusted proxies (`apps/api/src/http/client-ip.ts:45-140`).
N
- [read] One `ownerId` per install (`src/server/config.ts:9`). Channel senders are not users: pairing code, 15 min (`src/server/channels.ts:129,297-313`), then an allow list; others are dropped (`channels.ts:565-573`).
- [read] Monthly limit stops only turns not started by the person (`src/server/thread.ts:3292-3296`); a user's own turn runs on and the model is told (`thread.ts:3342`). README's "spend limit" is softer than it sounds.

## 3. Modules
R
- [read] Ports in `packages/adapter-kit`, implementations in `packages/adapters`, a string-keyed registry with slots: runtime, sandbox, memory, jobs, realtime, secrets, voice, web, connector and more (`adapter-kit/src/registry.ts`). Optional parts are absent objects: `messaging ? start : undefined`, `if (env.inboundEmail) mount…` (`apps/api/src/app.ts:916-949`).
- [read] A third party adds tools without code: a repo with `plugin.json` + `mcp.json`; code from it is never run (`docs/build-a-plugin.md`). A built-in module is not one folder: run tools are ~40 files `runs/tools/run-tools-*.ts` plus selection and gate; schema is one 4,000+ line file.
N
- [read] Ports in `src/ports/*.ts`, providers in `src/providers/*`, apps as data folders (`src/apps/linear/{mcp.json,plugin.json,io.n8n.nod/}`). But wiring is `src/server/composition.ts` (3,885 lines, 158 imports) and `thread.ts` (4,101). Parts are optional functions in a deps object (`app.ts:420-445`, `thread.ts` `dependencies.x?.()`). Do not copy this.
- [opinion] Ours (one folder, one line in two lists) is easier to remove than either. MCP as the door for third-party tools is the same choice we made.

## 4. Run engine
R
- [read] No queue on the new-run path: the process that commits the message starts the run; lease and fence decide; workers scan every 5 s; a queue (Graphile) only for timed jobs (`docs/run-execution.md:3-45`).
- [read] Lease 5 min, heartbeat 60 s (`adapters/src/computers/computer-execution-lease.ts:26`, `runs/lifecycle/run-attempt.ts:48,433-468`). Cancel is pushed, polled only without distributed push (`runs/turn/run-turn.ts:262-285`).
- [read] Shutdown: finish the current step, save the turn, hand over (`docs/run-execution.md:20-31`).
- [read] The transcript is saved as one blob only at a pause, handover or computer failure (`runs/turn/run-model-turn.ts:520-550`, `runs/assembly/run-context.ts:630-668`); I found no per-step save. So a crash repeats model calls; safety comes from effect rows keyed on (run, tool, args, occurrence) (`runs/tools/run-tool-gate.ts:534-556`).
- [read] Read-only tools write no effect row (`run-tool-gate.ts:557-568`).
- [read] One SQL statement (CTE) checks the lease fence, takes the next seq, inserts the event and stamps first response (`packages/db/src/threads/events.ts:776-803`).
- [read] Text is buffered and written every 250 ms (`run-turn.ts:397-400`, `run-progress.ts:269-300`); progress rows are marked transient (`events.ts:121-128`).
- [read] Query budget as a test: sending a message may use at most 115 DB commands (`apps/api/src/threads/thread-send-db-budget.postgres.test.ts:19-33`).
- [read] Steering: a `SteeringMessage` row claimed by the runtime between steps (`adapter-kit/src/agent-runtime.ts:336`).
N
- [read] pg-boss only wakes a thread; `turns` rows are the truth, with fence and 60 s lease, 20 s heartbeat (`thread.ts:108-109,542-553,2202-2229`).
- [read] A crashed turn is NOT resumed: expired or stranded turns are failed as interrupted (`thread.ts:2231-2262`, `2167-2173`).
- [read] Transcript is Pi's JSONL session on local disk, not Postgres (`src/providers/pi/index.ts:710-714`, `checkpoint.ts:133-151`). That is why it needs few queries, and why it is one machine.
- [read] Steering has no table: queued turns of the same session are folded into the running one (`thread.ts:2293-2328`).

## 5. Last weeks
- R: a release a day: v0.29.0 on 14 Dec to v0.42.0 on 24 Dec [read, gh]. 0.42.0: routines on events, per-bot computer switch, faster turn start by deferring MCP discovery and fewer DB round trips, passkeys need user verification. 0.41.0: pages with shared records built by bots, `/diagnose` for slow replies, approval cards mark hidden characters (`CHANGELOG.md`). Two security points worth a test here: admin accounts no longer auto-link by email; reset links withheld from the unconfirmed first admin.
- N: v0.10.7 (2 Dec) to v0.11.3 (23 Dec) [read, gh]: several "Nods" sharing one memory, delegation from the main chat, turns may pass 30 min while progressing (4 h cap), incomplete schedules pause.

## 6. Attack on our design [opinion unless marked]
Weakest point: the door has a promise ("only gains fields within a version") but no version and no resume.
- [read ours] `follow` sends an answer from piece 0, polls 2 queries each 300 ms per listener (`templates/7-ai-agents/src/features/chat/store.server.ts:162-200`); the client empties the answer and reads all again, five tries (`features/chat/useAnswer.ts:30-70`).
- An element cached on someone's static site and an AI server updated later cannot find out they differ.
- Take over: (a) a version the client sends and the server can refuse with one known code, like `client-build.ts`; (b) `?after=<seq>` on follow and an id on every frame; (c) push in process (or LISTEN/NOTIFY) with a slow poll as the net; (d) a `followStream` without React is step 2: theirs is ~70 lines.

Second: visitors.
- One shared daily budget for visitors means one abuser switches the chat off for all. Cookies can be thrown away. On your own server the address is usable if read as `client-ip.ts` does, so add a per-address cap there; keep the shared budget as the ceiling (needed on Vercel).
- Ship visitors off by default, as R ships open signup.
- "Visitors are rows in user" matches R's choice and works. But put foreign identity in its own table `(provider, address) unique -> userId`, not columns on `user`. The same table serves "your own login" (provider = your app, address = the id your API returns) and later chat channels. Make the synthetic user unable to log in.
- Cookie forwarding has no precedent in either repo. Risk: the AI server holds the app's session cookie. Forward only the named cookie, never log it, cache the answer briefly, refuse if the check is not HTTPS or local. R's answer is a key that acts as a user; ours needs no key in the browser, which is better.

Third: queries per step (ours ~63, 17 ms).
- Take: R's one-statement fenced write for savePiece, takeWords, isMine+stepped (ours is BEGIN, SELECT FOR UPDATE, write, COMMIT: `features/runs/store.server.ts:64-92,129-138`).
- Take: a query-count test with a ceiling. Tighten it as we go.
- Consider: no row before a `read` tool; write it with its result. Changes our rule 2, traces still work.
- Consider: keep the transcript in memory while the lease holds and read it (`work.server.ts:158`) only on claim; every write stays fenced, inbox words are appended in memory. Measure first; I did not count which of the 63 queries are which.
- Do NOT take: N failing turns on restart, or R re-asking the model after a crash. Our per-step save is the stronger guarantee; 17 ms is small beside a model call.

Smaller:
- Design says the door serves headless use: decide whether approvals can be answered through it. R says no for API callers; our A2A/AG-UI say no too. For our own element with accounts it must be yes; for visitors there is nothing to approve.
- A public, documented door (OpenAPI or one typed schema file the element imports) is what R has and N lacks.
