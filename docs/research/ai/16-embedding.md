# Chat on an existing website: research and attack on the design (24 Dec 2026)

Attacks `docs/ai-in-existing-projects.md`. **[read]** = official docs or source opened today. **[opinion]** = judgement or inference. **[unmeasured]** = needs a real deployment.

## Verdict, weakest first

1. **Who the visitor is by address, and rate limits.** §6 "Vercel hides the visitor's address" is wrong as a general statement, and the real trap is different: behind two proxies, every visitor can land in one bucket.
2. **`learn` from a sitemap** does not work for `0-single-html` (no sitemap) or a client-rendered `4-react-spa` (empty HTML).
3. **Signing up later:** Better Auth deletes the anonymous user after linking; conversations must be moved first, and with email confirmation the link often never happens.
4. **Netlify** is missing and cannot hold a stream longer than 26 s.
5. **The legal duties** (say it is AI, notice, retention, delete) are not in the order of work.

## 1. Same address by forwarding

| Host | Stream | Time limit | Visitor address at the AI server |
| --- | --- | --- | --- |
| Vercel rewrite | Not documented. `text/event-stream` is not on the compression list, which "is not exhaustive" [unmeasured] | 120 s | Non-Vercel origin: `x-real-ip`, `x-forwarded-for`. Vercel origin: see below |
| Caddy | Flushes SSE at once | none by default | `X-Forwarded-For`, incoming value ignored unless trusted |
| Cloudflare Worker | Body passes through; no duration limit while the client is connected | 10 ms CPU free (waiting does not count) | Worker sets it (see below) |
| Netlify | Not documented | **26 s** | Not verified |

