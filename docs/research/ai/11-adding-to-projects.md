# How agent stacks get added to projects that exist (read 24 Dec 2026)

Paths: `M:` = mastra, `C:` = vercel/chatbot, `O:` = our repo. **read** = seen in code or docs. **opinion** = judgement. Nothing was built or run.
One slip: I printed `C:.env.example` (placeholders only), though told not to open .env files.

## Verdict (opinion)
Keep "beside, or merged inside". Do not turn the templates into a library. Fix how `bun run add` finds its base and how copies get updates, and harden the public chat.

## 1. Mastra: mounting
- read: adapters are Hono, Express, Fastify, Koa, Elysia, NestJS, Next, TanStack Start (`M:server-adapters/`). No Astro adapter.
- read: they share one abstract class. Routes, auth check and handlers are in it; an adapter supplies params, streaming, response, route and middleware registration (`M:packages/server/src/server/server-adapter/index.ts:1033-1039`). The class file is 2,472 lines.
- read: Next and TanStack Start are not real adapters. Each builds a Hono app and passes the `Request` on (`M:server-adapters/next/src/index.ts:61,113`; `tanstack-start/src/index.ts:72,124`). The two `initApp` bodies are copies.
- read: both use `InMemoryTaskStore` (`next/src/index.ts:108`, `tanstack-start/src/index.ts:119`), so A2A task state does not survive serverless instances.
- read: Mastra's Astro guide does not mount the server. It runs `mastra init`, then an Astro route calls the agent with a constant user id, and needs `output: "server"` plus React ([guide](https://mastra.ai/integrations/frameworks/astro)). The page also offers a prompt that has a coding agent make the changes and wait for OK.

## 2. `mastra init` in an existing project
- read: refuses if `src/mastra` exists (`M:packages/cli/src/commands/init/utils.ts:763`, `init.ts:72`). Writes only there; the host's routes and UI are left to you.
- read: the key is appended to `.env`, or `.env.example` without a key, with no check for an existing line (`utils.ts:667-674`). `AGENTS.md` and `CLAUDE.md` are overwritten when skills or MCP are chosen (`utils.ts:1166,1174`).
- read: it installs packages only with `--example` (`init.ts:95-130`). The sample stores to a local libsql file and DuckDB.

## 3. Cost in packages (npm registry, `latest`, unpacked size of the package alone, not its dependency tree)
| Add | Version | Size | Direct deps |
|---|---|---|---|
| @mastra/core | 1.91.0 | 46.1 MB | 31 |
| @mastra/server (under every adapter) | 1.91.0 | 24 MB | 2 |
| hono / express / next / tanstack-start adapter | | 0.1 MB or less | 2-3 |
| @mastra/client-js | 1.66.1 | 2.7 MB | 6, one is core |
| @mastra/react | 1.19.1 | 2.7 MB | 7 |
| @mastra/pg / libsql | 1.41.1 / 1.35.1 | 3.1 / 2.1 MB | 4 / 1 |
| @mastra/memory | 1.45.0 | 4.8 MB | 8 |
| @mastra/auth-better-auth | 1.1.13 | 0.1 MB | 2 (brings better-auth, libsql dialect) |
- read: the browser client depends on `@mastra/core` and imports runtime values from it (`M:client-sdks/client-js/src/resources/agent.ts:4-6`). Bundle size after tree shaking: not measured.

