# 3. Open-source assistants, teams and factories: what their code teaches

Checked 24 December 2026. **Verified** = read in the repo, docs, npm or GitHub API. **Claimed** = a vendor, post or article says so. **View** = mine.

## Recommendation

1. **Adopt none of these products as a base.** They are whole applications (2,000 to 65,000 files) with other stacks (Prisma, MongoDB, Python, SQLite, Electron). Copy their data shapes and rules into our templates. (View)
2. **Read in depth, in this order:** Rakazo (nearest: TypeScript, Postgres, multi-user, Apache-2.0), pi-durable (durable loop, MIT), OpenClaw (session log, memory files, approvals, trust model), Hermes (self-improvement, prompt cache, task board), Paperclip (budgets, task claims).
3. **One data model for all five levels**, added level by level (below). The load-bearing parts: append-only per-thread log, run with lease + fence + checkpoint, external effect with a unique idempotency key, usage row per model call.
4. **Level 4 = subagents plus a claimable task table**, not agents chatting. **Level 5 = level 4 plus sandbox, GitHub and a verification gate.** Make parallelism opt-in: it buys time, not quality, at a multiple of the tokens.
5. **Runner-up if we do not write our own loop:** pi-durable (no Postgres storage; we would write it) or eve (Node 24, Workflow world, one critical RCE last week). The library choice belongs to the loop researcher.

## Names, matched

