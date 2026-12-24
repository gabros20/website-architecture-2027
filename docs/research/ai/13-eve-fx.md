# A headless agent service: what eve, fx and durable-harness teach (read 24 Dec 2026, nothing installed or run)

Paths: `E/` = refs/eve, `F/` = refs/fx, `D/` = refs/durable-harness. Sections 1-5 are READ. Section 6 is OPINION.

## 1. eve: what an agent is

- A directory. `agent/instructions.md` (text) is required at the root; `agent.ts` (code: model, limits, world) is optional (E/docs/reference/agent-files.md:10, 52).
- Optional folders: tools, channels, connections, extensions, hooks, skills, lib, memory, sandbox, schedules, subagents, instrumentation; evals sit beside `agent/` (agent-files.md:12-30). The path is the name (agent-files.md:32-43).
- Text or code: instructions `.md`/`.ts`, skills `.md` or module, schedules `.md` with `cron` or module. Tools and hooks are code only (agent-files.md:52-64).
- Found by walking the files (E/packages/eve/src/discover/discover-agent.ts; `*.test.*` ignored, agent-files.md:67-81). `eve build`/`dev` compile into `.eve/` (inspectable) and `.output/` (Nitro Node server) (E/packages/eve/README.md:50, 83; docs/guides/deployment/self-hosting/index.md, "Build and start"). `eve info` shows what was found (agent-files.md:118).
- `eve init` writes `agent/{agent.ts,instructions.md,channels/eve.ts}` (E/packages/eve/src/setup/scaffold/create/project.ts:72-81), plus package.json, tsconfig.json, ignore files, AGENTS.md; installs, runs git init, opens the terminal UI (docs/getting-started.mdx:25, 43). `dev` reloads on change (getting-started.mdx:53). `build` + `start` = a Node service. `deploy` = Vercel only (reference/cli/index.md:26).
- Smallest useful agent: `package.json` with eve, and `agent/instructions.md` (getting-started.mdx:78; agent-files.md:10). The default model then needs a Vercel AI Gateway key.
- Time to running: I found no number in docs. Not measured. Needs Node 24+ and a model login (getting-started.mdx:9-10).
- Weight: 4 direct dependencies incl. nitro and rolldown, plus peers such as `ai` (E/packages/eve/package.json:846); about 370k lines of non-test TypeScript in packages/eve/src (my count). Version 1.27.0. Runs on the Workflow SDK (docs/guides/deployment/workflow-worlds.md:6).

## 2. eve: the HTTP protocol

All under `/eve/v1` (E/docs/channels/eve.mdx:30-48). "auth" = the channel's auth list; "member" = the caller created the session or was named at creation.

| Address | Guard | Does |
| --- | --- | --- |
| GET,HEAD /health | public | alive |
| GET /info | auth + operator | instructions, tools, paths |
| POST /session | auth | create, optionally with a first message; 202 + sessionId |
| POST /session/:id | auth + member | follow-up `message` or `answers`; empty body = prewarm |
| POST /session/:id/{cancel,compact,clear,end,reset} | auth + member | controls |
| GET /session/:id/stream | auth + member | NDJSON events |
| GET /session/:id/descendants/stream | auth + member | a child's events |
| GET /session/:pid/subagents/:callId/:childId/stream | auth + member | parent proxies a remote child |
| GET /session/:id/stubs | auth + member + flag | test stubs |
| POST /callback/:token | token in path only | a remote child reports back |
| GET,POST /connections/:name/callback/... | token in path (old form: 410) | OAuth return |
| any /.well-known/workflow/v1/webhook/:token | token in path | resume a waiting tool |

