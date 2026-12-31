---
name: blocks
description: Tested building blocks for what most products need next. Teams and roles, a staff area, changing a name or an email address, notices and live pages, webhooks, selling a course, a plan or credits through Stripe, background jobs, a contact form that can also serve your static websites, errors and broken promises that somebody hears of, alarms that an agent looks into, booking a time or anything that only one can have, long lists with search and export, limits, plans and credits, proof of consent, mail over SMTP, a public API with keys, uploads, answers from an AI model, and agents that work beside the app. Read the README of the matching one before you build one of these here.
---

# Blocks

The template has none of this built in, because no two products need the same. The code is put into this template and tested with every release, so add it as it is, then change it. It is a first version that is made to be built on: small, tested, and with its limits written down.

Each block is a folder: a `README.md` with the reasons, **What is in it**, **Where it stops** and **Build on it**, and under `files/` the code, each file at the path that it gets in your project. Read the README before you decide, and the code only when you change it.

| You need | Read |
| --- | --- |
| Several people working on the same data | [teams](teams/README.md) |
| An area for your own staff: look up people, suspend one | [staff](staff/README.md) |
| People who change their name or email address | [profile](profile/README.md) |
| A list that grows, search, an export for spreadsheets | [lists](lists/README.md) |
| Another service that calls you | [webhooks](webhooks/README.md) |
| A bell with news, a page that updates itself | [notices](notices/README.md) |
| A contact page, any form that strangers send, one app for the forms of many websites | [forms](forms/README.md) |
| An agent that looks into alarms and mends what it may | [ops](ops/README.md) |
| Bookings: a call, a visit, a room, with mails and calendar entries | [booking](booking/README.md) |
| Anything that only one can have at a time: tools, homes, places | [holds](holds/README.md) |
| Work after the answer, or at a certain time, with an alarm when it is late | [jobs](jobs/README.md) |
| A limit for visitors or people | [limits](limits/README.md) |
| Plans, courses, credits, gifts, trials: who may use what, until when and how much | [access](access/README.md) |
| Selling one of those: once, every month, as a gift, without an account | [selling](selling/README.md) |
| Proof of who agreed to the newsletter or the terms | [agreed](agreed/README.md) |
| A message when the app has a new error | [faults](faults/README.md) |
| A message when something is wrong and nothing failed, such as paid and no access | [watch](watch/README.md) |
| Who did what to whom, for support | [history](history/README.md) |
| Mail through a server or provider of your choice | [smtp](smtp/README.md) |
| Programs or a phone app that use your data | [public-api](public-api/README.md) |
| A program that works for a person | [keys](keys/README.md) |
| Files from people | [uploads](uploads/README.md) |
| Text from an AI model | [ai](ai/README.md) |
| A chat, or agents that work beside the app | [agents](agents/README.md) |

## How

1. `bun run add <block> --dry-run` shows what would change, `bun run add <block>` does it. It brings the blocks that the first one needs, new settings (also for the container), tables and their migration. When something is in the way, it says all of it and changes nothing. When it is stopped in the middle, run it again and it goes on.
2. Read "Where it stops": some blocks bring pages, others only the server half, and the pages are yours. Read the migration in `drizzle/` too.
3. Run `bun run check`, then `bun run ci`. The tests of the block pass before you change anything. Commit here, so you can always see what you changed.
4. From then on the code is yours. "Build on it" says where to go on and what to keep. Write the test for your own case first. `bun run blocks` shows which blocks are here and which of their files you changed.
5. Pages call the functions of a `store.server.ts` like every other feature does, see "Add a feature" in `AGENTS.md`.

To take a block out again before it is released, go back to the commit before it. After that its tables hold data, so it is a change like any other: first the code, and the tables a release later. `bun run blocks uses <block>` says who still calls it, and which files, lines, tables, jobs and settings go with it.

**The block got better, and you have the old one.** Put the newer folder into `.agents/skills/blocks/`, then `bun run blocks diff <block>`. Per file it says whether you changed it, the block did, or both, and shows the lines. What you take over is your choice, and `bun run check` says whether it still works.

## When a block has to do more

In this order, and most of it is reading:

1. **Whose data is it?** Which block has the table, and who may see a row. A second place for the same fact is the start of two truths.
2. **What does it promise?** "What is in it", "Where it stops" and the names of its tests. What you need may be there already, under another name.
3. **Who calls it?** `bun run blocks uses <block>` lists every file with the names that it takes. Every one of them gets the new behaviour.
4. **Write the test that fails.** One for what you want, and one with a stranger who tries the same with somebody else's id.
5. **The smallest change.** Another field in the object, another function beside it. A switch that turns the block into something else is a new block.
6. **The tests of the neighbours,** with `bun run check`. When people can do it at the same moment, its `race.test.ts` too.
7. **The migration.** Add first, take away a release later. The version that still runs has to live with it.
8. **A line for the next one:** what it does now and where it stops, in `AGENTS.md`.

## Several of them together

- **One transaction.** Every function that reads or writes takes the database first. Give it `tx`, and the credit, the job and the line in the history happen together or not at all. Call `wake()` afterwards.
- **One kind of owner.** `user:<id>`, `team:<id>` or `code:<hash>` is the same name everywhere.
- **One place for each list.** Jobs, deadlines for deleting, rounds, watches and repairs of a feature are lines in `src/server/`. `bun run add` writes them for a block. For your own feature you do.
- **Downwards only.** A block calls the ones it is made of, and they don't know it. When a small one has to learn about a large one, something is in the wrong place.

Your own features fit as well when they do the same.

## An address in api/

A function called `answer…` takes a `Request` and returns a `Response`, so it works in both full-stack templates and in a test. Only the last step differs.

TanStack Start, `src/routes/api/payments.ts`:

```ts
export const Route = createFileRoute("/api/payments")({
  server: { handlers: { POST: async ({ request }) => answerWebhook(request, { db: await getDb(), from: "shop", secret, work }) } },
});
```

Next.js, `src/app/api/payments/route.ts`:

```ts
export const POST = async (request: Request) => answerWebhook(request, { db: await getDb(), from: "shop", secret, work });
```

Who may call it is your question to answer, in the function itself:

- **A page of yours**, with the cookie: ask who it is (`currentUser()` in TanStack Start, `getUser()` in Next.js). Other sites are refused already, before your function runs.
- **A program**, with a key in `Authorization`: `personOf` in [keys](keys/README.md).
- **A service**, with a signature over the text: `signed` in [webhooks](webhooks/README.md).
- **Nobody in particular**: then it only reads, or it has a limit.
