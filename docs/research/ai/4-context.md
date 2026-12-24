# Context, caching, memory and learning

Checked 24 December 2026. Marks: **[V]** read in official docs, source or registry; **[C]** claimed by a vendor or third party; **[M]** my view.

## 1. Recommendation [M]

1. **Append-only message log in Postgres is the source of truth.** Store provider-native content blocks as `jsonb`, unchanged (thinking, tool calls, signatures). Never edit what was sent. History changes only at a compaction boundary.
2. **One named place, the request builder**, holds the part order and each provider's cache and injection rules.
3. **Compaction:** provider compaction where it exists (Anthropic, OpenAI), own summary elsewhere, in a background job.
4. **Long-term memory is a plain Postgres table** (full-text plus pgvector), with provenance and approval. No memory product by default. Runner-up: Hindsight as an optional service; second, Mem0.
5. **Observational memory is a small module of our own, from level 3.** Runner-up: `@mastra/memory`.
6. **Learning = feedback, approved corrections, reviewed skills, offline prompt optimisation.** No RL or fine-tuning in the template; only record the data.

### Order of a request (stable to volatile)

| # | Part | When it may change | Cache mark |
| --- | --- | --- | --- |
| 0 | Model, effort/thinking level, output format | Fixed per conversation; a model switch starts a new branch | none |
| 1 | Tools: small non-deferred set, stable order, plus tool search | Never inside a conversation. MCP and connector tools arrive deferred, appended | |
| 2 | System prompt: static per agent version. No date, user or time. Saved with the conversation, so a release does not change running threads | Never | breakpoint |
| 3 | User context snapshot (profile, core memory), frozen at conversation start, in the first user turn or a tool result | Next conversation or compaction | breakpoint |
| 4 | Compaction block or observation log | Only at a compaction boundary | |
| 5 | History word for word; large files and tool outputs as references with a read tool | Append only | automatic/top-level |
| 6 | New user turn | Append | |
| 7 | Retrieved documents and memories as tool result (tool pair) or delimited text; date or state only when changed. Stored with the turn | Append | |
| 8 | Operator reminder: mid-conversation system or developer message where allowed, else a text block in the user turn | Append | |

Send OpenRouter `session_id` = conversation id, OpenAI `prompt_cache_key` = per tenant or user, xAI `prompt_cache_key` = conversation id.

## 2. Prompt caching by provider [V unless marked]

| | How | Minimum tokens | Lifetime | Write / read (x input price) | Breaks on |
| --- | --- | --- | --- | --- | --- |
| Anthropic | Marked: `cache_control`, top-level automatic or up to 4 breakpoints | 512 (current 5.x), 1,024 to 4,096 older; below it silently uncached | 5 min (refreshed on hit, counted from request start) or 1 h | 1.25x (5 m), 2x (1 h) / 0.1x; 0.05x Opus and Sonnet 5.5/5.6; 0.025x Fable 5.1/5.2 | tools: all; search/citations/speed: system+messages; images, `tool_choice`: messages; thinking/effort: messages, sometimes more |
| OpenAI | Automatic; explicit breakpoints from GPT-5.6 | 1,024 | 30 min or 12 h (5.6+); older 5-10 min or 24 h | 1.25x or 2.5x (5.6+) / 0.1x; 0.05x GPT-6.1 to 6.3 | model, tool list or order, `parallel_tool_calls`, output format, effort, verbosity, compaction |
| Google | Implicit by default; Gemini 4 implicit only; older explicit with storage fee | 4,096 | best effort, up to 24 h | free until 12 Jan 2027, then Gemini 4 writes 1.25x (5 min minimum) / 0.05x (Gemini 4), 0.1x (3.x) | thinking level, non-deferred tools, time in system text, JSON key order, stripped thought signatures |
| DeepSeek | Automatic disk cache; must match a stored "prefix unit" | not stated | hours to days, best effort | no write fee / V4.1-Flash hit $0.003 vs miss $0.15 per MTok off-peak (double at peak) | any prefix difference |
| xAI | Automatic; set `prompt_cache_key` or `x-grok-conv-id` | not stated | not stated | cheaper read per model | edit, removal or reorder of earlier messages |
| OpenRouter | Passes through; translates `cache_control` and `prompt_cache_breakpoint` (not TTLs) | per provider | sticky routing expires after 60 min idle | per provider; `cache_discount` in usage | provider switch; setting `provider.order` turns stickiness off; cancelled streams usually billed uncached |

