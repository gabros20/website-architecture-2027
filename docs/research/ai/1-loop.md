# 1. Model layer and agent loop in TypeScript

Checked 24 December 2026. "Verified" = I read the source, doc or registry. "Claimed" = a vendor or post says so. "View" = mine.

## Recommendation (view)

**Use the Vercel AI SDK 7 as the provider layer and single-step engine (`streamText`), and write the run loop around it ourselves.** Do not build on an agent framework.

- Server: `ai` 7.1.20 plus only the provider packages a template uses (`@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`, `@openrouter/ai-sdk-provider`); `@ai-sdk/mcp` from level 2.
- Client: `@ai-sdk/react` `useChat`.
- **Runner-up:** `pi-ai` + `pi-agent-core` (MIT). Watch `pi-durable`: the closest existing design to what we want, but experimental and without Postgres.
- **Not as the base:** eve, Claude Agent SDK, Mastra, LangGraph/Deep Agents, OpenAI Agents SDK, TanStack AI.
- One named file (`server/models.ts`) is the only place that knows providers. None of this ties us to a host: direct provider keys, local OpenAI-compatible addresses and OpenRouter work without Vercel. pi-ai is comparably wide; AI SDK wins on the client hook, MCP client and ecosystem.

### What we write ourselves (small pieces)