| Dictated | Matched to | Certainty |
| --- | --- | --- |
| Muse from Meta | Closed product "Muse", launched 8 Sep 2026 ([announcement](https://x.com/AIatMeta/status/2097401493770956808), claimed). Not open source. | High |
| openmuse | [CopilotKit/OpenMuse](https://github.com/CopilotKit/openfuse), now renamed **OpenFuse**, unmaintained, merged into OpenBot. Other clones: [nanoMuse](https://github.com/nano-muse/nanoMuse) (GPL-3.0), [diggerhq/openmuse](https://github.com/diggerhq/openmuse) (no licence) | High |
| open dot / openduet | [CopilotKit/OpenDots](https://github.com/CopilotKit/OpenDots), [CopilotKit/OpenDuet](https://github.com/CopilotKit/OpenDuet). Both READMEs: no longer maintained, now "skins" of OpenBot | High |
| openBot | [CopilotKit/OpenBot](https://github.com/CopilotKit/OpenBot). A different [openbot-hub/openbot](https://github.com/openbot-hub/openbot) is bigger but PolyForm **Noncommercial** | Medium (which one) |
| n8n's Nod | [n8n-io/nod](https://github.com/n8n-io/nod) | High |
| Vercel eve | [vercel/eve](https://github.com/vercel/eve) | High |
| grok bot / gorkbot / Grok boy | xAI's closed [Grok Bot](https://docs.x.ai/grok-bot/overview) (August 2026). No notable open repo is named "gorkbot" | High |
| open maus bot | [milind-soni/OpenMausBot](https://github.com/milind-soni/OpenMausBot) | High |
| Rakazo | [elie222/rakazo](https://github.com/elie222/rakazo) | High |
| pi-mono, durable version | [earendil-works/pi](https://github.com/earendil-works/pi) (moved from badlogic/pi-mono), `packages/durable` | High |

## Comparison

Stars and last push from the GitHub API, 24 Dec. Advisories = published repo security advisories (first page of 100).

| Project | Stars | Licence (read) | Stack / needs | Last push | Level | Advisories | Worth to us |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [OpenClaw](https://github.com/openclaw/openclaw) | 397k | MIT | TS, SQLite (Postgres supported) | 24 Dec | 3-4 | 100+, 52 high | Session, memory, approvals |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) | 276k | MIT | Python, SQLite | 24 Dec | 3-4 | 4, 3 high | Learning loop, cache, board |
| [Orca](https://github.com/stablyai/orca) | 208k | MIT | TS desktop, runs coding CLIs | 24 Dec | 5 (operator tool) | not checked | Not read |
| [Open WebUI](https://github.com/open-webui/open-webui) | 162k | Own licence: branding must stay above 50 users | Svelte + Python | 24 Dec | 1-2 | 100+, 36 since Oct | Negative lessons |
| [pi](https://github.com/earendil-works/pi) | 129k | MIT | TS; durable: SQLite, JSONL, memory, Durable Objects | 23 Dec | 2-3 (library) | not checked | Durable loop |
| [Paperclip](https://github.com/paperclipai/paperclip) | 124k | MIT | TS, Postgres/Drizzle | 24 Dec | 4-5 | 12, 5 critical | Budgets, claims |
| [OpenHands](https://github.com/OpenHands/OpenHands) | 96k | MIT (API; open-core dirs not checked) | TS/Python | 24 Dec | 5 | 1 | Not read |
| [LobeHub](https://github.com/lobehub/lobehub) | 87k | Apache + commercial limits | TS | 24 Dec | 1-4 | 15, 3 critical | Licence rules it out for copying |
| [Multica](https://github.com/multica-ai/multica) | 62k | non-standard (not read) | Go | 24 Dec | 5 | not checked | Not read |
| [LibreChat](https://github.com/LibreChat-AI/LibreChat) | 49k | MIT | TS, **MongoDB** | 24 Dec | 1-3 | 82, 4 crit, 53 since Oct | Negative lessons |
| [Onyx](https://github.com/onyx-dot-app/onyx) | 34k | MIT + Enterprise `ee/` | Python + TS | 24 Dec | 1-2 (RAG) | 5, 2 critical | RAG reference (not read) |
| [OpenMausBot](https://github.com/milind-soni/OpenMausBot) | 33k | Apache-2.0 | TS desktop, drives Claude/Codex CLIs | 24 Dec | 4 | 0 | Team map UI |
| [Gas Town](https://github.com/gastownhall/gastown) | 19k | MIT | Go, tmux, Dolt/beads | 18 Dec | 5 | 0 | Ideas only; successor is Gas City |
| [vercel/chatbot](https://github.com/vercel/chatbot) | 21k | Apache-2.0 | Next, AI Gateway, Auth.js, Neon, Blob, Tailwind | 3 Nov | 1 | not checked | UI flows only |
| [OpenBot](https://github.com/CopilotKit/OpenBot) | 17k | MIT (hosted/business tier sold) | TS, AG-UI, Docker/K8s | 23 Dec | 3-4 | 0 | AG-UI "bring your agent" |
| [Rakazo](https://github.com/elie222/rakazo) | 12k | Apache-2.0 (hosted tier sold) | TS, Postgres/Prisma, Docker | 24 Dec | 3-4 | 0 | Best data model |
| [n8n Nod](https://github.com/n8n-io/nod) | 8k | Apache-2.0 | Node 24, Fastify, Postgres, pg-boss, Pi | 24 Dec | 3 | 0 (3 months old) | Closest "one server + Postgres" shape |
| [eve](https://github.com/vercel/eve) | 6k | Apache-2.0 | npm 1.27.0, Node >=24, 4 direct deps, 21 MB | 24 Dec | 2-5 (framework) | 1 critical | Board, self-improvement gates |
| [open-agents](https://github.com/vercel-labs/open-agents) | 6k | MIT | retired | 2 Dec | 5 | n/a | Points to eve templates |

Zero advisories on a young project means unaudited, not safe.

## The codebases

### Rakazo ([schema.prisma](https://github.com/elie222/rakazo/blob/main/packages/db/prisma/schema.prisma), 4,365 lines). Verified
- **Log:** `Thread` holds `nextMessageSeq`, `nextEventSeq`, `historyCompactionSummary` + `historyCompactedUpToSeq` (compaction never rewrites messages). `Message` unique on (thread, seq) and (thread, clientNonce). `Event` is a separate per-thread sequence for the UI stream.
- **Loop:** `Task` -> `Run` (status, trigger, `checkpoint`, `leaseOwner`, `leaseFence`, `leaseExpiresAt`, `wakeAt`, `retryOfRunId`, `delegatedFromRunId`) -> `Attempt`. `SteeringMessage` queues user input into a live run.
- **Side effects:** `ExternalEffect` (kind, unique `idempotencyKey`, request, result, review decision and reason).
- **Approvals:** `ActionApprovalRule` (effect, match kind, value) plus a model "auto review" that sees only the owner's own words and judges whether a new URL would leak private data ([prompt](https://github.com/elie222/rakazo/blob/main/packages/adapters/src/approvals/auto-review.prompt.ts)). A good pattern against exfiltration, but still a model judgement.
- **Memory:** `MemoryDocument` (scope, path, content, revision) + `MemoryRevision` with source run; `MemorySuggestion` is reviewed by a person before it is written.
- **Skills:** rows (`AgentSkill`: name, description, content, files); `TaughtSkill` records a browser session into a playbook.
- **Schedules:** `Routine` (crons, timezone, webhook/GitHub/email triggers, `nextRunAt`, `accountFailures`, `failurePaused`, `endsAt`). Auto-pause on failure is worth copying.
- **Teams:** bot has `parentBotId` and `spawnKey`; group chats with @mentions; a `Board`/`Ticket` table. **Screen:** messenger with a live "computer" you can take over.
- **Usage:** `UsageRecord` per call with cache read/write/reasoning tokens, `pricingVersion`, `parentRunId`; `SpendingLimit` per user.
- **Sandbox:** [infra/sandboxes](https://github.com/elie222/rakazo/tree/main/infra/sandboxes) (computer, desktop, protected browser, supervisor), Docker or cloud; `ComputerExecutionLease` with a fence.
- **Cost of copying:** large (also SCIM, billing, phone lines, meetings).

### pi-durable ([spec.md](https://github.com/earendil-works/pi/blob/main/packages/durable/docs/spec.md)). Verified
npm 1.11.0, MIT, 8 direct deps, 5 MB unpacked, Node >=22.19. README: **"Experimental. The API changes without notice."** Bun not verified.
- Records: conversation (with fork parent), immutable **entry**, typed **document** (live state, inbox, usage, agent config), **task** (checkpointed state machine with owner), **submission** (input with `requestId` for deduplication).
- "Effect sandwich": commit intent, do the external effect, commit outcome. Reopening in an intent phase means it **may have happened**; the handler must retry safely, poll, or record interruption. This is the rule to write into our own loop.
- Nothing is shown before it is committed.
- **Prompt cache:** the system prompt is named sections; a change appends a `system` entry that patches sections and adds/removes tools. The earlier prefix is not rewritten. Compaction and context edits are entries too.
- Subagents are conversations owned by a task, so abort cascades.
- Storage: **no Postgres backend** in the package. ([README](https://github.com/earendil-works/pi/tree/main/packages/durable), [Cloudflare example](https://github.com/earendil-works/pi-durable-cloudflare).) Vercel's [durable-harness](https://vercel.com/blog/making-every-harness-durable) and AI SDK [HarnessAgent](https://ai-sdk.dev/docs/ai-sdk-harnesses/harness-agent) offer a Postgres "World" (claimed, not read).

### OpenClaw ([agent schema](https://github.com/openclaw/openclaw/blob/main/src/state/openclaw-agent-schema.sql), [state schema](https://github.com/openclaw/openclaw/blob/main/src/state/openclaw-state-schema.sql)). Verified
- **Log:** `transcript_events(session_id, seq, event_json | event_zstd)`; old parts archived and compressed; FTS table beside it.
- **Memory:** Markdown is the truth (`MEMORY.md` kept short, `USER.md`, daily notes); the database is only a rebuildable search index (chunks, embeddings, provenance). "Memory does not enforce policy" ([docs](https://docs.openclaw.ai/concepts/memory)).
- **Team:** subagents start without the chat history, cannot message channels, and report back; depth and spawn limits; `subagent_runs`, `session_inbox`. Screen: a side panel with each helper's read-only transcript and Stop.
- **Approvals:** `operator_approvals` + standing grants; host policy and config policy, the stricter wins; no approval UI means **deny**; an agent can never approve itself.
- **Trust:** one trust boundary per gateway; roles are "guardrails, not isolation" ([trust model](https://docs.openclaw.ai/gateway/security/trust-model)). **Not multi-tenant.**
- **Scheduling:** `cron_jobs`, `cron_run_receipts`. **Heartbeat has been removed**: periodic check-ins became ordinary cron jobs ([migration](https://docs.openclaw.ai/gateway/heartbeat)). Do not build a separate heartbeat.
- **Failures:** 52 high advisories, mostly approval and sandbox bypasses on side paths (reactions, node commands, delegation, MCP config). Skill marketplace poisoning: 341 of 2,857 ClawHub skills flagged malicious (Koi, via [press](https://www.esecurityplanet.com/threats/hundreds-of-malicious-skills-found-in-openclaws-clawhub), claimed; see also [Unit 42](https://unit42.paloaltonetworks.com/openclaw-ai-supply-chain-risk/)). Tens of thousands of exposed instances (claimed). Operations: [SQLite WAL growing to gigabytes](https://github.com/openclaw/openclaw/issues/143524).

### Hermes Agent. Verified unless noted
- **Cache:** memory files enter the system prompt as a **frozen snapshot** at session start; later writes hit disk only ([memory_tool.py](https://github.com/NousResearch/hermes-agent/blob/main/tools/memory_tool.py)). Hard size caps: 2,200 characters for agent notes, 1,375 for the user profile. Four Anthropic cache breakpoints ([prompt_caching.py](https://github.com/NousResearch/hermes-agent/blob/main/agent/prompt_caching.py)).
- **Self-improvement:** after a turn, a forked agent replays the conversation and decides whether to save memory or a skill ([background_review.py](https://github.com/NousResearch/hermes-agent/blob/main/agent/background_review.py)); it uses the same model, so it costs extra calls. A [curator](https://github.com/NousResearch/hermes-agent/blob/main/agent/curator.py) prunes skills when idle: never deletes, only archives; consolidation is off by default.
- **Skills guard:** regex scan of external skills; the file itself states a known gap ([skills_guard.py](https://github.com/NousResearch/hermes-agent/blob/main/tools/skills_guard.py)).
- **Team:** `delegate_task` tool, plus a kanban table ([kanban_db.py](https://github.com/NousResearch/hermes-agent/blob/main/hermes_cli/kanban_db.py)): `claim_lock`, `claim_expires`, `idempotency_key`, `consecutive_failures` circuit breaker, `max_runtime_seconds`, `last_heartbeat_at`, per-task model and skills, tenant column.
- **Failures:** [chat users could run host shell commands via /goal](https://github.com/NousResearch/hermes-agent/security/advisories) (2 Dec, high). Parents never resuming after child work: [#139135](https://github.com/NousResearch/hermes-agent/issues/139135), [#142461](https://github.com/NousResearch/hermes-agent/issues/142461).

### Paperclip ([schema](https://github.com/paperclipai/paperclip/tree/master/packages/db/src/schema)). Verified
- Issues are the unit of work and of agent communication: assignee, atomic checkout (`claimEpoch`, `claimLeaseExpiresAt`), parent/goal, `requestDepth`, review policy. `agent_wakeup_requests` coalesces wakes (`coalescedCount`, `idempotencyKey`).
- `budget_policies` (scope, window kind, amount, warn %, **hard stop**, `reservationCents`, **unpriced usage blocks by default**); `cost_events` with idempotency key; `approvals` table.
- Screen: company/org chart with an issue board and inbox.
- **Failures:** 5 critical advisories: cross-tenant key minting (IDOR), DNS-rebinding RCE on local instances, [malicious skills exfiltrating data](https://github.com/paperclipai/paperclip/security/advisories). Cost: [timeouts retried 3x re-burn the budget](https://github.com/paperclipai/paperclip/issues/14780), [stuck receipts block budget resume](https://github.com/paperclipai/paperclip/issues/15649). ~100 tables: much of it is unneeded for us.

### eve, Nod, and short notes
- **eve:** directory-convention agent (instructions, tools, skills, subagents, schedules). [Critical unauthenticated RCE](https://github.com/vercel/eve/security/advisories/GHSA-jhmh-wq24-gp3p) in self-hosted `eve start` with the default local Workflow world, versions 0.7.0 to <0.83.0, published 18 Dec. [@eve/board](https://github.com/vercel/eve/tree/main/packages/eve-board): watches, claim-before-work, `no_reply` tool, HITL cards (a Vercel product). [@eve/self-improvement](https://github.com/vercel/eve/tree/main/packages/eve-self-improvement): a change qualifies only with **>=20 real samples per cohort**, no regression in quality, corrections, failures, p95 latency not up more than 5%, cost savings alone never qualify; candidate sandboxes have no publish authority. This is the only honest self-improvement gate I saw.
- **Nod:** README: "Policy lives in the server, not the prompt"; web and app results reach the model marked as data; keys never enter the sandbox; a vault types passwords straight into the site; monthly spend limit. Postgres + pg-boss. Telemetry on by default; app connections via Composio hosted by n8n.
- **CopilotKit:** three separate clone apps were collapsed into one server with skins within months. Lesson: **one engine, presets for persona/skills/UI**, not one template per product lookalike.
- **Gas Town:** roles (mayor, workers, patrols), work as git-backed "beads", merge queue ("refinery"), tmux. Its cost and orphaned-task problems ([#4958](https://github.com/gastownhall/gastown/issues/4958)) come from many always-on patrol agents. Development moved to Gas City.
- **Grok Bot** (closed): one computer per **account**, shared by all bots; xAI says separate bots are not a security boundary.

## Is a team worth it?

All claimed, small samples:
- [Vals AI](https://x.com/ValsAI/status/2127510004647538699): teams of 4 reached the same score, 20% faster, **3x the tokens**.
- [DeepSeek super-agent](https://x.com/DeepSeekHarness/status/2116857257245987236), own synthetic test: router + isolated workers cut p95 from 29.5 to 15.7 min; cache-read tokens 23.2M vs 6.1M (about 4x).
- [One leaderboard](https://x.com/ibragim_bad/status/2117662415965798757): strong model alone 81% at $1.20; same model directing a cheap coder 67% at $1.29.

## Data model and recurring parts in the good ones

| Table | Key fields | From level |
| --- | --- | --- |
| thread | owner, next_seq, summary, compacted_up_to_seq, parent thread | 1 |
| message / entry | (thread, seq) unique, client nonce unique, blocks JSON, append-only | 1 |
| usage_event | run, user, provider, model, input/output/cache read/cache write/reasoning, cost, price version | 1 |
| limit_policy | scope, window, amount, hard stop, unpriced = block | 1 |
| run | status, trigger, lease owner + fence + expiry, checkpoint, wake_at, parent run | 2 |
| external_effect | unique idempotency key, intent before call, result, decision | 2 |
| approval / approval_rule | who, what, match, expiry; no approver = deny | 2 |
| artifact | versioned | 2 |
| memory_doc + revision + suggestion | scope, path, source run, human review | 3 |
| skill | name, description in prompt, body on demand, source, archived | 3 |
| routine | cron, timezone, next_run_at, failures, paused_at, ends_at | 3 |
| task | parent, assignee, claim + lease, depth, failure count, max runtime, budget | 4 |
| repo / workspace / check_result | branch, sandbox lease, gate verdict | 5 |

Recurring good parts: fenced leases; intent-before-effect; policy enforced by the server; frozen prompt prefix with appended changes; memory bounded in size and reversible; archive instead of delete; subagents with fresh context, reduced tools and no outward channel; depth, spawn and concurrency limits; circuit breakers. Communication: a **tool call** (delegate) and a **task table** cover nearly everything; free agent-to-agent chat appears mainly as a product feature, with a shared thread as transport.

## Mistakes that recur, and features to distrust

| Mistake | Seen in | Level |
| --- | --- | --- |
| Model-written HTML/previews/citations rendered in the app's origin, giving session theft | Open WebUI (several in Sep-Dec, one critical), LibreChat XSS via imports and MCP UI, LobeHub XSS to RCE | 1-2 |
| Object ids trusted across users or tenants | LibreChat, Paperclip, Onyx MCP OAuth tokens, Open WebUI | 1-4 |
| Approval checked on the main path, skipped on a side path | OpenClaw, Hermes | 2-4 |
| Unauthenticated or localhost-trusting control endpoint | eve, Paperclip, OpenClaw exposed instances | 2-5 |
| Third-party skills/plugins installed with full rights | ClawHub, Paperclip | 3-5 |
| Retries and periodic agents spending without a ceiling | Paperclip, Gas Town; Grok Bot weekly limit | 3-5 |
| Parent stuck waiting for a lost child | Hermes, Paperclip | 4-5 |

**Sounds good, leave out at first** (view; I found no usage data, so "unused" cannot be proven):
- A skill marketplace: the clearest harm on this list. Ship local, reviewed skills.
- Unreviewed self-written memory and skills: offer suggestions to the person; never let a fork write silently by default.
- Heartbeats: use routines.
- Org charts, avatars, canvas "offices": presentation, not capability. A list of runs, a task board and a transcript side panel suffice.
- Free-form bot group chats: loops and cost; keep it to tool calls and tasks.
- A full desktop VM per agent: heavy for level 1-3 self-hosting; only levels 4-5 need it, behind one adapter.
- Voice calls, phone lines, meetings, billing: large surface, out of scope.

## Not verified
- Orca, Multica, OpenHands, Onyx, LobeHub, nanoMuse, suparagent: metadata only, code not read.
- No project was run. Bun and Vercel support not tested for any.
- Sizes of these libraries inside our bundle; all are server-side.
- ClawHub and exposed-instance numbers come from security press.
- Whether a fix exists for every advisory listed.
- Advisory counts are what GitHub publishes per repo; projects differ greatly in disclosure habits, so they are not a safety ranking.