Sources: [Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching), [Google](https://ai.google.dev/gemini-api/docs/caching), [DeepSeek](https://api-docs.deepseek.com/guides/kv_cache), [xAI](https://docs.x.ai/developers/advanced-api-usage/prompt-caching), [OpenRouter](https://openrouter.ai/docs/guides/best-practices/prompt-caching).

Anthropic prices per MTok (in / out / cache read): Fable 5.2 $8 / $40 / $0.20; Opus 5.6 $4 / $20 / $0.20; Sonnet 5.6 $2 / $10 / $0.10; Haiku 5.5 $0.10 / $0.50 / $0.01 up to 100k tokens, five times that above.

## 3. Adding context mid-conversation [V]

**The fact that shapes the design.** On current Claude models (Fable 5.1/5.2, Opus and Sonnet 5.5/5.6, Haiku 5.5), changing the system prompt, tools or an earlier message can make later thinking blocks invalid and the API answers **400** ("bound to a different conversation"), unless `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` (beta) is set ([docs](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions)). Append-only is now a correctness rule, not only a cost tactic. Consequences:

- Save system text and tool list per conversation.
- Client-side trimming or own summaries must strip the kept turns' thinking, or use `drop_block`.
- Removing a secret or personal data: remove it everywhere and delete every thinking block after its first appearance.
- Anthropic says text that other people can edit (project files, stored memory) belongs in `tool_result`, never in system or user text.

| | System/developer message mid-thread | Add tools mid-thread | Synthetic tool call + result |
| --- | --- | --- | --- |
| Anthropic | Yes: Fable, Opus 4.8 and 5.x, Sonnet 5.5/5.6, Haiku 5.5. **Not Sonnet 5.** Must follow a user turn (or a server tool result), never between `tool_use` and `tool_result`, not first | `tool_addition`/`tool_removal` (beta), tool search, `defer_loading` | Officially documented |
| OpenAI | Developer messages anywhere; GPT-6.2+ also appended `instructions` | `additional_tools` item, tool search; `allowed_tools` to restrict | Accepted input items [M, not tested] |
| Google | No system role: put volatile text in the latest user turn | tool search with `defer_loading` | **Not verified** (thought signatures) |
| DeepSeek (Anthropic format) | Yes, not between call and result | `tool_addition` / `tool_reference`, Flash only, add only | Risk: missing thinking content can give 400 |
| xAI | append only | not checked | not verified |
| OpenRouter | Supported on the Messages API for Claude [C]; others not verified | `tool_addition` for Claude [C] | follows the provider |

Notes [V]:

- Claude Sonnet 5.5 and Haiku 5.5 may treat user words repeated in a system message after tool results as injection; append those as a text block after the last `tool_result`.
- [Tool search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool): use it from about 10 tools or 10k tokens of definitions; Anthropic says accuracy drops above 30 to 50 tools. Deferred tools stay out of the prefix. Own search can return `tool_reference` blocks.
- Pin each MCP server's tool list per conversation.
- The Vercel AI SDK Anthropic provider exposes these (`allowSystemInMessages`, `toolChanges`, `deferLoading`, `contextManagement`, `compaction`).

## 4. Compaction

### Provider features [V]

- **Anthropic** (beta): [on-demand compaction](https://platform.claude.com/docs/en/build-with-claude/compaction) returns a signed block you place first; a threshold edit; [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) `clear_tool_uses` (default trigger 100k, keeps 3; breaks the cache from the cleared point, so set `clear_at_least`; server side, never invalidates thinking); [memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool), file operations your app implements (map to rows, block path traversal, cap sizes).
- **[Background compaction](https://platform.claude.com/docs/en/build-with-claude/compaction-background)** is documented: send the history as is, note the message count, keep appending, then drop exactly those messages and put the block in front. One pending at a time. Only on-demand compaction keeps the kept turns' thinking valid (same system and tools, kept turns follow directly, unchanged).
- **[OpenAI](https://developers.openai.com/api/docs/guides/compaction):** server-side `compact_threshold` or `/responses/compact`; the item is opaque and encrypted, so not portable.

### When and how [M]

- Start at 60 to 70% of the window, or earlier for cost (around 100k on Haiku, where the price steps).
- A job does it, never the user's request. Apply at the next turn boundary by covered `seq`. Keep a recent tail. Force it in the foreground only near the limit.
- Cap big tool results **when they are written**, before the first send: store the full output, put head, tail and an id in the window, give a read tool. Editing later breaks the cache.
- Own summary: fixed headings (goal, decisions, exact values, open items, file ids), cheap model, strip kept thinking.

## 5. Observational memory

Matched: Mastra "Observational Memory", sure. [Source](https://github.com/mastra-ai/mastra/tree/main/packages/memory/src/processors/observational-memory); `@mastra/memory` 1.45.0 (24 Dec 2026), Apache-2.0 (repo has `ee/` folders under another licence), 8 dependencies plus `@mastra/core`; repo 30,358 stars, pushed today [V].

**Algorithm [V]:**

- An **observer** turns unobserved messages into dated bullet notes marked high, medium, low or done, and keeps user statements apart from questions.
- Defaults: observe at **30,000** message tokens; in the background every 20% (6k); activation removes about 80% and keeps a raw tail; forced synchronous at 1.2x.
- A **reflector** rewrites the log at **40,000** observation tokens, starts in the background at 50%, temperature 0, with stronger compression levels on retry. Both default to `google/gemini-3.5-flash-lite`.
- State: the active observations, buffered chunks, a `lastObservedAt` cursor, a new generation record per reflection.
- Context: system, observation instructions, `<observations>` blocks oldest first, raw tail, a "continue naturally" hint. Early activation when the provider cache has expired anyway. Optional recall tool pages back to original messages by id range.

**Results [C]** ([Mastra](https://mastra.ai/research/observational-memory)): LongMemEval-S 84.23% with gpt-4o (full context 60.2%, oracle 82.4%), 93.27% gemini-3-pro, 94.87% gpt-5-mini; about 30k tokens of context. LongMemEval has no tool outputs.

**Criticism [V that it is reported]:**

- [#28890](https://github.com/mastra-ai/mastra/issues/28890): on tool-heavy threads exact values are lost, 45% against 61% full context with a small observer; pinning tool values gave 76%, a stronger observer 35 of 38 (small user test).
- The repo's own ARCHITECTURE.md lists proven concurrency and data-loss bugs (one audit found 620 stranded chunks); whether the fixes are merged I did not verify.
- [#29792](https://github.com/mastra-ai/mastra/issues/29792) wrong attribution to the user; [#32432](https://github.com/mastra-ai/mastra/issues/32432) tool loading rewrites the Anthropic cache; [#27319](https://github.com/mastra-ai/mastra/issues/27319) many blocking storage calls; [#33941](https://github.com/mastra-ai/mastra/issues/33941) reasoning counted as 0 tokens.

**As our own module [M]:** integer `seq` cursor, not timestamps; one lock per conversation (`SELECT ... FOR UPDATE`); unique key on (conversation, generation, first_seq); observer job at about 30k, reflector at about 40k; swap **only at a compaction boundary** (Mastra rewrites the system side, which invalidates Claude thinking); pin ids, amounts and paths as facts; keep originals reachable. Do not ship it at level 1.

## 6. Long-term memory

| Option | Version, licence [V] | Needs | Leaving | Concern |
| --- | --- | --- | --- | --- |
| **Own Postgres table** (pick) | pgvector 1.0.0 | Postgres only; works wherever the app does | nothing to leave | you write extraction and conflict rules |
| Hindsight ([repo](https://github.com/hindsightai/hindsight), moved from vectorize-io) | 1.4.1, 22 Dec 2026, MIT | separate service; TS client | export facts | own benchmarks only [C]; star count (76k for a 2025 repo) looks odd |
| Mem0 | 3.3.1, 25 Sep 2026, Apache-2.0 | library or server, vector store | moderate | medium advisory 20 Oct 2026: cross-tenant leak through session-key delimiter collision |
| Zep / Graphiti | Graphiti 1.0.1, 17 Dec 2026, Apache-2.0 | graph database; Zep itself is a cloud service (inferred) | hard (graph) | high Cypher injection advisory 11 Mar 2026 |
| Letta | 0.16.8, 14 May 2026, Apache-2.0 | | | **V1 API server retired** to an archive branch; work moved to `letta-code`, a harness |
| Supermemory | server 0.0.9, 12 Oct 2026, MIT | binary or compose | moderate | young server; split with Enterprise not checked |
| Honcho | 3.9.0, 21 Dec 2026, **AGPL-3.0** | service | moderate | licence |

Dependency counts and bundle sizes of these clients were not measured. All run as server-side code or a separate service; a service option does not fit Vercel without a second host.

**Independent evidence**

- [arXiv 2603.04814](https://arxiv.org/abs/2603.04814): long context beats Mem0-style fact memory on LongMemEval and LoCoMo; memory is competitive on persona tasks and cheaper after about 10 turns at 100k context.
- [arXiv 2607.21962](https://arxiv.org/abs/2607.21962) (one author, who ships a memory library): full history ties or beats the best system at 3 weeks, not at 9 weeks and about twice the read cost. Weakly written facts fail far more (24% vs 2%). Injection resistance follows whether provenance survives.
- [LoCoMo audit](https://dev.to/penfieldlabs/we-audited-locomo-64-of-the-answer-key-is-wrong-and-the-judge-accepts-up-to-63-of-intentionally-33lg) (by a competitor, data open): 6.4% of the answer key wrong, the judge accepts 62.81% of deliberately wrong answers. Vendor league tables contradict each other. Do not choose by them.

**Poisoning.** OWASP [ASI06](https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/); [MINJA](https://arxiv.org/abs/2503.03704) poisons memory by queries alone. Controls [M]: a trust level on every row; anything from web, tools or the agent's inference starts as `proposed`; memory never enters the system role; do not re-learn from the agent's own output; per-user row security; users can see and delete everything.

**Right to be forgotten [M].** Hard delete, cascading by source message id through memories, embeddings, observations, reflections, compaction blocks, thinking blocks after first appearance, feedback and eval cases. Provider caches live only for their TTL. Traces and backups need their own retention rule; after a restore, replay a deletion list.

## 7. Table sketches

```text
conversation   id, user_id, agent_version, provider, model, effort,
               system_text, tools jsonb, created_at
message        id, conversation_id, seq (unique per conversation), role,
               parts jsonb (native blocks), usage jsonb, created_at
artifact       id, conversation_id, message_id, media_type, bytes|storage_key, summary
compaction     id, conversation_id, generation, covers_through_seq,
               block jsonb, model, status(pending|ready|applied)
observation    id, conversation_id, user_id, generation, kind, priority,
               text, first_seq, last_seq
memory         id, user_id, scope, kind(fact|preference|correction), text,
               search tsvector, embedding vector, source_message_ids,
               trust(user_said|tool|web|inferred),
               status(proposed|active|superseded|rejected),
               valid_from, valid_to, superseded_by, sensitivity
skill          name, version, body, tests jsonb, status(draft|approved), approved_by
feedback       id, message_id, user_id, rating, correction, reason
eval_case      id, input jsonb, expected, source_feedback_id, split(train|val|test)
eval_run       id, prompt_version, skill_versions, model, scores jsonb, cost
prompt_version id, name, body, parent_id, eval_run_id, released_at
```

Recall is a tool: hybrid search (full-text plus pgvector, reciprocal rank fusion), filtered by `user_id` in the query. Only `active` rows. PGlite runs pgvector through `@electric-sql/pglite-pgvector` for dev and tests [V, [PGlite docs](https://github.com/electric-sql/pglite/blob/main/docs/docs/api.md)].

## 8. Learning without training

| Method | How it works here [M] | Level |
| --- | --- | --- |
| Feedback | thumbs, reason, edited answer; kept with the exact model and prompt version | 1 |
| Saved corrections | correction becomes a `proposed` memory; the user confirms; also an eval case | 2-3 |
| Agent-written skills | draft row, tests run, a person approves, versioned, never changes its own permissions | 3 |
| Prompt optimisation | offline script against train/validation/test split, result reviewed like a pull request | when there are 100+ cases |

[GEPA](https://github.com/gepa-ai/gepa): 0.1.4 (15 Jul 2026), MIT, 7,951 stars [V]; Python only (there is no npm package `gepa`), so a developer script, never part of the app. Cost claims such as "90x cheaper" are [C]. TypeScript alternative [`@ax-llm/ax`](https://github.com/ax-llm/ax) 25.6.15, Apache-2.0; whether its optimiser matches GEPA was not checked. Runner-up to any library: a hand-written loop that proposes one edit and keeps it only if validation improves.

**RL and fine-tuning.**

- **OpenAI closed self-serve fine-tuning on 15 December 2026** [V, [deprecations](https://developers.openai.com/api/docs/deprecations)]: endpoints return 410. The Evals API, datasets, prompt optimizer and graders are deprecated too (Promptfoo is named as replacement).
- Open models [C]: Together LoRA about $0.34-0.50 per million training tokens with a small minimum; Fireworks $0.50 up to 16B, $3 for 16-80B; reinforcement fine-tuning billed per GPU-hour from about $8; Tinker per token. Serving a custom adapter may need a dedicated GPU (thousands of dollars a month).
- It needs thousands of good, consented examples or a reliable reward, a held-out test set and someone to own it.

**Judgement [M]:** not in a starter template. Record what would be needed: full trajectory, exact request parts and versions, feedback, correction, task outcome, cost, consent and deletion link.

## 10. Not verified

- Gemini and xAI accepting synthetic tool pairs; OpenAI acceptance not tested.
- xAI cache price, lifetime and minimum.
- OpenRouter handling of mid-conversation system messages for non-Claude models.
- Whether Mastra's concurrency fixes are merged.
- PostgreSQL full-text quality for Hungarian.
- Fine-tuning prices (search snippets of vendor and aggregator pages).
- Self-host completeness of Supermemory and Zep; Graphiti's database list; sizes of memory SDKs.
- Ax and GEPA; Hindsight's star count.
- No request was run against any API: everything about accept and reject is from documentation.
