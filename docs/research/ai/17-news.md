# News since 1 October 2026 for the AI templates (checked Thu 24 Dec 2026, ~13:00 UTC)

## Summary
- No known advisory hits a direct dependency at our pinned versions (GitHub advisories, npm bulk audit of the 7-ai-agents lockfile). Only hit that matters: nested `domutils@3.2.2` (via linkedom > htmlparser2), and `esbuild` 0.18 (dev only, from tooling).
- One upgrade worth doing this week: the AI SDK set (model support for the 5.6 Claude models we already offer).
- MCP core spec is unchanged since 2026-07-28. The news is in extensions: Skills, Events, Tasks, Server Cards.
- A website has three routes to agents: remote MCP (accepted), WebMCP (origin trial), Poppy (new, vendor-led). No standard for embedding an agent.

## 1. Packages (rule: `bunfig.toml` minimumReleaseAge = 3 days)
| Package | Ours | Newest (date) | Installable now | Note | Do |
|---|---|---|---|---|---|
| ai | 7.1.16 | 7.1.20 (23.12) | 7.1.16; 7.1.17 tonight ~20:25 UTC | 17: async client tools, `toolCallConcurrency`; 18: reset-step fixes; 19: safe JSON parse of API replies | Update 26-27.12 |
| @ai-sdk/anthropic | 4.0.125 | 4.0.128 (23.12) | 4.0.126 | 127: Opus/Sonnet 5.6 adaptive thinking, recovery from thinking-prefix mismatch, failed schema no longer returns executable tool calls | 127+ from tonight |
| @ai-sdk/mcp | 2.0.119 | 2.0.122 (23.12) | 2.0.120 | 120: no resend of tool calls that may have run (with `maxRetries`), DoS fix in URL check; 122: safe JSON, cross-spawn | 120 now, 122 on 26.12 |
| @ai-sdk/openai, openai-compatible | 4.0.142, 3.0.109 | 4.0.144, 3.0.112 (23.12) | 4.0.142, 3.0.110 | 144 keeps Code Interpreter output in follow-ups | With `ai` |
| @ai-sdk/provider | 4.0.43 | same | | | No |
| better-auth, mcp, cimd | 1.7.31 | 1.7.32 (23.12 23:28) | 1.7.31 | Fixes; two "action required" items (email OTP `verifyEmail` sign-in, `adapter.delete` with empty where). grep of `src` finds neither | 27.12 |
| @tanstack/react-start / router | 1.170.1 / 1.171.0 | 1.170.3 / 1.172.1 (23.12) | unchanged | 1.172.0 is a large batch; 1.170.3 changes the build tool | Wait |
| nitro | 3.0.261211-rc | 3.0.26122300 (23.12) | 261221-rc from 15:52 UTC | 261221: dev-server access control and loopback fixes; 26122300 is the first without -rc | 261221 today, test; stable 27.12 |
| vite | 8.4.4 | 8.4.6 (24.12) | 8.4.5 | Bug fixes only | 8.4.6 on 27.12 |
| @vitejs/plugin-react | 6.3.1 | 6.4.0 (22.12) | 6.3.1 | | Later |
| @modelcontextprotocol/server | 2.6.0 | same (17.12) | | Current | No |
| @ag-ui/client (dev) | 1.0.5 | 1.0.7 (22.12) | 1.0.6 | 1.0.7 BREAKING: `HttpAgent` follows no redirects; JSON Patch copy budget | 27.12; give apps the final URL of our AG-UI endpoint |
| @a2a-js/sdk | 1.3.0 | same (29.9) | | | No |
| @electric-sql/pglite + pgvector (dev) | 0.6.3 + 0.1.3 | 0.6.4 + 0.2.0 (22.12) | 0.6.3 + 0.1.3 | pgvector 0.2.0 peers on pglite 0.6.4; no changelog found, content unverified | Together, 26.12 |
| marked | 18.4.2 | 18.4.4 (22.12) | 18.4.2 | Parsing fixes | 26.12 |
| read-excel-file | 9.3.29 | 9.3.32 (22.12) | 9.3.31 | Not reviewed | Optional |
| @playwright/test | 1.66.0 | 1.66.1 (17.12) | 1.66.1 | | Yes |
| @vercel/sandbox 5.4.1, bun 1.5.0 (18.12), drizzle-orm 0.45.4, drizzle-kit 0.31.11, zod 4.6.7, postgres 4.3.0, react 19.3.1, mammoth 1.13.1, unpdf 3.1.0, linkedom, defuddle, openrouter | | all newest | | Drizzle 1.0 still rc.6 | No |

