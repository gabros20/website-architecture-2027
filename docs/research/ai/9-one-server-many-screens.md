# CopilotKit apps: one server, many faces (read 24 Dec 2026)

Marks: **read** = seen in the code or its docs, nothing was run. **opinion** = my judgement. Paths are relative to each repo.

## 0. Before anything: what is in the repos

- **read** The public OpenBot has no server source: `git ls-files server` gives 0 files. The backend ships "as signed images and Helm charts" (openbot/README.md:102, docker-compose.yml:143). The server's checks run on a pull request from outside this repo (openbot/CONTRIBUTING.md:29-47).
- **read** It also needs CopilotKit Intelligence, separately licensed, for conversations and memory (openbot/README.md:103, :113-119).
- **read** openduet vendors an older full copy (openbot/CHANGELOG.md:374 is 0.2.0, public is 1.3.3). Server claims below come from that snapshot and may be out of date.
- **opinion** "Open source backend" is not a safe assumption about today's OpenBot.

## 1. Server and screens, and what a skin is

**The line is an HTTP API with a written contract.**
- **read** OpenAPI files under `openbot/api/`, clients generated from them for web, mobile, extension (openbot/package.json, `api:generate`).
- **read** A test fails any client that calls the server by hand instead of through the generated client (openbot/api/client-boundary.test.ts:18-38), with a named allow list (api/client-boundary.allow.ts).
- **read** Order of change is fixed: contract, then server, then screens (openbot/AGENTS.md:9). Released clients keep working 12 months.

**A skin is a small object, chosen per account at run time.**
- **read** Fields: `id`, `name`, `description`, optional `Frame` (replaces the sidebar around every page), `botLook`, `screens` (openbot/app/src/skins/types.ts:15-37). "A skin adds no endpoint" (:34).
- **read** Frame is swapped in one place (app/src/routes/_authed/_app.tsx:51-64). Extra screens share one route, `/s/$screen`, unknown ones go home (app/src/routes/_authed/_app/s/$screen.tsx).
- **read** Adding one touches: its folder, `registry.ts`, `SKIN_IDS` (shared/user-preferences.ts:13), the API enum (api/openapi/accounts.yaml:2069), `skins.css`. An inline script sets it before first paint (app/index.html:65-68). Removed ids fall back to the default (app/src/skins/store.ts, `reconcileSkin`); a renamed one keeps a map (shared/user-preferences.ts:33).
- **read** Size: skins are about 6,400 lines (openfuse 2,149, opendots 2,056, openduet 1,846) against about 376,000 lines of non-generated app code. Under 2% differs.
- **read** Removing is not a build option: all skins ship in every build (static imports, app/src/skins/registry.ts:2-4).

**What merging three apps cost.**
- **read** Features with no server behind them were dropped (openbot/CHANGELOG.md:10666-10667; app/src/skins/opendots/index.ts:7-10).
- **read** Later the skins also lost their own colours: "One set of colors, skins included" (CHANGELOG.md:3755).
- **read** OpenDuet as a product had been a vendored fork with its own server folder (openduet/openbot/server/src/openduet/, 17 files) wired into the core as one more `openduet?:` option (server/src/app.ts:459). Its own README hoped OpenBot fixes "can still be brought in" (openduet/README.md:158).
- **opinion** The fork lasted only weeks before being folded back. A copy with code wired into the core does not stay a copy for long.

**Per deployment, without code:** a "tenant package" folder (brand, agents, channels, model, skills; openduet/openbot/examples/openduet). Theme CSS may set only approved variables in `:root` and `.dark`, no `url()` or `@import` (openbot/docs/configuration.md:2270).

## 2. Embedding it in another app

The three smaller apps have no embedding. OpenBot does: "embedded sign-in" (openbot/docs/configuration.md:1149-1256).

- **read** Not an iframe, not a script tag, not a published package. The host calls `configureEmbed({apiBaseUrl, getAssertion, onSignedOut})` or sets `window.__OPENBOT_EMBED__` (app/src/lib/embed/config.ts:10-14, :72). The app package is private (app/package.json), and I found no library build (app/vite.config.ts:573 builds pages only).
- **opinion** So the host has to build or serve OpenBot's whole app. It is "our app under your login", not a widget.
- **read** Who is asking: the host signs a JWT, checked against its JWKS. At most 300 s, `jti` accepted once (configuration.md:1157-1169). It is traded for a normal session cookie at `/api/auth/embed/session`; on 401 the page asks for a new one, once (app/src/lib/embed/session.ts:123, :187).
- **read** The person is `issuer + sub`, never email; a clash of email is refused (configuration.md:1228-1231). Removal is lasting and by API (:1218-1224). A different person in the same browser ends the old session (:1241).
- **read** Native clients skip the cookie and send the token as Bearer to `/api/v2` and `/api/copilotkit`. A bearer token must not carry the session `typ`, so a leaked one cannot buy a long session (:1160-1164).
- **read** CORS and cookies: allowed origins listed by name, never `*`; cookie `lax` on the same site, `none-partitioned` across sites (configuration.md:1183-1191).
- **read** Allowed host pages are trusted for *all* sign-in routes (:1238-1239).
- **read** Cost: 27 app source files outside `lib/embed` know about it; a test bans relative `/api/` addresses (app/src/lib/embed/relative-api-paths.test.ts:4-12); Better Auth, sockets and downloads each needed their own rewrite (lib/auth/client.ts, lib/socket-url.ts:65, lib/downloads.ts:43).
- **read** It broke in releases: 1.2.8 and 1.2.9 signed nobody in because refusals lacked CORS headers (CHANGELOG.md:2344-2352); later, revalidation answers dropped them and the app said "You're offline" (:689).
- **read** AG-UI is mainly the other direction (bring your agent). The runtime endpoint `/api/copilotkit` is usable by clients, with cookie or Bearer.
- **read** Anonymous visitors: none. Every token needs `email` and `sub`. Rate limits are per person, API key and organization, per server, not per address (configuration.md:200; api/openapi/common.yaml:75-86).