- [read] Vercel: external rewrites forward `x-real-ip`, `x-forwarded-for`, `x-forwarded-host`: "You don't need to add your own headers". https://vercel.com/docs/routing/rewrites
- [read] Vercel also: behind a proxy it **overwrites** `X-Forwarded-For` and does not forward external IPs (Enterprise "trusted proxy" excepted). https://vercel.com/docs/headers/request-headers . [opinion, unmeasured] So a second Vercel project probably sees the first one's address. §8 should measure exactly this.
- [read] Timeout: "allowed to process an HTTP request… maximum 120 seconds"; the error page says "does not respond within". Neither says "for the next byte" as §4 does. [unmeasured] Test a 5-minute stream with the 5 s heartbeat. https://vercel.com/docs/limits#proxied-request-timeout
- [read] Trusted path exists: a `routes` transform sets a secret header from an env var on every rewrite; `set` replaces what a visitor sent. https://vercel.com/docs/routing/rewrites#restricting-your-origin-to-vercel-traffic
- [opinion] To pass the address Vercel-to-Vercel: Routing Middleware on the site copies `x-real-ip` into `x-visitor-ip` and adds the secret. Middleware can replace request headers (https://vercel.com/docs/routing-middleware/js-reference); that this survives an external rewrite is [unmeasured]. It costs function invocations (1M on Hobby) and has a 4 MB body limit [read].
- [read] Cloudflare: to an origin not proxied by Cloudflare the Worker can set `CF-Connecting-IP`; to another Cloudflare zone it is replaced by `2a06:98c0:3600::103`. So send your own header plus a secret. https://developers.cloudflare.com/fundamentals/reference/http-headers/
- [read] Netlify: proxy rewrites time out after 26 s; `signed =` adds an HMAC JWS header `x-nf-sign` (origin proof). https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/
- **Caching trap** [read]: Vercel projects created since 6 Apr 2026 cache external rewrites when the origin sends cache headers. Netlify also caches. Responses with `Set-Cookie`, `private` or `no-store` are not cached by Vercel. `sse.ts` already sends `private, no-store, no-transform`; every new door address must send `private, no-store` too. Make it a test. https://vercel.com/docs/caching/cdn-cache
- **Compression trap** [read]: Caddy's `encode` skips responses with `no-transform` (source: modules/caddyhttp/encode/encode.go); Cloudflare honours it too. Keep it. Next.js rewrites (self-hosted `next start`) **buffer SSE when gzip is on**, open issue: https://github.com/vercel/next.js/issues/102264 . So "beside a Next.js app" must forward with a Route Handler, or set no-transform and test it.
- **Body size** [read]: Cloudflare Free 100 MB; Vercel Functions 4.5 MB (if the AI server is one); rewrite limit itself not documented.
- **Cookies** [read]: Better Auth's own docs recommend exactly this proxy for Safari (https://www.better-auth.com/docs/concepts/cookies). That `Set-Cookie` passes each host unchanged is [unmeasured]; keep cookies without `Domain`.
- **Free plans** [read]: Cloudflare 100,000 Worker requests/day, static assets free; with `run_worker_first`, over quota gives 429. Vercel Hobby 100 GB transfer, 10 GB origin transfer. Netlify is credit-based (2 credits per 10,000 requests, 20 per GB).
- **Edge limits on the site's side** [read]: Vercel Hobby has one WAF rate limit rule (per IP, window 10 s to 10 min) and free BotID Basic; Netlify supports `[redirects.rate_limit]` on proxy redirects. [opinion] These sit where the true address is known, so they can be the net §6 says cannot exist. Caddy core has no rate limiter [opinion].

### The bucket problem
- [read] Better Auth 1.7.31 keys limits by IP, default header `x-forwarded-for`; a multi-value header without `trustedProxies` resolves to nothing and **all requests share one bucket per path**. Paths starting `/sign-in` allow **3 per 10 s**, which includes `/sign-in/anonymous`. https://github.com/better-auth/better-auth/blob/v1.7.31/packages/core/src/utils/ip.ts , .../api/rate-limiter/index.ts
- [opinion] If the AI server sees the proxy's address, the whole site gets 3 new visitors per 10 s and 100 requests a minute. A Caddy site in front of a Caddy AI server does this by default. Fix: one setting naming the trusted header, accepted only with the proxy secret; create the visitor inside the chat route (server call), not by forwarding `/api/auth`.

## 2. Embedded chats people use

| Product | Loads | Where it lives | Knows the person | Anonymous and abuse |
| --- | --- | --- | --- | --- |
| Chatwoot | loader 7 KB gz, iframe at page load | iframe | HMAC-SHA256 `identifier_hash` | contact created when the widget loads; per-IP throttles (30 conversations, 60 messages/min); allowed domains |
| Dify | loader 4 KB gz, hidden iframe preloaded at start | iframe | page passes variables, gzip+base64 in URL, unsigned in the script | server side, not checked |
| Onyx widget | ~100–150 KB gz (README) | Lit element, shadow DOM; phone: full screen | shared API key in the page, or `tokenProvider` JWT | key means one shared account; README says set a shared budget |
| Typebot `@typebot.io/js` | 196 KB gz | web components | prefilled variables; no signing found (search only) | not checked |
| DocSearch Ask AI sidepanel | 139 KB gz | element in page | not checked | not checked |
| Flowise embed | 284 KB gz | web component | not checked | **both repos are archived** |
| Vercel Chat SDK web adapter | no screen of its own | your React/Vue/Svelte | `getUser` required, 401 without | left to you |
| assistant-ui, CopilotKit | React, bundled with the app | element | left to the app | left to the app |
| LibreChat | a whole app, no embed found | — | accounts | per-IP message limit, bans |
| Papercups | last push Feb 2024, widget 2021 | — | — | treat as dead |

Sources [read, sizes measured from the public CDN files today]: github.com/chatwoot/chatwoot (app/javascript/sdk/IFrameHelper.js, app/controllers/widgets_controller.rb, config/initializers/rack_attack.rb, app/services/contact_identity/strategies/hmac_strategy.rb); github.com/langgenius/dify/blob/main/web/public/embed.js; github.com/onyx-dot-app/onyx/blob/main/widget/README.md; github.com/FlowiseAI/FlowiseChatEmbed; github.com/vercel/chat/tree/main/packages/adapter-web; github.com/danny-avila/LibreChat/blob/main/.env.example; github.com/papercups-io/papercups.

[opinion] Our "nothing before the click, element in the page, ≤10 KB" beats all of these on weight. 10 KB with safe Markdown, streaming, reconnect and focus handling is tight; make it a measured budget, render links, lists and code only. None offers anonymous-without-row-on-view plus a per-day budget, so keep ours.

## 3. Anonymous visitors, Better Auth 1.7

- [read] Row and session are made only when `POST /sign-in/anonymous` is called; nothing on page view. A second call with an anonymous session is refused. Email is a placeholder `…@anonymous.placeholder.invalid`; name "Anonymous". https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/plugins/anonymous/index.ts
- [read] Linking runs after sign-in, sign-up, callback or verify paths **only when a new session is issued**: `onLinkAccount`, then the anonymous user is **deleted** (unless `disableDeleteAnonymousUser`). With cascading keys, unmoved conversations go with it.
- [opinion] The templates confirm email: sign-up gives no session, and a link opened on another device has no anonymous cookie. So "signing up takes the conversation along" needs a test on that path, or drop the promise. In "beside" mode with your own login there is nothing to link.
- [read] **No clean-up** in the plugin: the 30-day deletion is our job. No limit of its own; only the `/sign-in` rule above.
- [read] `cookiePrefix` renames `better-auth.*` cookies; `trustedOrigins` is checked against Origin/Referer when cookies or fetch metadata are present. https://www.better-auth.com/docs/concepts/cookies , .../api/middlewares/origin-check.ts
- [opinion] Behind the forward: `SITE_URL` must be the public site address or origin checks fail; but the templates also build email links and error redirects from it (auth-options.server.ts:35,74), which then point at pages the site lacks. Visitors mode needs no mail; accounts mode beside a site needs a second setting. Vercel previews of the site hit the production AI server unless refused.
- [opinion] Distinct prefix is right. Both apps' cookies still travel to both (Path=/), so the AI server receives your app's session cookie: in "own login" mode forward only the named cookie, to a fixed URL, never log it; in visitors mode ignore it.

## 4. The site's pages as the source

- [read in repo] `2-astro-vanilla` already builds `llms.txt` and a Markdown twin of every page; `1-vite-vanilla` and `3-astro-react-islands` have a sitemap; `0-single-html` has none; `4-react-spa` renders in the browser.
- [read] llms.txt v2.1 proposes `/llms.txt` as a link list and a `.md` version of pages: exactly the clean input `learn` wants. It is a proposal, not a standard. https://llmstxt.org/
- [read] Astro `getCollection()` gives raw `body` only for Markdown/MDX entries, in no fixed order; text written in `.astro` pages is not in it, and collections are not the published URL list. https://docs.astro.build/en/guides/content-collections/
- [read] `lastmod` is only a hint (https://www.sitemaps.org/protocol.html); our sitemaps omit it.
- [opinion] Order: (1) `llms.txt` with Markdown twins, (2) sitemap with HTML main content, (3) a list of URLs or files given in config. Hash each page to skip unchanged ones, delete missing ones only after a complete, successful run (a half-failed crawl must not wipe the answers). Same origin only. Keep the source URL so answers link it. Exclude drafts and noindex pages by only following what the site lists. No test in CI exists here, so "after each deployment" needs a named trigger: the deploy script, or a daily schedule on the AI server.

## 5. EU duties (no legal advice)

- [read] AI Act Art. 50(1): people must be told they interact with AI unless obvious; 50(5): clearly, at the latest at first interaction, meeting accessibility rules. Applies since **2 Aug 2026**. https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-50
- [read] Digital Omnibus, Regulation (EU) 2026/1744 of 8 Jul 2026: did not move Art. 50(1). It gives systems placed on the market **before 2 Aug 2026** until 2 Dec 2026 for 50(2) marking. That date has passed, so both apply now. https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng
- [read] Commission guidelines: whoever puts a chatbot into service under their own name is its provider, also when built in-house; open source does not lift Art. 50; "assistant" alone, or a line in terms, is not enough; a persistent label near the input is recommended; a helpdesk chatbot is an example that is **not** "obvious". https://digital-strategy.ec.europa.eu/en/policies/guidelines-ai-transparency-obligations
- **Unclear:** what machine-readable marking of streamed chat text is enough under 50(2) ("technically feasible"; Code of Practice is voluntary).
- [read] GDPR: Art. 5(1)(e) no longer than needed; Art. 13 notice when data is collected, including the storage period; Art. 17 erasure. https://eur-lex.europa.eu/eli/reg/2016/679/oj
- [read] ePrivacy Art. 5(3): storing on the device needs consent unless strictly necessary for a service the user explicitly asked for. https://eur-lex.europa.eu/eli/dir/2002/58
- [opinion] A session cookie set at the first question plausibly falls under that exception; one set at page view or used for analytics does not. Whether keeping transcripts needs consent depends on the legal basis and purpose: unclear in general.
- **The template should make possible** [opinion]: a fixed "AI" label plus first line in both languages that the operator cannot remove by styling; a short notice with a privacy link before the first send; a configurable retention (30 days default) that also covers logs and run records; "delete this conversation" for visitors that deletes the rows; export on request by the operator; a documented list of who receives the text (model provider, host); a warning not to type personal data.

## 6. Panels, focus, screen readers, phones

Known failures: the answer streamed token by token into a live region (noise); a region created at the same moment as its text (missed); no focus move on open or return on close; a modal flag on a panel that leaves the page usable; the keyboard covering the input.

- [read] `role="log"` is for chat logs, implicitly polite. A live region must exist, empty, before content changes. https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions , .../Roles/log_role
- [read] Dialog: focus moves in, Escape closes, focus returns to the opener; `aria-modal` only if it really behaves modally. https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- [read] Status changes must be announced without moving focus (WCAG 4.1.3). https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- [read] The keyboard by default resizes only the visual viewport; `interactive-widget=resizes-content` changes that (https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport). MDN compat data 8.1.14 lists it for iOS Safari only from 27.3; `VirtualKeyboard` API is not in Safari.
- [read] In the field: assistant-ui's modal is a non-modal popover that ignores outside press and focus-out (packages/ui/.../assistant-modal.aui.tsx); CopilotKit uses `role="dialog"`, Escape, and a `visualViewport` hook (packages/react-core/src/v2); Onyx's widget.ts showed no live region in a search of that file.
- [opinion] Pattern: a `<dialog>` in both cases. Desktop: non-modal (`show()` or `popover="manual"`; `popover="auto"` would close on any outside click). Phone: `showModal()`, full height in `dvh`, input position from `visualViewport` (the element cannot set the host page's viewport tag). Messages in a list; a separate, pre-existing status region says "answering" and then reads the finished answer once. Never auto-focus the input on a phone before the user opens it. A page of its own stays useful as a link target and fallback, not as the only way.

## Changes to the design

1. Replace the §6 address sentence: per-host forwarder that sends visitor address plus secret; rate limit at the site's edge as the net; test that two addresses get two buckets and a forged header is ignored.
2. Add Netlify to §4: either "not supported for chat" or rely on reconnect every 26 s and test it. Add Next.js forwarding rule (no `rewrites` without a buffering test).
3. §4 `learn`: Markdown/llms.txt first, sitemap second, explicit list third; define the trigger and the safe delete.
4. §4 visitors: move conversations in `onLinkAccount`, test the email-confirmation path, or promise nothing.
5. Add to step 2/3: AI label, notice, visitor delete button, accessibility tests (focus, one announcement per answer, keyboard on a phone).
6. §8 add: Vercel-to-Vercel stream of 5 minutes, address header, `Set-Cookie`; Netlify and Worker the same.

## Not checked

Netlify's client address header and streaming through its proxy; Vercel Hobby's non-commercial terms; DocSearch and Typebot identity and abuse handling; anything on a real deployment.