Advisories since October that our pins already clear (worth knowing for projects made earlier from older copies):
- TanStack Start reflected XSS, critical, 15.10, fixed react-start 1.168.60: https://github.com/advisories/GHSA-qx66-fv34-fjm8
- Better Auth: OAuth state usable as magic link (critical, fixed 1.7.7) https://github.com/advisories/GHSA-965c-763c-88jm ; phone claim before verify (1.7.16) GHSA-q747-mqgr-4gh7
- Vite exposed dev server RCE, critical, 16.12, fixed 8.3.7: https://github.com/advisories/GHSA-p4f5-76q4-ffq7
- MCP TS SDK: cross-client message delivery, body limits, audience check (fixed server 2.3.0): GHSA-jm63-cq47-j5jp. Zod DoS (4.6.6). Mammoth ReDoS (1.12.3).
- All templates resolve vite 8.4.4, so the Vite one is cleared everywhere.
- domutils DoS on deeply nested documents (GHSA-42h4-gpjh-8xhf) affects <=4.0.2; htmlparser2 10 still pulls 3.2.2. We parse untrusted pages. Whether linkedom reaches the affected functions: NOT verified. Test with a deeply nested page or cap depth/size.

## 2. New features in what we use
- `toolSearch()` + `deferLoading` (already in 7.1.16): for people with many connected MCP tools. Direct mode changes the tool list (cache cost); only code mode keeps the tool cache. https://ai-sdk.dev/docs/ai-sdk-core/tool-search . New code, deletes nothing; do it when a measured tool count hurts.
- Compaction helpers (`tokenUsage`, `createSummaryMessage`, `validateModelMessages`, in 7.1.16): https://ai-sdk.dev/docs/ai-sdk-core/compaction . Our `features/chat/notes.server.ts` reuses the provider cache, which these do not do for you: keep ours. `validateModelMessages()` is a cheap test/assert on rewritten history.
- Web Fetch tool (`@ai-sdk/tool-web-fetch` 2.0.20): blocks private IP literals only; DNS checks need an injected guarded fetch. Our `server/outside.server.ts` resolves DNS and is stronger. Keep ours (their `fetch` option could take it, if we want their HTML-to-markdown).
- Async client tools + Anthropic wait tool (7.1.17, anthropic 4.0.127): a long sandbox or build job no longer has to block the turn. Check against our approval and crash journal before adopting.
- MCP SDK 2.5/2.6: opt-in `openTelemetry: true` (spans for every MCP request); typed `outputSchema`; `SkillsExtension` server extension, Tasks and Events extensions (all experimental APIs). https://github.com/modelcontextprotocol/typescript-sdk/releases
  - Skills: our MCP server (`features/apps/serve.server.ts`) could serve a person's skills to Claude. New feature, not less code.
  - Tasks fits our "ask the assistant and wait for a yes" calls (`input_required`); client support is thin or unverified.
- HarnessAgent v2 with durable execution and AI SDK 7.1 extras (`experimental_decide`, `extract`, batch): experimental or not our design. Never let a decision model replace a person's approval.
- Bun 1.5: `bun compile` to machine code, lower idle CPU (vendor figures, not measured by us).

