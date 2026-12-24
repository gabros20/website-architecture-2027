# One agent core, many clients and instances (read 24 Dec 2026)

Read from code and docs only; nothing installed or run. Paths are under `refs/`. `H/` = `hermes/`, `HD/` = `hermes/apps/docs/content/en/`, `PI/` = `pi/packages/`, `OB/` = `openbot/`. **Read** = found in the source. **Opinion** = mine.

## 0. Answer first
- Read: Hermes is now one long-lived "gateway" that owns sessions and runs the agent; almost every client attaches to it. That is the shape to copy.
- Read: it has three wire protocols, two method catalogs, and no money limit per agent or per tree of agents.
- Opinion: copy the ownership model and the reconnect rules; refuse the size. Our run rows already give us a stronger base than Hermes' in-memory replay.

## 1. Where the lines are (read)
| Part | What it is | Speaks |
|---|---|---|
| Core | `AIAgent`; `H/run_agent.py` is a facade, the loop is in `agent/turn_*.py` (`H/AGENTS.md`, Project Structure); "one core serves" all clients (`H/AGENTS.md:10`) | Python calls |
| Gateway | Owns sessions, admission, queue, approvals. Interface `SessionAuthority`: create, resolve, attach, detach, submit, receipt, cancel, interrupt, respond, mutate (`H/gateway/session_contract.py:105-118`) | `hermes-gateway-v1` JSON-RPC over WebSocket |
| Control socket | Local only, one JSON line in and out, never TCP (`H/gateway/control_socket.py:1-7,32`) | discovery, tickets |
| TUI | Node screen only; Python owns sessions, tools, commands (`H/tui_gateway/AGENTS.md:17-23`) | WebSocket |
| Classic CLI | `H/cli.py` (REPL); background tasks and one-shot runs behave differently (`HD/user-guide/features/delegation.md`, Completion delivery) | in process or gateway |
| Desktop, web, mobile | Same renderer/client, remote via the gateway's Webapp port 9120 (`HD/user-guide/docker.md:437-441`) | WebSocket |
| ACP adapter | A view of the gateway; "never builds an AIAgent" (`HD/developer-guide/acp-internals.md:9`) | ACP over stdio |
| API server | OpenAI-style HTTP plus runs and SSE (`H/gateway/platforms/api_server.py:1505-1538`) | HTTP |
| Chat platforms | Adapters inside the gateway (`H/gateway/AGENTS.md`, Shape) | their own |
| SDK | `H/hermes_sdk/__init__.py:1` is for **plugins**, not clients. The client library is `apps/shared` (`HD/developer-guide/programmatic-integration.md:43`) | |

Wire behaviour:
- Types are declared once in Python (Pydantic) and generated for TypeScript; a stale file fails a test (`H/tui_gateway/AGENTS.md:46-60`).
- Three kinds of frame: client calls, server **events**, server **requests** (approval, clarify, sudo, secret) that the agent thread blocks on (`H/tui_gateway/AGENTS.md:31-42`; `programmatic-integration.md:139-152`).
- A client must say once that it answers requests, or they fail at once (`programmatic-integration.md:154`). Open ones are replayed on reconnect and withdrawn with `request.cancel` (`:156`).
- Several viewers attach to one session; one disconnecting ends nothing (`:113`). Submit is exclusive; a second input is steered, queued or redirected.
- Replay is by sequence number, in memory: 512 events and 4 MiB per session, 64 sessions, 64 MiB (`H/tui_gateway/event_replay.py:30-36`). Overflow or a new epoch means `truncated` / `snapshot_required` (`H/gateway/session_hello.py:1-14`).
- Viewer request timeout 120 s (`H/gateway/session_server_requests.py:29`); command approval 300 s (`HD/user-guide/security.md:48`).
- HTTP runs: 202 with a run id, SSE with `Last-Event-ID` and a `replay.truncated` event (`H/gateway/platforms/api_server_runs.py:1387-1421`), approval/steer/stop/cancel routes, `/v1/capabilities`. Default 10 concurrent runs (`api_server.py:1169-1171`); stream kept 300 s, status 3600 s (`:3698-3699`).

