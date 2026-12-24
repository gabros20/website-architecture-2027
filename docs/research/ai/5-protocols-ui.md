# 5. Protocols and the chat interface in the browser

Checked 24 December 2026. **Verified** = I read the source, doc or registry. **Claimed** = a vendor or post says so. **View** = my judgment.

## Recommendation

Protocols:

1. **MCP: both sides.** Calling others starts at level 2; serving our own tools is optional from level 2. Use spec 2026-07-28 (stateless), `@modelcontextprotocol/server` 2.6.0 to serve and `@ai-sdk/mcp` 2.0.122 to call (runner-up: `@modelcontextprotocol/client` 2.6.0, when tasks or finer OAuth control are needed).
2. **OAuth for our MCP server: Better Auth** with `@better-auth/mcp` + `@better-auth/cimd`, not hand-written and not a second identity service.
3. **Agent Skills and AGENTS.md: support.** They are files, no dependency (levels 3 and 5).
4. **Own event log and event types as the internal contract.** AG-UI 1.0 is an adapter written when an outside client needs it, not the storage format.
5. **A2A at level 4 only**, as an edge adapter. **ACP** means Zed's Agent Client Protocol; optional at level 5. **A2UI: leave out.** **MCP Apps: optional, level 2 and later, off by default.**

Chat interface:

6. **Write the thread, composer, tool cards and approvals ourselves** in plain CSS. State comes from **AI SDK `useChat`** over its UI message stream at levels 1–2 (27 KB gzip with transport). From level 3, where runs outlive the request, use our own reducer over a cursor-based event log. Runner-up: our own reducer from level 1.
7. **Streaming Markdown: `marked` lexer (21 KB) + our own React renderer of its tokens**, memoised per block, no `innerHTML`, strict link and image rules. Add `remend` (11 KB) only if our tail handling is not enough. Runner-up: `react-markdown` + `remark-gfm` (51 KB). **Not Streamdown** (199 KB, requires Tailwind).
8. **Lazy-load** highlighting, maths and diagrams. Code: `sugar-high` (12.5 KB) by default, Shiki (65 KB core + about 16 KB a language) if fidelity matters. KaTeX (78 KB) only on opt-in. Mermaid off.
9. **Long threads: `content-visibility: auto` and paged history**, no virtual list by default.

## Comparison tables

### Protocols

| Protocol | Current revision, governance | JS/TS package (weekly npm downloads, 16–22 Dec) | Us | Level |
|---|---|---|---|---|
| MCP | 2026-07-28; Agentic AI Foundation (Linux Foundation) | server 2.6.0 (43.6 M), client 2.6.0 (26.2 M); v1 `sdk` 1.32.3 (102 M), maintenance | serve + call | 2+ |
| MCP Apps | spec 2026-01-26, MCP extension | `ext-apps` 2.2.0 (13.6 M) | render (optional) | 2+ |
| A2A | 1.0.1 (28 May 2026); joined AAIF August 2026 | `@a2a-js/sdk` 1.3.0 (7.5 M) | serve + call | 4 |
| Agent Client Protocol (Zed) | wire version 1, v2 in beta; Zed + JetBrains | `@agentclientprotocol/sdk` 2.16.0 (9.3 M) | call or serve coding agents | 5, optional |
| Agent Communication Protocol (IBM BeeAI) | **repo archived**, last push Aug 2025 | `acp-sdk` 1.0.3, Aug 2025 | no | none |
| AG-UI | 1.0; CopilotKit-led | `@ag-ui/core` 1.0.7 (9.8 M) | adapter, optional | 2+ |
| A2UI | 1.0 spec; Google origin, now `a2ui-project` | `@a2ui/react` 0.17.2 (0.7 M) | no | none |
| Agent Skills | open spec, Anthropic origin | none needed | load | 3+ |
| AGENTS.md | AAIF | none needed | ship in template; read at level 5 | all |

Licences: SDKs Apache-2.0 except v1 MCP `sdk`, `ext-apps`, AG-UI (MIT). The MCP spec repo is moving from MIT to Apache-2.0 (its LICENSE says so).