1. **Append-only message log** (`run`, `entry` tables). One row per model message, holding the AI SDK `ModelMessage` including `providerOptions`, stored as `text` or `json`, **not `jsonb`**: `jsonb` does not keep object key order ([Postgres docs](https://www.postgresql.org/docs/17/datatype-json.html)), so replayed tool inputs would change bytes and can miss the prompt cache.
2. **Step loop**: one model call per iteration, then commit.
3. **Tool executor**: tools are declared to the model *without* `execute`; we run them, with timeout, idempotency key, permission check and result cap. MCP tools go through the same path.
4. **Approval**: a row plus run status `waiting`; no process held; any process resumes.
5. **Stop and steer**: `AbortController` plus an inbox table read between steps. Cross-process stop through `LISTEN/NOTIFY` or polling.
6. **Lease and recovery** (which process drives a run): coordinate with the durable-runs report.
7. **Context assembly and compaction**: a new summary entry, never rewriting old rows.
8. **Usage ledger**: per step input, cache read, cache write, output, reasoning, provider cost.

## Comparison

Install size = sum of npm `unpackedSize` over the dependency closure (my script, registry metadata only, peers excluded, latest matching versions approximated). Not an actual install.

| Option | Version (date) | Licence | Closure | Providers | Who owns the history | Stop / steer / days-long approval / other process | Verdict |
|---|---|---|---|---|---|---|---|
| AI SDK | `ai` 7.1.20 (23 Dec) | Apache-2.0 | 31 pkgs, 21 MB; +anthropic 5.5 MB | Very wide: first-party and community packages, OpenAI-compatible, OpenRouter, gateway | **We do** | yes / yes (experimental) / yes, from stored messages / yes if we persist | **Pick** |
| pi-ai + agent-core | 1.11.0 (21 Dec) | MIT | 87 pkgs, 78 MB | Very wide (about 40 provider files) | We do | yes / yes / we build it | Runner-up |
| pi-durable | 1.11.0 (21 Dec) | MIT | not measured | pi-ai | Its own store | all four, by design; one writer process per store | Watch |
| eve | 1.27.0 (23 Dec) | Apache-2.0 | 13 pkgs, 34 MB; Node >=24 | via AI SDK | Workflow "world" | yes, via Workflow | No |
| TanStack AI | 1.16.0 (23 Dec) | MIT | 9 pkgs, 9 MB | adapters per provider | Its middleware; store **replaces** the thread | interrupts yes; steer not verified | No (for us) |
| Mastra | core 1.91.0 (18 Dec) | Apache-2.0 + `ee/` parts | 138 pkgs, 85 MB | via AI SDK providers + router | Its storage schema | yes / not verified / yes (suspend) / yes | No |
| OpenAI Agents JS | 0.25.0 (21 Dec) | MIT | 13 pkgs, 61 MB | OpenAI first; others via beta AI SDK adapter | Sessions + serialised `RunState` | yes / `addInput` while paused / yes / yes | No |
| Claude Agent SDK | 0.3.357 (23 Dec) | Proprietary (Commercial Terms) | ~340 MB native binary per platform | Claude only | JSONL files, mirrored via `SessionStore` | resumes, but files are the truth | No (level 5 sandbox maybe) |
| LangGraph / deepagents | 1.8.2 / 1.18.0 (22 Dec) | MIT | 11 pkgs, 12 MB / 21, 11 MB (+LangChain peers) | LangChain chat models | Checkpointer blobs | yes / not built in (not verified) / yes (interrupt) / yes | No |
| Own loop on raw SDKs | n/a | n/a | `openai` 26 MB, `@anthropic-ai/sdk` 23 MB, `genai` 14 MB unpacked | only what we write | We do | ours | No: conversion code is the hard part |

### Client hook cost (min+gzip, React external, [bundlejs](https://bundlejs.com), 24 Dec)

| Import | Size |
|---|---|
| `useChat` from `@ai-sdk/react` 4.0.216 (tree-shaken) | **29.9 kB** (whole package 64.9) |
| `DefaultChatTransport` from `ai` alone | 16.9 kB (overlaps the above) |
| `useChat` + `fetchServerSentEvents` from `@tanstack/ai-react` 1.5.0 | 70.8 kB (whole 89.6) |
| `eve/react` | 32.5 kB |
| `@langchain/langgraph-sdk/react` | 187 kB |
| `@mastra/client-js` (not a React hook) | 216 kB |

29.9 kB is still large for "small bundles matter". A hand-written SSE reader over our own event log would be a few kB (view); start with `useChat`, it is one replaceable file.

## Details

### AI SDK 7 (what is new against 6)

7.0.0 shipped 25 June 2026, 7.1.0 on 3 December ([migration guide](https://github.com/vercel/ai/blob/main/content/docs/08-migration-guides/23-migration-guide-7-0.mdx), [CHANGELOG](https://github.com/vercel/ai/blob/main/packages/ai/CHANGELOG.md)). Verified:

- **Agents:** `ToolLoopAgent` (default 20 steps; `generateText`/`streamText` default 1), `stoppedBy` result field (7.0.181).
- **Steering:** `experimental_createSteering()` with `steer()`, `queue()`, `interrupt: true` (7.0.154 to 7.0.177). Experimental, in-process object, one per call.
- **Approvals:** `toolApproval` replaces `needsApproval`; optional HMAC `experimental_toolApprovalSecret` because `useChat` history is client-controlled ([docs](https://github.com/vercel/ai/blob/main/content/docs/03-agents/06-tool-approvals.mdx)). Not available to subagent tools or provider-executed tools.
- **Durable:** `WorkflowAgent` in `@ai-sdk/workflow` 2.0.142, needs the Workflow DevKit (`workflow`) and a backend; docs also list Azure Durable Task and eve. Resumable UI streams need Redis (`resumable-stream`) ([docs](https://github.com/vercel/ai/blob/main/content/docs/04-ai-sdk-ui/03-chatbot-resume-streams.mdx)). We need neither if the client replays from our log.
- **Provider-managed tools:** Anthropic web search/fetch, bash, memory, text editor, computer, tool search, code execution, MCP connector, context editing, compaction, mid-conversation system messages and tool changes ([provider doc](https://github.com/vercel/ai/blob/main/content/providers/01-ai-sdk-providers/05-anthropic.mdx), headings read, not each page).
- **MCP:** `@ai-sdk/mcp` 2.0.122: HTTP (recommended), SSE, stdio (local only), OAuth, stateless MCP `2026-07-28`; redirects now error by default.
- **Telemetry:** moved to `@ai-sdk/otel`; once registered it is **on for every call** (opt-out).
- **Also:** `AI SDK harnesses` (`HarnessAgent` driving Claude Code, Codex, Cline, Cursor...), code mode, tool search, `experimental_decide`, batch, realtime.
- **Deprecations/breaks:** Node >=22, ESM only; `system` to `instructions`; system messages inside `messages` rejected unless `allowSystemInMessages`; `onFinish` to `onEnd`, `onStepFinish` to `onStepEnd`; `fullStream` to `stream`; `result.toUIMessageStreamResponse()` deprecated for `createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })`.

**Round trip and bytes (verified in source).** [`to-response-messages.ts`](https://github.com/vercel/ai/blob/main/packages/ai/src/generate-text/to-response-messages.ts) copies `providerMetadata` to `providerOptions` on text, reasoning, file, tool call, tool result and custom parts. The [Anthropic converter](https://github.com/vercel/ai/blob/main/packages/anthropic/src/convert-to-anthropic-prompt.ts) sends back `thinking` + `signature` and `redacted_thinking`, forwards `cache_control`, drops (with a warning) reasoning that lacks Anthropic metadata, and merges adjacent user/tool messages. Traps:

- **OpenAI Responses defaults to server-side storage** (`item_reference` when `store` is true). Set `providerOptions.openai.store = false` so encrypted reasoning travels in our rows ([converter](https://github.com/vercel/ai/blob/main/packages/openai/src/responses/convert-to-openai-responses-input.ts)).
- **A plain string model id goes to Vercel AI Gateway** (`globalThis.AI_SDK_DEFAULT_PROVIDER ?? gateway`, [resolve-model.ts](https://github.com/vercel/ai/blob/main/packages/ai/src/model/resolve-model.ts)). Always pass a model object, or a self-hosted build quietly depends on Vercel. `ai` always installs `@ai-sdk/gateway`.
- **OpenAI-compatible provider drops reasoning signatures** ([#25199](https://github.com/vercel/ai/issues/25199), open). Use `@openrouter/ai-sdk-provider` (handles `reasoning_details` and `cache_control`) for OpenRouter, not the generic one.
- **`toolSearch()` rewrites the prompt cache** when it loads a tool ([#26734](https://github.com/vercel/ai/issues/26734), open).
- Bytes are exact only as long as the converter does not change between versions. Pin versions and add a test that compares the request body of turn N+1 against turn N as a prefix (capture through the provider's `fetch` option).

**Security.** Advisories for the core are low severity ([uploads bypass](https://github.com/advisories/GHSA-rwvc-j5jr-mgvh), [provider-utils resource use](https://github.com/advisories/GHSA-866g-f22w-33x8)). The repo has six 2026 advisories for the **harness/sandbox** packages, two high ([list](https://github.com/vercel/ai/security/advisories)): treat harness adapters as immature. About 2,000 open issues+PRs.

**Churn.** Three majors in eleven months (5.0 Jul 2025, 6.0 Dec 2025, 7.0 Jun 2026). v6 is still patched (`ai-v6` 6.0.353). Codemods exist. View: our own log limits the damage, but `ModelMessage` in the rows is coupled to the SDK; add a `format` version column.

**Leaving.** Moderate: replace `models.ts`, the step function and a message converter.

### pi (the runner-up)

`badlogic/pi-mono` now redirects to [earendil-works/pi](https://github.com/earendil-works/pi) (129k stars, MIT). Old `@mariozechner/*` packages are deprecated for `@earendil-works/*`.

- `pi-ai`: own `Context`/message types with `thinkingSignature`, `textSignature`, `thoughtSignature`, redacted blocks; `onPayload` hook to see or replace the exact body; `cacheRetention`, `sessionId`; automatic Anthropic cache breakpoints. [`transform-messages.ts`](https://github.com/earendil-works/pi/blob/main/packages/ai/src/api/transform-messages.ts) is deliberate: keeps signed thinking for the same model, drops it on model switch, adds synthetic results for orphaned tool calls, skips errored/aborted turns. It inserts `Date.now()` into synthetic results (not part of the wire text, as far as I read).
- Against: many releases carry "Breaking Changes" (1.1, 1.3, 1.4, 1.5, 1.8 since October); pulls AWS, Google, OpenAI, Anthropic SDKs always (78 MB); no React hook, and MCP lives in a separate package of the repo (not reviewed); subscription OAuth flows built in (do not expose those in a product).
- **`pi-durable`** is what "pi-mono durable" refers to (certain). [README](https://github.com/earendil-works/pi/blob/main/packages/durable/README.md): "**Experimental.** The API changes without notice between releases." Append-only entries, atomic commits, `whenBusy: "steer"`, durable sleeps and signals for approvals, compaction, system-prompt changes stored as positional entries (cache-friendly), forks, subagents. Storage: memory, IndexedDB, SQLite, JSONL, Durable Object. **No Postgres** ([#12507](https://github.com/earendil-works/pi/issues/12507), open; one user says they have a private adapter). "One process writes a storage at a time; there is no cross-process locking." A custom backend is possible with a conformance suite. View: read its design before writing our loop; do not depend on it yet.

### eve

[vercel/eve](https://github.com/vercel/eve), Apache-2.0, 6.3k stars; matched with certainty. Filesystem-first durable agents on the Workflow DevKit; depends on `nitro` 3.0 release candidate; Node >=24; Postgres world is an optional peer.
**Negative:** [GHSA-jhmh-wq24-gp3p](https://github.com/vercel/eve/security/advisories/GHSA-jhmh-wq24-gp3p), critical, 18 Dec 2026: unauthenticated remote code execution in self-hosted `eve start` with the default local world; fixed in 0.83.0; the old deploy guide told people to proxy the vulnerable path. 100+ minor releases since June. It is a whole application framework, against "no layer to swap later".

### TanStack AI

MIT, 1.16.0, moving fast (0.3 in January to 1.16 now); no advisories found. Has interrupts, persistence, MCP, many sandbox adapters, AG-UI core. Deal-breaker for us: `saveThread` "gets the full merged list. It replaces the stored thread. It never appends" ([store reference](https://github.com/TanStack/ai/blob/main/docs/persistence/store-reference.md)). We could bypass its persistence and keep our own log, but then it offers less than AI SDK with a 2.4x larger hook. I did not read its provider converters.

### Mastra

Apache-2.0 except `ee/` directories (auth, agent builder, editor) under an enterprise licence ([LICENSE](https://github.com/mastra-ai/mastra/blob/main/LICENSE.md)). Brings memory, workflows, RAG, evals, but with its own schema, a Hono server layer and `posthog-node` among core dependencies (check telemetry defaults). High advisory 12 Oct 2026: [prototype pollution, unauthenticated](https://github.com/mastra-ai/mastra/security/advisories/GHSA-8982-g8xm-3x5h). Useful to read for observational memory (memory report's topic).

### OpenAI Agents SDK

Clean approvals: serialise `RunState`, resume later with `RunState.fromString` ([guide](https://openai.github.io/openai-agents-js/guides/human-in-the-loop/)). State is an SDK-versioned blob; non-OpenAI models go through an adapter [still in beta](https://openai.github.io/openai-agents-js/extensions/ai-sdk/). No repo advisories found.

### Claude Agent SDK

It runs the Claude Code binary (~340 MB per platform). Transcripts are JSONL on disk; a `SessionStore` adapter **mirrors** them ([docs](https://code.claude.com/docs/en/agent-sdk/session-storage.md)). Claude only. Anthropic does not allow third parties to offer claude.ai login or rate limits without approval ([overview](https://code.claude.com/docs/en/agent-sdk/overview.md)), so API keys only. A candidate for the coding agent inside a level-5 sandbox, not for the base loop.

### LangGraph JS / Deep Agents

MIT, 1.x, Postgres checkpointer (`@langchain/langgraph-checkpoint-postgres` 1.2.0). State is serialised checkpoints, not our message rows. Negative: several 2026 advisories, incl. high [store namespace isolation in Postgres/Redis](https://github.com/langchain-ai/langgraphjs/security/advisories/GHSA-8p8h-xj5r-m5wf), [unsafe deserialisation](https://github.com/langchain-ai/langgraphjs/security/advisories/GHSA-j87f-x5h5-gr75), [input read as control directive](https://github.com/langchain-ai/langgraphjs/security/advisories/GHSA-wp87-994x-j95x).

## Loop sketch

API names checked against AI SDK docs/source on `main` (`streamText`, `instructions`, `allowSystemInMessages`, `abortSignal`, `stopWhen`, `isStepCount`, `result.stream`, `responseMessages`, `toUIMessageStream`, `execution-denied`). Not compiled or run. `db.*`, `runTool`, `needsApproval` are ours.

```ts
import { streamText, isStepCount, toUIMessageStream, type ToolSet } from 'ai';

// Tools go to the model without execute, so one call = one model step.
const declare = (tools: ToolSet) =>
  Object.fromEntries(Object.entries(tools).map(([n, { execute, ...t }]) => [n, t])) as ToolSet;

export async function drive(runId: string, signal: AbortSignal) {
  while (!signal.aborted) {
    // 1. Unanswered tool calls first (also the resume path after approval or a crash).
    for (const call of await db.openToolCalls(runId)) {
      const gate = await db.approval(runId, call.toolCallId);
      if (!gate && needsApproval(call)) return db.pause(runId, call);      // process can exit
      if (gate?.status === 'pending') return;
      const output = gate?.status === 'denied'
        ? { type: 'execution-denied' as const, reason: gate.reason }
        : await runTool(call, { signal, key: `${runId}:${call.toolCallId}` }); // ledger first
      await db.append(runId, { role: 'tool', content: [{ type: 'tool-result',
        toolCallId: call.toolCallId, toolName: call.toolName, output }] });
    }
    // 2. Steering: user messages that arrived meanwhile join here.
    await db.moveInboxToLog(runId);
    if (await db.isAnswered(runId)) return db.finish(runId);
    if (await db.overLimit(runId)) return db.stop(runId, 'limit');

    // 3. One model step, built only from our rows.
    const { model, instructions, tools, providerOptions, messages } = await buildContext(runId);
    const result = streamText({
      model,                       // a provider object, never a string id
      instructions, messages, providerOptions,
      allowSystemInMessages: true, // only rows our server wrote
      tools: declare(tools),
      stopWhen: isStepCount(1),
      abortSignal: signal,
    });
    await publish(runId, toUIMessageStream({ stream: result.stream })); // to the client, resumable from our events
    const added = await result.responseMessages;          // keeps providerOptions
    await db.commitStep(runId, added, await result.usage); // one transaction
  }
  await db.markStopped(runId); // keep partial text as an entry excluded from the next request
}
```

To verify when building: how `responseMessages` behaves on abort (likely rejects; collect partial text from the stream), and the options object to pass when calling an MCP tool's `execute` ourselves. Parallel tool calls: run them with `Promise.all` and append one `tool` message with results in call order.

Alternative if we prefer the SDK's approval parts: `toolApproval` with `tool-approval-response` appended to our rows also works across processes; the docs warn an approval without a result must be treated as "outcome unknown".

## Not verified

- Server cold start: nothing measured (no installs). Closure sizes are metadata sums, not import cost.
- Nothing was run; the sketch is uncompiled. Byte stability is read from code, not observed against a provider.
- Which parts of each converter besides Anthropic/OpenAI/OpenRouter survive a round trip (Google thought signatures not checked in AI SDK).
- Steering in TanStack, Mastra, LangGraph; TanStack and LangChain provider conversion; Mastra telemetry defaults.
- Whether AI SDK telemetry records prompts by default (check before enabling).
- Bun compatibility was not tested for any package; none of the picks declares a Node-only engine beyond `node >=22`. Vercel: AI SDK runs in functions; a long `drive()` needs a worker or a durable runtime there (function time limits).