**Minimum for a new client.** Easiest: `POST /v1/runs`, `GET .../events`, `POST .../approval`, `POST .../stop`, one API key. Full: `gateway.ready`, `client.capabilities`, `runtime.describe`, `session.create|resume`, `prompt.submit`, events, request answers, `session.events.since` (`programmatic-integration.md:45-64,139-160`). Local attach needs a single-use ticket from `hermes gateway attach --json` (`:45`).

## 2. Profiles, instances, images
Read:
- A profile is a home folder: `config.yaml`, `.env`, `SOUL.md`, memories, sessions, skills, cron, SQLite state (`HD/user-guide/profiles.md:11`; `docker.md:359-373`).
- Default for ten agents: **one container, one gateway process**, ten profiles (`docker.md:406,460-475`; `HD/developer-guide/multiplexing-gateway.md`, Overview). Separate containers only for memory limits, image pins, network or blast radius (`docker.md:477-484`).
- Shared: image, venv, browser cache, event loop, HTTP listener, and by default the main agent's logins (`profiles.md:67`). Separate: config, `.env`, memory, sessions, secrets scope.
- Not a sandbox: a profile can read what the user can (`profiles.md:241`).
- Two processes on one home corrupt it, and memories compound (`profiles.md:14`; `docker.md:401`). SQLite WAL silently corrupts on some Docker Desktop mounts (`docker.md:377`).
- Memory: 1 GB minimum, 2-4 GB recommended per container; 2 GB with a browser (`docker.md:660-670`). Board workers are capped at total RAM / 512 MiB, clamped 2-8 (`HD/user-guide/features/kanban.md:1033`).
- Image: Debian, Python, Node, Chromium, FFmpeg, Docker CLI (`docker.md:683-700`). **No image size stated. No start time stated** beyond "~12 seconds after startup" for one dashboard auto-start (`docker.md:223`).
- Per-profile API ports all default to 8642 and collide unless set by hand (`docker.md:443`).

Opinion: ten of them is "one big process with ten folders". Our goal (one image, N copies, no local state) is cleaner: the folder mounted read-only, all state in Postgres, one database or schema per instance. Memory per instance is unmeasured; do not quote a number yet.

## 3. Delegation, boards, cron, messages
Read, delegation (`HD/user-guide/features/delegation.md`):
- Child gets a fresh context and its own terminal; only the final summary returns (`:788`). It gets a handle at once, the result comes later as a message.
- Depth 1 by default, no ceiling (`:672,854`); 10 children at once (`:235`); 3x3x3 = 27 leaves is warned about (`:675`).
- No iteration or time limit by default (`:432,446`); a staleness watchdog catches stuck ones.
- Leaves cannot delegate, ask the person, write memory, send messages or make cron jobs (`:786`).
- Child approvals still ask in the parent's chat; where no chat can show it, the command is refused, never "pending" (`:36-38`).
- Failed results wake an unwatched parent at most three times (`:771`); auto-resume at most twice, and an unconfirmed side effect must not be repeated (`:620-623`).

Read, board (`features/kanban.md`):
- A SQLite table: one assignee, parent links, idempotency key, status `triage|todo|ready|running|blocked|review|done|archived` (`:131`).
- A dispatcher every 60 s claims, spawns a process, reclaims dead claims; 2 spawn failures block the card (`:138`). The same block reason twice sends it to triage (`:441-451`).
- Worker ends with complete, request review, or block (`needs_input|capability|transient|dependency`) (`:486-488`). That is the best "contract" in the repo.
- Single host by design (`:1554`). Tenant is a soft filter, boards the hard one (`:139`).

Read, cron and messages:
- Cron runs cannot create cron jobs (`features/cron.md:70`); a missed run catches up only inside half the period, 2 min to 2 h (`:293`). Dangerous commands default to deny when unattended (`security.md:50,52`).
- Agent-to-agent: at most 4 hops per human message, counted by the runtime so the model cannot reset it; repeats refused; a reply does not wake the sender (`HD/user-guide/bot-mode.md:204-209`; `H/agent/bot_chain.py:1-17`). But the counter is a process-local dict (`bot_chain.py:28-30`).
- Across machines: the Desktop app is the courier, or a registered "peer" with its API key (`bot-mode.md:273-279`).
- A2A plugin in both directions, client tools off by default; an incoming task is injected into a live session with the same memory and tools (`HD/user-guide/messaging/a2a.md:32,71-76`).

