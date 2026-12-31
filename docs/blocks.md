# Blocks, and how to build on them

**In short:** we make the first version of a thing once and make it well: its tables, its functions, its pages, its tests and its guide. You copy it, and it is yours. You and your coding agent take it from there.

It is what shadcn/ui does for components, for whole features and their servers. Why it works this way, what we compared and what we left out is in [building blocks for the backend](building-blocks.md).

## Who does what

| This collection | Your project |
| --- | --- |
| Finds out what usually goes wrong, and writes a test for it | Knows the customers and decides what the product does |
| Makes pieces that work on their own and together | Chooses the pieces and connects them |
| Says for each piece where it stops | Goes past that point when a customer needs it |
| Stays small on purpose | Grows |

So a block is not finished when it can do everything. It is finished when its promise holds, its limits are written down, and somebody who has never seen it can add the next thing without breaking it.

## The sizes

| Size | What it is | Example |
| --- | --- | --- |
| Token, class | A value or a look, in `DESIGN.md` and `kit.css` | `accent`, `button` |
| Component | A piece of a page | `Field`, `Progress` |
| Atom | One promise with its table and its test. No page | `limits`: nobody gets more than their share |
| Block | A feature made of atoms, usually with pages, mails and words | `booking`: `holds`, `jobs`, `limits`, `staff` |
| Template | A project that runs from the first minute | `5-tanstack-start-fullstack` |
| Service | A project beside yours, when the work needs another life than a web app | `8-agent-service` |

Each size is made of the smaller ones and knows nothing of the larger ones. `access` doesn't know that `selling` exists.

## What makes them fit

Every block keeps these rules, and your own features should too. Then they fit as well.

1. **One feature is one folder,** `src/features/<name>/`, and the same kind of thing has the same file name everywhere: `tables.server.ts`, `store.server.ts`, `jobs.server.ts`, `keep.server.ts`, `rounds.server.ts`, `watches.server.ts`, `repairs.server.ts`, `stops.server.ts`, `leaving.server.ts`.
2. **A function that reads or writes takes the database first.** Give it a transaction instead, and several blocks succeed or fail together. That is the knob on the brick.
3. **An owner is a name:** `user:<id>`, `team:<id>`, `code:<hash>`. So a right, a proof and a line of history can belong to a person, a team or a stranger, and no block needs a column for each.
4. **The database keeps the promise,** with a key or a rule. An `if` lets two clicks at the same moment through.
5. **The lists in `src/server/` connect them.** Jobs, deadlines for deleting, rounds, watches, repairs, who may not act, and what happens before an account is deleted are lines there. No block registers itself anywhere else.
6. **Nothing outside is needed to try it.** Mail, payment and models have a stand-in, so a copy runs and is tested without an account or a key.
7. **A provider has one place.** Changing it touches that file. There is no layer in between.
8. **Words are in the words files,** in every language, and a mistake that a visitor can mend is a code with a sentence there.

This is what the second rule is good for. One picture costs one credit, it is drawn later, and support can see it:

```ts
await spend(db, id, `user:${user.id}`, "picture", 1, async (tx) => { // access
  await later(tx, "draw", { id }); // jobs
  await note(tx, { who: `user:${user.id}`, did: "draw", about: `picture:${id}` }); // history
});
wake();
```

When one line fails, none of them happened. The same `id` again does nothing at all, because the work stands inside `spend`.

## From a block to your feature

For you, and for the agent that works with you.

1. **See what is there.** `bun run add` lists the blocks, `bun run add <name> --dry-run` shows every file it would touch.
2. **Read three sections of its recipe:** what is in it, where it stops, how to build on it. If the thing you need is past the point where it stops, you know now and not in a week.
3. **Add it and run `bun run check`.** It passes before you change anything, so later failures are yours.
4. **Write the next test,** for what your product needs, and see it fail.
5. **Change the copy.** Under "Build on it" stands where. What stands after "Keep" is the promise that others rely on. When you change that, look at every block in "Used by" first.
6. **Put what you learned into your own `AGENTS.md`,** so the next session starts there.

Commit after step 3. The difference between that commit and today is what makes your product yours, and it shows what to carry over when a block here gets better.

**Improvements don't reach your copy by themselves.** `template.json` remembers which version a block came from, and [the releases](../wiki/releases.md) say what to copy by hand.

## The blocks

`bun run add <name>` in a project made from `5-tanstack-start-fullstack`, `5-nextjs-fullstack`, `6-ai-chat` or `7-ai-agents`. This list is written from the code. After a change run `bun scripts/blocks.ts`.

**All of them fit into the two full-stack templates.** Into `6-ai-chat` all but `uploads`, because that template has files of its own. Into `7-ai-agents` neither `uploads` nor `teams`, and so not `lists` and `public-api` either, which bring `teams` along: its agents have tables called `members` and `projects` already (tried on 31 Dec 2026, everything else together with the whole check).

<!-- blocks:start, written by scripts/blocks.ts -->

### With pages, ready to use