- There is no "list sessions" and no "get one session's state" route in this table. A client folds the stream itself (concepts/sessions-runs-and-streaming.md:71-75).
- Events: NDJSON, stream version 27. One stored line holds every fact of one state change, so readers never see half of it; text deltas are separate "progress" lines; heartbeat, lease-ended, ended records (sessions-runs-and-streaming.md:51-65). Families: session, delivery, turn, model, content, call, task, interaction, response, child, context, usage, data (_parts/sessions-runs-and-streaming/stream-facts-and-output.md:5-19). Compatibility rules are written down (same file, 46-60).
- Cursor: `?startIndex=<line>` (negative = from the end), `follow=false` for catch-up, tail index in a header; event id = (session, line, index) (controls-and-rewind.md:76-101; sessions-runs-and-streaming.md:96-108).
- Retries: `operationId` makes session creation happen once, `idempotencyKey` a follow-up once (channels/_parts/eve/session-routes.mdx:9, 31). Unknown body fields are 400 (session-routes.mdx:3).
- Approval: event `interaction.opened`, answer `{"answers":[{"interactionId","optionId"}]}`; several stand until the batch is decided; a late yes never authorizes the old call (controls-and-rewind.md:13-17, 29-31). 
- Steering: a message joins the running turn by default, only from that turn's caller; `turnPolicy: queue` waits. Steering can push running tool work to the background or cancel an open question (controls-and-rewind.md:19-23).
- Cancel: asynchronous, `turnId` guards against killing a newer turn, confirmed by `turn.settled cancelled` (controls-and-rewind.md:39-48).
- Who uses it: terminal UI, web hook `useEveAgent`, curl, the TS client (channels/eve.mdx:11; eve/client in src/cli/dev/remote-print.ts:1). ACP for editors wraps a local or remote agent (reference/cli/index.md:20). Slack and other chat channels do NOT use HTTP: each is a channel file that calls the runtime in process with `from(address).send` (channels/custom.mdx, "Define a channel"). Other agents: remote subagent on the same routes, or A2A `POST /eve/v1/a2a` plus agent card (channels/a2a.mdx:25-30), or MCP with four tools start/get/update/cancel (channels/mcp.mdx, "Invoke the agent").
- Identity: an ordered list of auth functions; each accepts, skips or rejects; fail closed (guides/auth-and-route-protection.md:31 and "ordered auth walk"). Built in: localDev, vercelOidc, none, httpBasic, JWT HMAC/ECDSA, OIDC, your own. Principal types user, service, runtime.
- Service tokens: eve issues none. Between agents you send Vercel OIDC, or a bearer/JWT you provide (guides/remote-agents.md:40-67; subagents/index.mdx:83-96). Passing the end user on needs `forwardPrincipal` on the caller and `trustedForwarders` on the receiver (_parts/.../forwarded-identity-and-tool-auth.md:1-21).

## 3. eve: how many, and working together

- One deployment: one root agent, or a workspace of several that share package, dependencies and deployment (concepts/project-structure.mdx:8-13, 55). Self-hosted, each member is built and run separately (project-structure.mdx:67).
- Sessions and people: I found no cap. A session has members; non-members get "not found" (channels/eve.mdx:84-90). Postgres world: any number of replicas, 50 jobs at once per process (workflow-worlds.md:13, 79). Local world: one process. After an eve version upgrade, old sessions cannot continue without deployment routing (workflow-worlds.md:12-13).
- Local subagents: a folder under `subagents/` with its own `agent.ts` + description; the parent sees it as a tool `{message, taskId?}`; it gets nothing of the parent's history, tools, files or state (subagents/index.mdx:32-48, 132-151). The built-in `agent` tool is the exception: a copy that shares the root's sandbox, so files are shared (index.mdx:189-193). Runs as a task; results return to the parent; approvals surface on the parent (index.mdx:41, 171); max depth "any" (index.mdx:48).
- Remote subagents: `defineRemoteAgent({url, description, auth})`, same tool shape (remote-agents.md:11-38). Parent POSTs /session with a callback URL; the remote calls back; the callback's random token is its only credential; private addresses are refused (_parts/remote-agents/dispatch-and-callbacks.md:5-13). Cancel uses the cancel route, best effort (same, 32-34). Version handshake between parent and remote (36-47).
- Cost: child usage is added to the parent's when replies arrive; some is never counted (cancelled work); remote agents run under their own limits (_parts/agent-config/runtime-limits-and-caching.md:209-230). Limits are checked before a model call, the crossing call finishes (runtime-limits-and-caching.md:181-186).
- Shared context: none, only the message. Shared files: only the root copy. Shared memory: provider slots with a `scope` (person, Slack channel, tenant); subagents declare their own slots (memory/index.mdx, "Scope"; the namespace includes agent and deployment).

## 4. fx: small, fast, embeddable