The small apps, for contrast:
- **read** opendots: one owner; optional Bearer owner token; refuses unknown Host, other Origin, `Sec-Fetch-Site: cross-site`, and non-JSON writes (opendots/src/server/app.ts:40-95).
- **read** openfuse: origin allow list with credentials, plus an in-memory limit per address, trusting proxy headers only when told (openfuse/apps/server/src/app.ts:54-79; rate-limit.ts:73-90).

## 3. How features plug in and are left out

- **read** No plugin registry for features. The server builds stores and passes them in; a route is mounted `if` its store was given (openduet/openbot/server/src/app.ts:1425, :1440).
- **read** **Where it costs too much:** `createApp` takes 1 required and 38 optional positional arguments (app.ts:234-480), and the call spans about 230 lines (server/src/index.ts:2563-2792). Order is the only thing that names an argument.
- **read** Turning things off is env switches and compose profiles (docker-compose.yml:126, :544, :748). The configuration doc is 2,464 lines, compose 930, `.env.example` 735.
- **read** 15 agent framework folders behind one protocol (AG-UI), one image each, listed in one JSON (openbot/shared/harnesses.json). The price: shared rules exist twice, in Python and TypeScript (shared/model_retry.py and model-retry.ts; model_call_policy.py and model-call-policy.ts, about 5,200 lines together).
- **read** Good: one rule for "this feature can be missing", with three states (not set up, turned off, on) and one place for the words (openbot/shared/feature-gates.ts:1-20). The server says what is not set up; screens do not guess.
- **read** Good: the parity rule. Whatever a built-in bot can do must work for a stock AG-UI agent, proven in the end-to-end test (openbot/AGENTS.md:76).

## 4. Take, warn, and attack

**Take (opinion)**
1. A test that fails any screen calling the server outside the door. Cheap, and it answers our "the door breaks silently".
2. A test that bans relative `/api/` addresses in the browser part. We will forward under `/ai/*`, so one `/api/...` hits the host site. Same bug class as theirs.
3. The door says which features this deployment has; element and panel hide the rest.
4. Looks as data: `{frame, screens}` over the same endpoints, no new endpoint, unknown id falls back. Good for element versus panel versus full pages.
5. Run one test of the door from a page that is not ours, including refusals. Their breakage was only in error and revalidation answers.

**Warnings**
- **opinion** Forks do not stay merged. `bun run add` is a one-way copy too: say how a project gets a later door fix, or say that it does not.
- **opinion** Do not wire features in as a growing list of optional arguments.
- **opinion** Do not promise skins that need a server feature the deployment lacks.

**Attack: the weakest point is "Who is asking" number 3, forwarding your app's cookie.**
- **read** Our 4-react-spa also supports an API on another origin (`VITE_API_URL`, templates/4-react-spa/AGENTS.md:78) and token logins "kept in memory" (:88).
- **opinion** In both layouts no usable cookie reaches `example.com/ai/*` (a cookie of `api.example.com` without `Domain` is not sent to `example.com`; a token in memory is not a cookie). So the row "the person your API knows" works in only one layout, and phone apps in the table get nothing.
- **opinion** Where it does work, the AI server receives the whole session: every cookie on the site, able to act as the person on your API. A bug or a log line there leaks logins.
- **read** OpenBot forwards one named cookie only, shape-checked (openduet/openbot/server/src/auth/organization.ts:61-69, :82), and for embedding uses a short signed token instead.
- **opinion** Change: make the main way a short signed token from the host's API (public keys, so still no shared secret): under 5 minutes, known by `sub`, sent as Bearer, works across origins and on phones. Keep cookie forwarding as the shortcut, forwarding only a cookie named in the setting. Add: what happens on sign-out, on a changed person, and how long an answer is cached.

**Second gap: the door loses a protection that server functions have.**
- **read** Our Origin check covers only server functions (templates/6-ai-chat/src/start.ts:23-27). Routes get only the `Sec-Fetch-Site` check (:31-36), which lets through a browser that sends none.
- **read** The check compares the Origin host with the AI server's own host (:26).
- **opinion** Moving list, stop and delete to routes drops the Origin check, and copying it as is would refuse every write where the forward changes Host. The door needs its own rule: the site's public address from a setting, JSON bodies only. OpenBot's rule is a good model (openduet/openbot/server/src/auth/same-origin.ts:17-45).

**Confirmed by their code (opinion):** same address over CORS (their CORS path broke twice); no third template or split package (their fork came back); visitors and the `learn` step have no model in any of the four, so treat them as unproven.