Limits (read): depth, concurrency, hops, retries. I found **no cost or token budget** per agent, task or tree (grep for cost/budget/spend names; only a per-chat spend limit for MCP servers, `features/mcp.md:954-967`).

## 4. Watching many agents
Read:
- Desktop "All agents": sessions and cron jobs of every agent, attention dot when one needs approval or input (`HD/user-guide/desktop.md:561,619-620`; `multi-connection-desktop.md:345`).
- A gateway-wide Inbox holds finished scheduled runs with a read mark shared between devices; typing into one continues it (`H/gateway/session_inbox.py:1-14`).
- The board has `kanban watch` and a live dashboard (`kanban.md:787,1001`).
- `approval.pending` takes one session (`H/tui_gateway/contracts/prompt_voice.py:365-377`). I found no single cross-agent "open questions" call; the app assembles the view from its connections.

Opinion: make "all open questions" a first-class list on the service. A watcher then needs one query per instance.

## 5. What became heavy
Read:
- About 1.4 million lines of Python outside `tests/`, 10,398 test files. `gateway/*.py` 383 files (165 are `session*.py`), `agent/` 439, `hermes_cli/` 788. Desktop `electron/main.ts` 17,191 lines. Generated wire: 8,469 lines TS, 59,126 lines OpenRPC.
- Two catalogs: 127 methods on the new owner, 165 still on the old handler with "no owner decision" (`programmatic-integration.md:88-103`); 16 refused.
- The dashboard was "a second copy of Hermes beside the gateway" and needs a migration (`docker.md:256`). One-gateway-per-machine needs preflights and migrate commands (`multiplexing-gateway.md`, Overview).
- SQLite schema version 35, 3,200 lines of schema code (`H/persistence/sqlite/_schema_ddl.py:127`).
- Streaming into chat apps has four invariants "each from a live duplicate-final incident", plus two message guards that both must let approvals pass (`H/gateway/AGENTS.md:19-45`).
- Hard delegation timeouts were added, then removed because they killed busy children (`delegation.md:446`).
- The clone is shallow and has no changelog, so I did not count regressions.

Leave out (opinion): chat-platform adapters, TUI/desktop inside the service, voice, pets, billing, plugin host, profiles inside one process, a second protocol, a board engine, a browser in the base image.

## 6. pi
Read:
- Packages: `ai` (31.8k lines, providers), `agent` (2.6k: `agent-loop.ts`, `agent.ts`), `tui` (21k), `coding-agent` (82k: tools, sessions, modes), `mcp`, `schema`, `codemode`, `env` (tools on another machine), `durable` (37.8k, experimental), `chord` (93k: the app and server layer, `PI/chord/README.md`). There is **no package named server** in this clone.
- The core is small because it depends only on `ai` and `schema` (`PI/agent/package.json`) and takes everything as hooks: `streamFn`, `convertToLlm`, `beforeToolCall`, steering and follow-up queues (`PI/agent/src/agent.ts:115-137`). No permissions, sub-agents or plan mode (`pi/README.md:19,90`).
- Print: prompts in, result out, exit code (`PI/coding-agent/src/modes/print-mode.ts`). JSON: one-way JSONL events, deltas only (`PI/coding-agent/docs/json.md:72`).
- RPC: JSONL over stdin/stdout; commands with ids, responses, events, dialog requests (`docs/rpc.md:22-48`; `src/modes/rpc/rpc-types.ts`). "Accepted" is not "done": wait for `agent_settled` (`rpc.md:58-71`). `get_entries {since}` catches up (`docs/rpc-commands.md:689-706`). Dialogs may carry a timeout the agent resolves itself (`docs/rpc-extension-ui.md:7-10`). Closing stdin shuts it down (`rpc.md:91`): one driver, no reconnect.
- durable: state committed before shown, resumes after a crash, `maxTurns` per run (hosts must bound restarts themselves), one writer per storage, no cross-process lock (`PI/durable/README.md:127,515,1093`).