### Browser sizes (gzip, minified)

Source for every number: `deno.bundlejs.com` lookups on 24 Dec 2026, tree-shaken to the named export where possible. These are upper bounds per library: shared dependencies (zod) are counted in each and may or may not include React peers. Re-measure in the real build.

| Item | KB |
|---|---|
| `@ai-sdk/react` 4.0.216 `useChat` + `ai` 7.1.20 transport | 27 |
| `ai` stream reader only | 20 |
| `@tanstack/ai-react` 1.5.0 `useChat` + SSE adapter | 68 |
| `@ag-ui/client` 1.0.7 `HttpAgent` | 86 |
| `ext-apps` 2.2.0 `AppBridge` (lazy) | 59 |
| `streamdown` 2.8.4 | 199 |
| `react-markdown` 10.1.0 / + `remark-gfm` | 37 / 51 |
| `marked` 18.4.4 lexer | 21 |
| `micromark` + GFM (HTML string output) | 21.5 |
| `markdown-it` 15.2.1 | 43 |
| `streaming-markdown` 0.2.15 (DOM builder) | 4.4 |
| `remend` 1.5.3 | 11 |
| `sugar-high` / Shiki core + JS engine / TS grammar | 12.5 / 65 / 16 |
| `katex` 0.19.1 | 78 |
| `virtua` / `@tanstack/react-virtual` / `use-stick-to-bottom` | 4.2 / 13.5 / 2.7 |
| `@assistant-ui/react`, `@copilotkit/react-core` | **not measured** (lookup service failed twice) |

### Chat UI options

| Option | Licence, version | Fit | Verdict |
|---|---|---|---|
| AI SDK UI | Apache-2.0, 4.0.216 | Headless, approvals and tool parts in the protocol, Bun/Vercel/any server | adopt the hook and protocol |
| Own reducer | ours | Exactly our event log | adopt from level 3 |
| TanStack AI React | MIT, 1.5.0 | Speaks AG-UI natively; 68 KB; younger (3.4 k stars) | runner-up if AG-UI becomes the contract |
| assistant-ui | MIT, 0.15.45 (pre-1.0) | Good primitives; depends on Radix, zustand, `assistant-cloud` | leave out: many dependencies |
| AI Elements | 1.9.1 | shadcn + Tailwind; README says it is **deprecated**, moving into shadcn | leave out |
| CopilotKit | MIT, 1.93.1 | Framework with its own runtime; 11 MB unpacked package | leave out |

## Part A: details

### MCP

**What changed in 2026-07-28** (verified, [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)):
- No `initialize` handshake, no `Mcp-Session-Id`. Every request carries version and capabilities; servers must implement `server/discover`.
- State across calls is an explicit handle passed as a tool argument. A handle is not authorisation: check the owner on each call.
- No SSE resumability: a broken stream means re-issuing the request. So write tools need idempotency keys.
- Server-to-client asks (elicitation) are now "input required" results that the client answers by retrying the call. This maps well onto a paused run.
- Tasks left the core and became an extension (poll `tasks/get`, answer `tasks/update`, `tasks/cancel`). The SDK's server side is marked experimental and the in-memory store needs one long-lived process; we would write a Postgres `TaskStore` ([SDK docs](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tasks.md)).
- Roots, Sampling, Logging and Dynamic Client Registration are deprecated. Do not build them.

**Smallest server:** `createMcpHandler(factory)` returns a web `fetch` handler, one fresh server per request, so it mounts in a TanStack Start or Next route, on Bun, Vercel or a VPS with no session store ([docs](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md)). We must add, because the handler does neither: `Host` and `Origin` validation (`hostHeaderValidationResponse`, `originValidationResponse`) against DNS rebinding, and bearer verification (`requireBearerAuth`) with the audience check. `mcp-handler` 2.6.0 is an extra Next wrapper we do not need.

**Smallest client:** `@ai-sdk/mcp` lists tools straight into the AI SDK loop and declares `2026-07-28` with fallback to older revisions (verified in `packages/mcp/src/tool/types.ts`). Support **remote HTTP servers only** in the web app. stdio servers are local processes: running a user's command on our server is remote code execution; allow them only inside a sandbox.