## 4. Auth, client, storage
- read: a foreign login becomes a person in two calls: `authenticateToken(token, request)` returns a user (`M:packages/_internals/auth/src/provider/index.ts:194`), then `mapUserToResourceId(user)` returns a string that owns the threads (`packages/server/src/server/auth/helpers.ts:585-595`). No user row. An empty id is an error, not a shared bucket.
- read: several providers can be chained (`CompositeAuth`, `provider/index.ts:282`). The Supabase one is a few lines (`M:auth/supabase/src/index.ts:43-51`). The Better Auth one adds the organization plugin always (`M:auth/better-auth/src/index.ts:314`).
- read: with no auth configured, every route is open (`server-adapter/index.ts:801`). With auth, `/api/*` is protected (`auth/defaults.ts:5-6`).
- read: client-js passes `credentials`, custom headers and `apiPrefix` (`client-sdks/client-js/src/resources/base.ts:100`, `types.ts:117,134`).
- read: Postgres storage creates its tables at start unless disabled, or exports the SQL (`M:stores/pg/src/storage/index.ts:138,365-371`). The host's migration tool is not involved.

## 5. Mounted library against beside/merged
- opinion: mounting wins on updates: `npm update` moves the server, and host code stays untouched. It needs a server in the host, gives no screens, and brings its own tables.
- opinion: for static sites and SPAs their answer is "run a second server" too, so our "beside" matches. Ours adds what theirs leaves to you: one address, visitors, screens.
- opinion: take the small part of mounting: the door as `handle(request): Promise<Response>` with no framework imports. That alone would later serve Next "inside" for the server half.

## 6. Public website chat
- read: CORS default is `*` without auth; with auth the origin is reflected and credentials stay off unless origins are listed (`M:packages/deployer/src/server/index.ts:237-262,521`).
- read: Mastra has no anonymous-visitor concept that I found in core or server. Request limits appear only in the NestJS adapter (`M:server-adapters/nestjs/src/mastra.module.ts:53-61`). A cost limit processor exists but is documented as best effort and needs observability storage (`M:packages/core/src/processors/processors/token-cost-control.ts:188-210`).
- read: chatbot makes a guest row on the first page view (`C:proxy.ts:28`, `app/(auth)/auth.ts:92`), checks BotID (`app/(chat)/api/chat/route.ts:11`), limits 10 per IP per hour in Redis, and 10 per user per hour (`lib/ai/entitlements.ts`). The IP limit fails open without IP or Redis (`lib/ratelimit.ts:23-30`).
- opinion: our "row at first question" is better than theirs.