| Block | What it is | Brings along | Pages | Tables |
| --- | --- | --- | --- | --- |
| [`booking`](../shared/fullstack/recipes/references/booking.md) | Booking a time | [holds](../shared/fullstack/recipes/references/holds.md), [jobs](../shared/fullstack/recipes/references/jobs.md), [limits](../shared/fullstack/recipes/references/limits.md), [staff](../shared/fullstack/recipes/references/staff.md) | `/book/<offer>`, `/booking/<key>`, `/bookings` (signed in) | `bookings`, `closings` |
| [`forms`](../shared/fullstack/recipes/references/forms.md) | Forms that anybody may send | [jobs](../shared/fullstack/recipes/references/jobs.md), [limits](../shared/fullstack/recipes/references/limits.md), [staff](../shared/fullstack/recipes/references/staff.md) | `/contact`, `/inbox` (signed in) | `messages` |
| [`selling`](../shared/fullstack/recipes/references/selling.md) | Selling: once, every month, as a gift, without an account | [access](../shared/fullstack/recipes/references/access.md), [jobs](../shared/fullstack/recipes/references/jobs.md), [limits](../shared/fullstack/recipes/references/limits.md), [watch](../shared/fullstack/recipes/references/watch.md), [webhooks](../shared/fullstack/recipes/references/webhooks.md) | `/bought/<number>`, `/buy/<product>`, `/open/<code>` (signed in), `/purchases` (signed in), `/withdraw` | `caught_up`, `purchases`, `withdrawals` |

### Without pages, to call from yours

| Block | What it is | Brings along | Pages | Tables |
| --- | --- | --- | --- | --- |
| [`access`](../shared/fullstack/recipes/references/access.md) | Who may use what, until when, and how much of it |   |   | `access`, `credits`, `spent`, `taken` |
| [`agents`](../shared/fullstack/recipes/references/agents.md) | Agents behind your app |   |   |   |
| [`agreed`](../shared/fullstack/recipes/references/agreed.md) | Who agreed to what, and when |   |   | `agreed` |
| [`ai`](../shared/fullstack/recipes/references/ai.md) | Answers from a model | [access](../shared/fullstack/recipes/references/access.md), [limits](../shared/fullstack/recipes/references/limits.md) |   |   |
| [`faults`](../shared/fullstack/recipes/references/faults.md) | An error is told once, and then counted | [jobs](../shared/fullstack/recipes/references/jobs.md) |   | `faults` |
| [`history`](../shared/fullstack/recipes/references/history.md) | What happened to this one, and who did it |   |   | `history` |
| [`holds`](../shared/fullstack/recipes/references/holds.md) | While it is yours, nobody else gets it |   |   | `claims`, `things` |
| [`jobs`](../shared/fullstack/recipes/references/jobs.md) | Work after the answer |   |   | `jobs` |
| [`limits`](../shared/fullstack/recipes/references/limits.md) | Limits for visitors and people |   |   | `limits` |
| [`lists`](../shared/fullstack/recipes/references/lists.md) | Long lists, search and export | [teams](../shared/fullstack/recipes/references/teams.md) |   |   |
| [`notices`](../shared/fullstack/recipes/references/notices.md) | Notices, and pages that update themselves |   |   | `notices` |
| [`ops`](../shared/fullstack/recipes/references/ops.md) | Alarms that an agent looks into first | [faults](../shared/fullstack/recipes/references/faults.md), [jobs](../shared/fullstack/recipes/references/jobs.md), [limits](../shared/fullstack/recipes/references/limits.md), [watch](../shared/fullstack/recipes/references/watch.md) |   |   |
| [`profile`](../shared/fullstack/recipes/references/profile.md) | A new name, a new email address |   |   |   |
| [`public-api`](../shared/fullstack/recipes/references/public-api.md) | A public API and API keys | [limits](../shared/fullstack/recipes/references/limits.md), [lists](../shared/fullstack/recipes/references/lists.md), [teams](../shared/fullstack/recipes/references/teams.md) |   | `api_keys` |
| [`smtp`](../shared/fullstack/recipes/references/smtp.md) | Mail through any server |   |   |   |
| [`staff`](../shared/fullstack/recipes/references/staff.md) | Staff | [history](../shared/fullstack/recipes/references/history.md) |   | `staff`, `suspensions` |
| [`teams`](../shared/fullstack/recipes/references/teams.md) | Teams |   |   | `invitations`, `members`, `projects`, `teams` |
| [`uploads`](../shared/fullstack/recipes/references/uploads.md) | Files from visitors |   |   |   |
| [`watch`](../shared/fullstack/recipes/references/watch.md) | When something is wrong and nothing failed | [jobs](../shared/fullstack/recipes/references/jobs.md) |   | `watches` |
| [`webhooks`](../shared/fullstack/recipes/references/webhooks.md) | Webhooks |   |   | `webhooks` |

<!-- blocks:end -->

**In the agent service** the same idea has other pieces: an agent, a flow, a team, a channel and a tool are each a folder or a file, and [its guide](../templates/8-agent-service/AGENTS.md) has a section "Add …" for each.

**In the static templates** the pieces are pages, elements and islands. Their `AGENTS.md` says how to add one.

## A new block

Build one when a second project needs the same thing, or when the first version is easy to get wrong. It is done when:

- [ ] It makes one promise that fits into a sentence. A second promise is a second block.
- [ ] It uses the atoms that are there, and nothing below it knows about it.
- [ ] Each thing that goes wrong in practice has a test that was seen failing. With money, places or limits there is a race test on a real Postgres.
- [ ] It works in both full-stack frameworks, in both languages, in light and dark, without scripts where that is possible.
- [ ] It runs without an account at any service, and it was tried once with the real one. If not, that stands under "Where it stops".
- [ ] `bun run add` puts it in, together with its settings, migration, jobs and words.
- [ ] Its recipe has the reasons on top, and then the four sections: `What is in it` (written from the code), `Where it stops`, `Build on it` with a line `Keep`, and `The code`.
- [ ] The number of things it can do is as small as the promise allows. Everything else is a line under "Build on it".

`bun run check` refuses a recipe without these sections, and blocks that need each other in a circle.
