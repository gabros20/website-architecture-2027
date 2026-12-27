---
name: recipes
description: Tested building blocks for what most products need next. Teams and roles, a staff area, changing a name or an email address, notices and live pages, webhooks and payments, background jobs, long lists with search and export, limits and credits, a public API with keys, uploads, answers from an AI model, and agents that work beside the app. Read the matching file before you build one of these here.
---

# Recipes

The template has none of this built in, because no two products need the same. Each file has the reasons, the code and its tests. The code is applied to this template and tested with every release, so copy it as it is, then change it.

| You need | Read |
| --- | --- |
| Several people working on the same data | [teams.md](references/teams.md) |
| An area for your own staff: look up people, suspend one | [staff.md](references/staff.md) |
| People who change their name or email address | [profile.md](references/profile.md) |
| A list that grows, search, an export for spreadsheets | [lists.md](references/lists.md) |
| Another service that calls you, payments | [webhooks.md](references/webhooks.md) |
| A bell with news, a page that updates itself | [notices.md](references/notices.md) |
| Work after the answer, or at a certain time | [jobs.md](references/jobs.md) |
| A limit on something expensive, credits, plans | [limits.md](references/limits.md) |
| Programs or a phone app that use your data | [public-api.md](references/public-api.md) |
| Files from visitors | [uploads.md](references/uploads.md) |
| Text from an AI model | [ai.md](references/ai.md) |
| A chat, or agents that work beside the app | [agents.md](references/agents.md) |

## How

1. Copy the blocks of the recipe into the files their titles name. Copy the recipes it needs first.
2. Add each `tables.server.ts` to `src/server/schema.ts`. Run `bun run db:generate` and read the migration.
3. Run `bun run check`. The tests of the recipe pass before you change anything.
4. Settings (secrets, keys) go into `src/server/env.server.ts` and `.env.example`.
5. Pages call the functions of a `store.server.ts` like every other feature does, see "Add a feature" in `AGENTS.md`.

## An address in api/

A function called `answer…` takes a `Request` and returns a `Response`, so it works in both full-stack templates and in a test. Only the last step differs.

TanStack Start, `src/routes/api/jobs.ts`:

```ts
export const Route = createFileRoute("/api/jobs")({
  server: { handlers: { GET: async ({ request }) => answerClock(request, { db: await getDb(), secret, work }) } },
});
```

Next.js, `src/app/api/jobs/route.ts`:

```ts
export const GET = async (request: Request) => answerClock(request, { db: await getDb(), secret, work });
```

Who may call it is your question to answer, in the function itself:

- **A page of yours**, with the cookie: ask who it is (`currentUser()` in TanStack Start, `getUser()` in Next.js). Other sites are refused already, before your function runs.
- **A program**, with a key in `Authorization`: `personOf` in public-api.md.
- **A service**, with a signature over the text: `signed` in webhooks.md.
- **Nobody in particular**: then it only reads, or it has a limit.