- One native Zig binary, no runtime to install (F/README.md:16), "no third-party code dependencies" as a rule (F/RULES.md R6.1).
- Size: release ceilings 8.75 MiB macOS arm64, 9.0 Linux arm64, 11.5 Linux x86_64, profile-optimized builds (F/AGENTS.md:246). An old release note says 5.97 MiB (F/CHANGELOG.md:493).
- Start: a CI BUDGET, not a measurement: mean wall time at most 2 ms on Linux, hyperfine, 100 runs, 10 warmups, for `fx`, `help`, `status --json`, `sessions --json`, without a terminal and without a model (F/benchmarks/check_budgets.py:11; startup.sh:37-38, 100-145). Rule: no network or blocking disk work before first paint (RULES.md R2.2).
- Memory: no committed idle-RSS number found. Release notes: 21 MiB instead of 145 MiB after 100 file reads on macOS (CHANGELOG.md:15); peak 646 MB in a 600-step turn (CHANGELOG.md:114). Harnesses exist for Linux RSS (benchmarks/agent-capacity.md, long-turn-memory.md). Method of the release-note numbers is not stated.
- Core: agent loop, sessions, permissions, MCP, skills (README source layout). Left out: daemon, telemetry, runtime downloads, third-party code (R4.7, R6.1, R6.3 "No daemon... for a need that does not exist yet"). In libfx the built-in shell and file tools stay off; you bring tools (F/sdk/README.md, "Security").
- Embed: `fx ask [--json]`; `fx acp` over stdio; libfx (Node addon or Wasm): Agent (config) → Session (conversation) → Turn; store is memory, local files, Vercel, or a Workflow World such as Postgres (sdk/README.md:34-44, 115-131, 228-245).
- libfx contract worth noting: prompt stored before `accepted`; `messageId` makes retries safe; NDJSON with cursor; steer/cancel; a tool MUST say `idempotent`, a non-idempotent call is never rerun; `executionId` as the service's idempotency key; "libfx doesn't know who is calling", your app checks (sdk/README.md:56-61, 85-107, 141, 222-224).
- "Unix like" in practice: output in terminal scrollback (README.md:16, 31); prompt as args or stdin, result on stdout, diagnostics on stderr, nonzero exit (README.md:107); usage error exits 2, no terminal = never wait for a prompt (RULES.md R5.2); `fx ask` cannot show an approval and refuses it (src/core/cli/cli_ask.zig:3068); your own login shell for commands.
- Several fx together: a `subagent` tool (start with instructions/message/model, wait, status, stop, close, approve, deny; src/tools/agent/subagent.zig:33-41), up to 256 children (src/core/subagent/child_state.zig:25), never more authority than the session (R4.3). Experimental "intercom": only DISCOVERY of other chats on the same computer and profile (src/core/intercom/intercom.zig:1-19). Several clients on one session (who answers a permission first wins, anyone may stop) is a DRAFT spec, not implemented (src/protocol/spec/sh-fx.md:3, 251-259).

## 5. durable-harness

- Wraps Pi, OpenCode, fx, Claude Code, Codex as durable agents on a Workflow World; one session = one workflow run whose log holds everything (D/README.md:11-17). Experimental 0.0.x.
- Host side: `start`, `send(id, text, prompt|followUp|steer, {identity})`, `drive`, `withdraw`, a queue `handler` (packages/harness-world/src/sessions.ts:134-176).
- Harness side: `{ name, drive(ctx) }`: "drive the session from ctx.state() until idle; everything that must survive goes through ctx.effect; memory is disposable" (harness-world/src/types.ts:423-445). `ctx` gives `effect(key, {replay}, fn)`, `pending()`, `refresh()`, `live(event)`, `signal`, `deadline`, `fence()`, `halt()` (types.ts:197-330). Replay is `safe` or `never` (types.ts:19). Inbox kinds prompt, followUp, steer, withdraw (types.ts:21).
- Foreign CLIs run as a child process: native records mirrored into the log, one normalized transcript, a proxy adds the model key so the child never holds it, a recovery note after a crash (packages/harness-process/README.md, table). Claude Code and Codex only inside a sandbox (D/README.md, "Harnesses").
- Steering differs per harness and the host has to document it (D/README.md:112-118). libfx no longer needs the wrapper (packages/harness-fx/README.md, top).

## 6. Opinion: our service

### Copy
1. A folder is the agent; the path is the name; a new agent needs one text file.
2. One small session API that web, CLI, phone and other agents all use; chat platforms are adapters inside.
3. One stored event = one state change, numbered; `?after=` resumes anywhere. Written compatibility rules.
4. Idempotency keys on create, message and answer. Unknown fields are an error. Cancel names the turn.
5. From fx/libfx: every tool declares whether it may run twice; never ask a question nobody can see; exit codes and stdout/stderr discipline in the CLI; budgets that fail the check (size, start, idle memory).
6. From durable-harness: the model key never enters a child or sandbox.