## 3. Protocols
**MCP.** No new core spec. Releases move to the last Tuesday of March and September (https://blog.modelcontextprotocol.io/posts/mcp-release-cycle/). Extensions (https://modelcontextprotocol.io/extensions/overview):
- Skills over MCP (SEP-2640 Final). Claude reads them: Claude Code >= 2.1.331 (claude.ai connectors >= 2.1.347); on for Team/Enterprise by default from 21 Jan 2027; Anthropic scans some. https://code.claude.com/docs/en/mcp , https://claude.com/docs/connectors/building/skills . ChatGPT: partial. As CLIENT: a connected server can now push instructions; we must treat them as untrusted, show them, and pin versions. `@ai-sdk/mcp` 2.0.119 types show no skills API.
- Events (SEP-3415 Final, extension Beta): poll, push, webhook. Claude Code (poll, push), ChatGPT (webhook). AI SDK has client support.
- Server Cards (SEP-2127, Beta): metadata discovery before connecting. Cheap to publish once the wire format settles.
- Apps: ext-apps 2.2.0 adds view state, entrypoints, display modes. Our earlier "optional" verdict stands.
- File upload/download extension: early exploration (blog, 10 Nov).

**A2A.** No spec release since v1.0.1 (May); only docs commits. Nothing to change.
**AG-UI.** Now 1.0.x; hardening releases (see client 1.0.7). CopilotKit 2.0 is a release candidate (https://x.com/CopilotKit/status/2130016916488225200).
**Agent Skills.** No format change found; project moved under AAIF governance (repo commits 4 Nov).

**WebMCP.** W3C Community Group draft, not standards track (https://webmachinelearning.github.io/webmcp/). Chrome origin trial (149 onward; end version reported differently: 156 and 162), Edge too per third parties. Still breaking: Chrome 159 adds `outputSchema`, 160 (stable ~5 Jan) replaces RegisteredTool with `Tool` and adds `waitForToolsUntil()`; `navigator.modelContext` removed in 152. https://developer.chrome.com/docs/ai/webmcp/updates
- Consumers: ChatGPT desktop built-in browser (https://learn.chatgpt.com/docs/webmcp). A user report says Gemini in Chrome 157 did not call page tools (issue closed, outcome not read: https://github.com/webmachinelearning/webmcp/issues/388). Claude: not verified.
- AI SDK has `Experimental_WebMCPTransport` to consume page tools.

**Poppy (Personal Agent Protocol) 1.0, 14 Nov.** Spec: https://personalagentprotocol.org/docs/1.0/spec . Site publishes `/.well-known/poppy.json`; sign-in is OAuth with the agent's Client ID Metadata Document; APIs are OpenAPI or remote MCP; optional company-agent conversation API and browser sign-in. Backed by Sierra, Meta, Shopify and others (vendor claim: https://sierra.ai/blog/releasing-poppy). No standards body found (not verified). We already have OAuth, CIMD and an MCP server, so a signed-in MCP listing looks small. Not checked line by line against the spec's OAuth requirements (both ES256 and PS384 client assertions, protected resource metadata, scope hints).

**Is there an accepted way?** Offer functions: yes, a remote MCP server with OAuth. WebMCP: add as progressive enhancement in a few read and draft actions, nothing consequential, expect API churn. Poppy: watch; a flagged-off `poppy.json` is a cheap experiment. Embed an agent in a website: no standard. AG-UI is the wire, the widget is yours (or CopilotKit, HeroUI: products).

## 4. Ideas with evidence, and hype
With evidence (preprints and primary docs; none reproduced by us):
- Delegation is the attack surface: same injected text, the change landed in 171/286 runs when the user handed over an artifact ("make the tests pass", "resolve issue #N") and 9/285 when the work was named. LLM judges miss it. https://arxiv.org/abs/2612.26127 . Directly about our factory: plan must name the work; deterministic checks and a person stay the gate.
- Task-scoped authorization contains harm that a broad token does not (0 harmful executions under scoped conditions; does not stop injection): https://arxiv.org/abs/2610.05840 . Supports our approval bound to one exact call.
- Where the injection sits matters (README/TODO followed ~2.6x more often than code or data files, one model): https://arxiv.org/abs/2610.38867
- Delegating to a team can raise obedience to injected text (36% to 73% on one older model): https://arxiv.org/abs/2612.35728
- Tool definitions loaded on demand: in SDKs and protocols now; savings numbers circulating are Anthropic's older ones, not re-verified.
Claims not to build on: Mastra "SoTA on Terminal-Bench" (vendor's own run); Shopify WebMCP speed/cost figures (seen only in a post); "agent swarm / software factory on your phone" launches; "MCP replaced by virtual filesystem" (AgentVFS, mcpfs: interesting, no independent evidence); "one harness protocol" (UHP).

## 5. Bookmarks that matter
- https://x.com/aisdk/status/2125289351483654257 AI SDK consumes WebMCP page tools.
- https://x.com/shadcn/status/2125396779591925850 working demo: UI components that ship their own WebMCP tools.
- https://x.com/sarah_edo/status/2112167393044672954 Google's WebMCP skill (security, consequential flows) and TypeScript types.
- https://x.com/wesbos/status/2121317210354303004 where WebMCP pays off: fast voice control of an editor.
- https://x.com/SierraPlatform/status/2121296788766519431 Poppy 1.0.
- https://x.com/ClaudeDevs/status/2125289794871963935 Skills over MCP and Tasks in Claude.
- https://x.com/RhysSullivan/status/2125320816418316589 an MCP server distributing skills, in practice.
- https://x.com/aisdk/status/2110785290885538113 MCP Events in AI SDK (their storage adapter is Vercel Connect).
- https://x.com/aisdk/status/2131132617680736649 compaction helpers.
- https://x.com/aisdk/status/2113669323483128111 Web Fetch tool.
- https://x.com/hero_ui/status/2128857871089615133 embedded site agent rendering the site's own components.
- https://x.com/haakamaujla/status/2107520017122443267 "sign in" for agents (vendor identity provider; watch only).
- https://x.com/bunjavascript/status/2134049880582865239 Bun 1.5.

## Limits of this check
Release notes of TanStack packages between our version and newest, read-excel-file, postgres and unpdf were not read in full. MCP client support matrix renders blank cells in text form, so I claim support only where a link or product doc shows it. WebMCP in Claude and Poppy governance not verified. X searches are pointers only. 13 bookmark searches used (limit 15). I ran 14 X searches, 2 over the limit of 12 (my counting error); all read-only.