**Gaps in that client** (verified by searching `mcp-client.ts` and `oauth.ts` on `main`, keyword search only): it handles the "input required" round trip for **form elicitation only** and throws on other input requests (so URL-mode elicitation is unsupported), and I found no tasks calls and no Client ID Metadata Document option in those two files; `iss` is handled. If level 2 must connect to third-party servers that need OAuth without DCR, spike this first and be ready to use `@modelcontextprotocol/client` for the connection.

**Authorization** ([spec](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)): server is an OAuth 2.1 resource server, must publish RFC 9728 metadata and reject tokens not issued for it. Client must use PKCE, send `resource` (RFC 8707), validate `iss` (RFC 9207), key credentials by issuer. Registration order: pre-registered, then Client ID Metadata Document (our app hosts a small JSON at an HTTPS URL), then DCR as legacy fallback, then manual entry.

**Can Better Auth 1.7 be the provider? Yes** (verified, [MCP plugin](https://www.better-auth.com/docs/plugins/mcp), [CIMD](https://www.better-auth.com/docs/plugins/cimd); `better-auth`, `@better-auth/mcp`, `@better-auth/cimd` all 1.7.32, MIT). It serves authorize/token, both metadata documents, PKCE, consent and resource binding, and has a `mcp-2026-07-28` profile. Conditions: the `jwt` plugin is required and its `/token` route and header must be disabled (same signing key as access tokens); we build the consent page; DCR stays off unless some client we care about needs it; `mcp()` replaces `oauthProvider()`, do not register both. **Catch for our stack:** the bundled SSRF-safe fetcher is `@better-auth/cimd/node`; the docs say Bun and other runtimes "must inject an equivalent transport". Whether the Node one behaves correctly on Bun 1.5 is **untested** and needs a spike. History: several OAuth advisories in 2026, including `oauth-provider` code reuse and refresh races (31 May, high) ([advisories](https://github.com/better-auth/better-auth/security/advisories)). Pin and watch.

**MCP Apps** (verified, [overview](https://github.com/modelcontextprotocol/ext-apps/blob/main/docs/overview.md)): a server ships HTML as a resource, the host renders it in a sandboxed iframe and talks over `postMessage`; CSP is declared by the server. As host we need a sandbox page on a **separate origin**, CSP built from the declared domains, and approval for tool calls the iframe makes. Worth it only once the artifact/preview sandbox exists, which it can reuse. Serving UI from our own server is a small addition. Tools must still return text for hosts without UI.

**Registry:** still preview; API frozen at v0.1, GA not announced ([README](https://github.com/modelcontextprotocol/registry), verified). Do not depend on it. Let users paste a URL; optionally offer a short curated list in one config file.

**SDK security record** (verified, [advisories](https://github.com/modelcontextprotocol/typescript-sdk/security/advisories)): between 30 Sep and 15 Oct 2026 several high ones: client sending credentials to a server-chosen authorization server, cross-client message leakage from shared instances, no request body or batch limit, memory exhaustion in validation. Stay current, create one server per request, cap body size in Caddy too.

### A2A

Verified: agent card at `/.well-known/agent-card.json` (optionally JWS-signed), three transports (JSON-RPC, HTTP+JSON, gRPC), operations such as `SendStreamingMessage`, `GetTask`, `SubscribeToTask`, push notification configs ([spec](https://a2a-protocol.org/v1.0.0/specification/), [JS SDK](https://github.com/a2aproject/a2a-js)). The SDK has Postgres task stores (Kysely peer) and a v0.3 compatibility layer; its server helpers are Express-oriented.

View: our own subagents and teams do **not** need A2A; inside one app they are function calls and database rows. A2A earns its place only across a trust boundary. Smallest implementation: serve an agent card and JSON-RPC send/get/cancel/stream mapped onto our run table, with our OAuth; as a client, call a configured allowlist of agents. Skip gRPC, push notifications (an outbound SSRF surface) and v0.3.

### The two ACPs

**Agent Client Protocol** (Zed, governed with JetBrains) standardises editor-to-coding-agent over JSON-RPC, mainly stdio ([repo](https://github.com/agentclientprotocol/agent-client-protocol)). Active: releases on 22 Dec 2026. It matters only at level 5: one client that can drive Claude Code, Codex or others inside a sandbox. **Agent Communication Protocol** (IBM BeeAI) is archived ([repo](https://github.com/i-am-bee/acp)); ignore it. I matched the owner's "ACP" to Zed's with fair confidence; if they meant agent-to-agent, A2A is the answer. (I did not research the commerce protocol that shares the initials.)

### AG-UI and A2UI

**AG-UI** (verified, [spec 1.0](https://docs.ag-ui.com/spec/1.0/index.md)): a POST with run input, an SSE stream back; event families for runs, text, tool calls, reasoning, shared state (snapshot + JSON Patch), activity, **subagents**, interrupts/resume. It is the best-shaped public event vocabulary and worth copying ideas from. But `@ag-ui/client` brings rxjs and 86 KB, and our contract also needs run ids, cursors, approvals bound to arguments and versioning under our control. Smallest correct support: a server endpoint that translates our events to AG-UI. Do not ship their client.

**A2UI**: agent describes UI as data against a component catalogue. Its React renderer pulls `lit`, signals and `markdown-it`, at 0.x. View: typed tool results rendered by our own components give the same safety with no protocol.

### Agent Skills and AGENTS.md

A skill is a folder with `SKILL.md`: YAML `name` (64 chars, lowercase and hyphens, equals folder name) and `description` (1024 chars), optional `license`, `compatibility`, `metadata`, experimental `allowed-tools` ([spec](https://agentskills.io/specification)). Smallest loader: at run start put name + description in a stable prompt block (keeps the prompt cache), a `read_skill` tool returns the body and referenced files. Treat third-party skills as dependencies; run their scripts only in the sandbox; `allowed-tools` never grants anything by itself. AGENTS.md is plain Markdown with no schema: ship one per template, and at level 5 read it from the target repository as untrusted project instructions.

### Security checklist (MCP and remote agents)

Based on [MCP security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices); controls are my view.

| Risk | Control |
|---|---|
| Tool poisoning (hostile descriptions or results) | Per-user enabled tool list; store a hash of each tool's name, description and schema and re-approve on change; prefix names by server; results marked untrusted; approval for write tools; ignore server-declared "read only" hints for authorisation |
| SSRF from a user-supplied URL (MCP, OAuth metadata, A2A card, webhooks) | One guarded fetch in one file: HTTPS only, resolve once, reject private and special ranges, pin the address, no redirects, size and time limits. "Check DNS then `fetch`" is not enough (Better Auth docs say the same). Optionally an egress proxy. Bun behaviour: spike |
| Token storage | Row per (user, server, issuer), encrypted at rest with a server key, never sent to browser or model, redacted in traces, deleted on disconnect |
| Confused deputy | Never pass a client's token downstream; audience check; if we proxy a third-party OAuth, show per-client consent |
| DNS rebinding | Host and Origin allowlists on our endpoint |
| Elicitation | Never collect secrets in form mode (spec MUST NOT); URL mode, shown to the user with the full domain |
| Hostile authorization URL | Allow only `https:` before redirecting |

## Part B: the chat interface

### State and transport

AI SDK's [UI message stream](https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol) is SSE with typed parts, including tool approval request/response, data parts, steering and abort (verified). Its [stream resume](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams) **requires Redis** plus `resumable-stream` and two endpoints (verified). That breaks "one server with Docker and Postgres". So: persist events in Postgres with a per-run sequence, let the client subscribe after its last cursor, send a snapshot if the cursor is gone. A closed connection must not cancel the run; Stop is its own call. The reducer is a few hundred lines and is the one place to change (my estimate).

`ai` has had security advisories in 2026 in its harness packages (sandbox, coding-agent relays), not in the UI hooks, in the six latest I listed.

### Markdown

- **Streamdown**: good ideas (block memoisation, closing unfinished syntax, `rehype-harden`), but the package depends on the whole unified chain, `marked`, `tailwind-merge`, and needs a Tailwind `@source` line. Fails two house rules.
- **react-markdown**: safe by default (no raw HTML), but re-parses; with memoisation per block it is fine. Good runner-up.
- **Own renderer on `marked.lexer`**: lex, keep finished blocks as memoised components keyed by position and raw text, re-lex only the unfinished tail. Tables and code come from the lexer; maths needs a small extension. Render tokens to React elements; raw HTML tokens are shown as text. AI SDK's [cookbook](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization) and Streamdown use the same block idea.
- **`streaming-markdown`**: tiny and append-only, but 0.2.x, last publish May 2025, writes DOM outside React.

**Safety rules, whatever the parser:** allow `https:`, `http:`, `mailto:` links only; show the real domain and add `rel="noopener noreferrer"`; **never load remote images from model output** (render a link; allow only our storage origin), because an image URL can carry conversation data away with no click; no link previews fetched automatically; set CSP `img-src` and `connect-src` as the backstop; same rules for tool output and artifacts.

**Speed:** I measured none (no installs allowed). The design point is that cost must depend on the size of the tail block, not of the answer; also apply deltas at most once per animation frame. Test with a 50 k-character answer in Playwright before deciding the runner-up is not needed. One very long code block or table stays one block: skip highlighting until it closes.

### Long conversations, accessibility, mobile

- `content-visibility: auto` with `contain-intrinsic-size` on old messages: Chrome 85, Safari 18, Firefox 125 ([BCD](https://github.com/mdn/browser-compat-data), verified). Keeps find-in-page and copy, which virtual lists break. Add paging ("load earlier"); add `virtua` (4 KB) only if a measured thread is slow.
- Scroll anchoring: CSS `overflow-anchor` is Chrome 56, Firefox 66, **Safari only from 27** (verified). Write a small stick-to-bottom hook (follow only when already near the bottom, stop on user scroll, show "jump to latest"); `use-stick-to-bottom` (2.7 KB) is the alternative.
- Screen readers (view): do not put `aria-live` on the streaming text. Keep a separate polite status region that says "answering", announces finished paragraphs or the finished answer, and announces approval requests; approvals are real buttons and receive no forced focus steal while the user types.
- Mobile keyboard (view, not verified on devices): composer in normal flow at the bottom of a `100dvh` column, 16 px input text to avoid iOS zoom, `interactive-widget=resizes-content` for Android, `visualViewport` fallback for iOS; Enter inserts a newline on touch.

### Tool calls, approvals, plans, several agents

What established products do (**my general knowledge, not re-checked today**): Claude, ChatGPT, Claude Code, Cursor and similar collapse each tool call to one line with a status and expand on demand; group consecutive reads; keep approvals inline with the exact action and arguments and offer once / always for this tool; show a plan as a checklist that updates in place; show each subagent as one card with its current step, time and cost, opening into its own transcript; put parallel agents in a side list, not interleaved in the thread; put artifacts in a side panel; show a persistent Stop and let the user send a steering message while a run works.

Smallest data model that supports all of this: every event carries `runId`, `seq`, optional `parentRunId` and `agentId`; parts are `text`, `reasoning`, `tool` (state: input, waiting for approval, running, done, error, denied), `plan`, `artifact`, `subagent`. An approval is bound server-side to tool, arguments hash, user and expiry.

## Not verified

- Sizes of assistant-ui and CopilotKit; all sizes are from one lookup service, not from our build; whether React or zod is counted differs.
- No parser speed measurement, no screen reader or device test.
- `@better-auth/cimd/node` and an address-pinning fetch on Bun 1.5.
- Which real MCP clients still need DCR.
- `@ai-sdk/mcp` gaps (tasks, CIMD, URL elicitation) come from a keyword search, not a full read or a run.
- Product behaviour descriptions are from memory.
- ACP version 2's stability date; A2A production adoption beyond download counts (CI and dependency installs inflate all these numbers).