## 7. Copying code: registries
- read: nothing in Mastra or OpenMausBot distributes screens this way. Mastra's nearest thing is `packages/agent-builder`, which merges a template repo into your project on a branch `feat/install-template-<slug>` (`template-builder.ts:362`). Deps added only if missing, scripts prefixed (`:427-447`), env names appended only if new (`utils.ts:511-540`), existing files always skipped (`template-builder.ts:1825-1831`), then an LLM step finishes the merge (`:971`). No migrations, no later updates.
- read: shadcn items carry files with targets, `dependencies`, `registryDependencies`, `envVars` (existing values never overwritten) ([schema](https://ui.shadcn.com/docs/registry/registry-item-json)). Existing files need `--overwrite`; `--dry-run` and `--diff` preview ([CLI](https://ui.shadcn.com/docs/cli)). No recorded version or base: updating edited files is a per-file diff that you or your agent merge ([skill](https://github.com/shadcn-ui/ui/blob/main/skills/shadcn/SKILL.md)). No database migration field in the schema.
- read: AI Elements (elements.ai-sdk.dev) says it is moving into shadcn/ui and the old project is deprecated at end of November 2026 ([setup](https://elements.ai-sdk.dev/docs/setup)). shadcn now offers them as patterns to copy; no automatic update ([page](https://ui.shadcn.com/docs/ai-elements)). Mastra's Astro guide still uses `npx ai-elements`.
- read: assistant-ui splits it: behaviour in npm packages, styled parts copied. `update` never touches copies; `add --overwrite` drops your edits; `upgrade` runs codemods ([docs](https://www.assistant-ui.com/docs/concepts/components)).
- opinion: keep the three-way merge for `add`. A registry is wrong for server code with tables and env rules. It could later ship only the React panel, for apps that already use shadcn. Take assistant-ui's split: logic in one small file or package, markup copied.

## 8. chatbot: welded to Next, and what would move
- Welded (read): guard in `C:proxy.ts`; NextAuth and server actions (`app/(auth)`, `app/(chat)/actions.ts`); `after` for resumable streams (`app/(chat)/api/chat/route.ts:62`); Cache Components in `next.config.ts`; `next/navigation` in the chat hook (`hooks/use-active-chat.tsx:6,60`) and sidebar; `server-only` in `lib/db/queries.ts:1`.
- Welded to Vercel (read): BotID, `geolocation`/`ipAddress`, AI Gateway (`lib/ai/providers.ts`), Blob uploads.
- Would move (read for imports, opinion on effort): `components/ai-elements`, `components/ui`, the Drizzle schema, most of `lib/ai`. Tools import the NextAuth `Session` type (`lib/ai/tools/*.ts`), a small but real tie.
- Lesson (opinion): the hook builds its own URLs from a Next env variable (`use-active-chat.tsx:148`). Our panel and element should take one `base` setting and nothing else.
- read: migrations run inside `build` (`C:package.json:7`).

## 9. Our design under attack
1. **Weakest (read + opinion): `add` and everything after it.** Section 5 diffs an empty full-stack project against an empty chat project as they are *today*, and applies that to a project made earlier, perhaps `--blank` or `--english`. `O:scripts/new.ts:98` records template, version and commit, but not those flags. There is no `scripts/add.ts` yet, so fix it now:
   - record the flags in `template.json`;
   - base = the project's template at its recorded commit, theirs = the AI template generated with the same flags, ours = the project; let git do the three-way merge;
   - write the added template, version and commit back, so the same command later updates the chat (base = what was added last time);
   - work on a branch, as Mastra does.
   Without this, a `beside` copy or a merged chat has no way to receive a security fix.
2. **Public budget (opinion).** A visitor row costs an attacker nothing: drop the cookie, ask again. So the per-visitor budget does not bind, and the one daily visitor budget becomes an off switch anybody can reach. Add a check when the row is made (proof of work or a turnstile), a per-row cap, and a per-address cap where the forwarder can pass a trusted address. Say in the doc that the chat can be switched off by abuse.
3. **Forwarding and origins (read, not proven).** `/ai/*` to `/api/*` changes path and host. Better Auth's `baseURL` is `SITE_URL` (`O:templates/6-ai-chat/src/server/auth-options.server.ts:40`), so the AI server needs the *site's* address there, and its auth paths need the prefix. `src/start.ts:31-36` relies on `sec-fetch-site`, which should survive forwarding. Add a gate test that goes through a forwarder, including visitor cookie, POST and stream.
4. **Own login (opinion).** Take Mastra's rule: the check returns a non-empty id or the request fails. Store it as `<source>:<id>` so it can never collide with an account or visitor row. Keep the answer cached for seconds only.
5. **The door (opinion).** Put a version in it and one schema that both sides import. "Only gains fields" is a promise; rule 4 of the repo wants a check.
6. **Migrations (read).** Our approach (regenerate in the project) is better than shadcn (none) and Mastra (auto-create at start). But hand-written SQL is lost by regeneration: `0002_files.sql:3` has the vector extension, which the design covers. The gate test should compare the generated schema with the AI template's, so a future hand-written line cannot vanish.

## 10. Modularity that costs more than it gives (opinion)
- Mastra: 30+ store packages, 8 server adapters and 10+ auth packages behind interfaces; the shared class is 2,472 lines and two "adapters" are Hono in disguise. We need one `Request -> Response` and one `currentUser`.
- Mastra: provider-owned tables beside the host's ORM mean two migration stories.
- Mastra agent-builder: an LLM merge step for what git can do when a base is recorded.
- chatbot: Redis for resumable streams and limits, on top of Postgres.
- OpenMausBot: looked only briefly (an SDK package with fetch client; no registry seen). No finding.