### Refuse
- A compiler, bundler, generated server and workflow engine under us. We already have steps in Postgres and leases; keep them.
- Sessions that die on upgrade. Our rows must stay readable by the next version (fx R3.5).
- 13 event families and ~15 routes (compact, clear, reset, stubs, prewarm, descendants). Chat channels, code mode, self-modification, extensions.
- Unauthenticated path-token callbacks as the normal way to get a child's result.
- Counting a child's money after it was spent. Ours reserves first (`hold`/`settle`, templates/7-ai-agents/AGENTS.md "The conversation" 3).

### Smallest folder
```
triage/
  agent.md      # front matter: model, money per session and per day, tools allowed, then the instructions
  tools/*.ts    # optional: our tool({about,risk,gives,sends,repeatable,input,run})
  skills/*/SKILL.md   # optional
```
`docker run -e DATABASE_URL -e MODEL_KEY -e API_KEY -v ./triage:/agent image`. No package.json for a text-only agent. No build step: Bun imports the TS tools at start. Anything wrong in the folder stops the start with one clear line. MCP services go in front matter later.

### Addresses
```
GET  /health                      public
GET  /v1/agent                    name, description, version (folder hash), tools with risk
POST /v1/sessions                 {text?, key?, limit?, for?}            -> 202 {id}
GET  /v1/sessions                 mine, newest first, ?status=waiting
GET  /v1/sessions/:id             {status, turn, waiting:[...], spent, limit, result, lastSeq}
POST /v1/sessions/:id/messages    {text, key, when:"now"|"after"}
POST /v1/sessions/:id/answers     {callId, hash, allow|text, key}
POST /v1/sessions/:id/stop        {turn?}
GET  /v1/sessions/:id/events      ?after=seq&follow=1   (NDJSON)
GET  /v1/sessions/:id/files/:name what the session made
DELETE /v1/sessions/:id
```
Eleven. The two eve lacks (list, state) make a phone or a script trivial: no folding needed.

### Client contract
- Bearer key per caller, stored hashed: name, kind (person, service, agent), allowed verbs, daily money. A session belongs to its creator; others get 404. Approving is its own right: an agent key may start and read but never approve unless granted.
- Events (about eight): message, text.delta, call, call.result, asked, answered, usage, status. Each stored line has `seq`. Clients ignore unknown types and fields. Deltas carry no seq and may be lost on reconnect; the full message follows.
- Status is one word: idle, running, waiting, stopped, failed. `waiting` says what for (approval, question, money, child).
- An agent calling an agent is an ordinary client: create with `key` = parent call id (so a retry never starts twice) and `limit` = money the parent has reserved; it polls state or follows events; stop on parent stop. No callback address, so a parent behind NAT works. Text from the child counts as strangers' text; `strangers`/`private` marks travel with the task, as in our Teams rules.
- A CLI: `agent ask "..." --json`, prompt from stdin, result on stdout, progress on stderr, exit 0 done, 2 usage, 3 waiting for a person, 1 failed.

### Attack on this proposal
- "Text-only folder" is light only until the first tool. TS tools run inside the server with its secrets; a mounted folder is remote code by whoever can write it. Say so; bake the folder into the image for production.
- No build step means a broken tool shows at start, not before. Needs `agent check` in the image.
- A folder changed under a waiting approval could run different code after the yes. Bind the answer to (tool, input, folder version); if the version differs, ask again. Instructions stay as the session began.
- One agent per process: 20 agents = 20 containers and 20 connection pools. So one database must serve many agents (an `agent` column or one schema each) from day one. Decide before the tables.
- API keys do not identify the person behind a web app or bot. `for:` (end user) is eve's forwarded identity again, with its trust rules. If left out, memory and "my sessions" are per key. This is the hardest open design point.
- Polling children is simple but costs queries with 100 helpers; a callback or Postgres NOTIFY may be needed. Measure first.
- Swarms and research need shared files and results, not only text. `files/:name` moves artifacts; there is no shared workspace and no shared memory. Composition stays the orchestrator's job; say it openly.
- Vercel: no resident clock, request time limits, followed streams get cut. Needs cron + lease-ended + reconnect (we have the cron). Two targets double the test work.
- "One image" does not include the sandbox: running code needs a Docker runner or a hosted one.
- "Small, light, fast" is unproven. Set and check numbers: image size, idle memory, `docker run` to first /health, per-session memory. None of eve's or fx's figures can be borrowed: eve publishes none here, fx's are for a terminal binary.
- A2A and MCP are missing. Other people's agents will expect them; add them as adapters over the same routes, not as the core.
- What we lose against eve: chat channels, frontends, evals, connections with OAuth, dynamic tools, nested streams.