OpenBot, for foreign agents (read): each framework is its own image with `port`, `healthPath`, `runPath` in one JSON file (`OB/shared/harnesses.json`), speaks AG-UI over HTTP with a bearer token (`OB/docs/agent-frameworks.md:18-34`; `OB/docker-compose.yml:870-886`). The docs note AG-UI adapters that drop the role, and no way to say "call no tool" (`agent-frameworks.md:3-4,185`).

## 7. Copy, refuse, propose (opinion)
Copy: one owner per run and every client a viewer; client-chosen id on every input, with a receipt; sequence numbers plus "replay truncated, take a snapshot"; open questions returned on reconnect; "no one can answer" means refuse, not hang; hop count written by the runtime; block reasons as a closed list; types declared once and generated; `capabilities` for version skew.
Refuse: local files as state; in-memory replay, idempotency or loop counters; unlimited defaults; agent messages that land in a person's live conversation; a client as the courier between agents; two catalogs.

### Service and clients: HTTP + SSE, everything is a row
- `GET /.well-known/agent-card.json`: name, version, protocol version, capabilities.
- `POST /v1/tasks {id, context?, input, limits{steps, money, deadline}}` -> 202. Same id and same body returns the same task; same id, other body is 409.
- `GET /v1/tasks/:id` = snapshot with last `seq` and open asks. `GET /v1/tasks?state=&after=` = the fleet list.
- `GET /v1/tasks/:id/events?after=seq` (SSE; polling gives the same rows). Token deltas are best effort and unnumbered; the finished block is a row.
- `POST /v1/tasks/:id/messages` (steer), `POST /v1/tasks/:id/stop`.
- `GET /v1/asks?open` and `POST /v1/asks/:id` with the hash of the exact call. A late or second answer gets 409.
- States: `queued, working, waiting, done, failed, stopped`, plus per step `unknown`.
- Key scopes: `read`, `work`, `answer`. An agent key never has `answer`.
- CLI and print mode are thin clients of this. ACP, AG-UI and MCP are adapters over the same rows.

### Agent to agent: the same task, and less trust
- A calls B's `POST /v1/tasks`, ideally through an A2A face (our template already has `/api/agent`).
- Envelope written by A's runtime, never its model: `root, parent, depth, deadline, money_left`.
- B takes the minimum of that and its own limits. A reserves the money before calling and books B's reported cost after.
- B gets a written goal and attached files, not A's history. It returns result, artifacts, cost, and a reason when it did not finish.
- A waits as a row and the clock polls; a signed webhook may only wake it early.
- B's answer counts as a stranger's text. B's question goes to a person at B; A shows "waiting at B" with a link. A never says yes.
- Stop goes down the tree and is repeated until B confirms.

### Attack on this proposal
1. Limits across instances are only a request. A foreign B can ignore depth and money; A can only stop waiting. Only B's own caps protect B.
2. A cycle A->B->A survives if one hop drops the envelope. Depth helps only among our own instances; each instance also needs a cap on open tasks per caller.
3. Reserving money strands it when B is unreachable. A reservation needs an expiry, and then spend is unknown, not zero.
4. Polling is slow and costs money on serverless; Vercel needs a cron, and a deep tree adds one delay per level. Webhooks bring back an inbound address to protect.
5. SSE on Vercel ends with the function limit, so reconnect is the normal path and must be tested as such. With several replicas, deltas need LISTEN/NOTIFY, which transaction poolers break.
6. One watcher of N instances holds N keys that can approve. It is the best target we would build. Keep `answer` keys per person, short-lived, and off the agents' network.
7. "Question stays at B" means a person must log in at B. In a swarm of 20 that hurts. Forwarding asks up the tree is nicer and is exactly where approval bugs start; do not build it first.
8. A folder plus one image hides version skew: two instances, two protocol versions. The card needs a version and clients must refuse what they do not know.
9. Is this too big for "small, light, fast"? Cut to: tasks, events, asks, card. No board, no swarm helper, no scheduler UI. A factory is an ordinary agent whose tool is "start a task over there".
