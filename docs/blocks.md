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

1. **One feature is one folder,** `src/features/<name>/`, and the same kind of thing has the same file name everywhere: `tables.server.ts`, `store.server.ts`, `jobs.server.ts`, `keep.server.ts`, `rounds.server.ts`, `watches.server.ts`, `repairs.server.ts`, `stops.server.ts`, `halts.server.ts`, `leaving.server.ts`.
2. **A function that reads or writes takes the database first.** Give it a transaction instead, and several blocks succeed or fail together. That is the knob on the brick.
3. **An owner is a name:** `user:<id>`, `team:<id>`, `code:<hash>`. So a right, a proof and a line of history can belong to a person, a team or a stranger, and no block needs a column for each.
4. **The database keeps the promise,** with a key or a rule. An `if` lets two clicks at the same moment through.
5. **The lists in `src/server/` connect them.** Jobs, deadlines for deleting, rounds, watches, repairs, who may not act, what ends with that, and what happens before an account is deleted are lines there. No block registers itself anywhere else.
6. **Nothing outside is needed to try it.** Mail, payment and models have a stand-in, so a copy runs and is tested without an account or a key.
7. **A provider has one place.** Changing it touches that file. There is no layer in between.
8. **Words are in the words files,** in every language, and a mistake that a visitor can mend is a code with a sentence there.
9. **What only works in a transaction says so in its type.** `tx: Tx` refuses a plain connection, on which a lock would be gone at once. `db: Db` takes both.

### Three ways to say no

| It says | When | So the caller |
| --- | --- | --- |
| `null`, `false` or an empty list | There is no such thing for this person. Whether it exists for somebody else is not said | Shows "not found", or nothing |
| `throw new Expected("taken")` | The person can do something about it. The code has a sentence in every words file | Shows that sentence. The transaction is undone |
| Any other error | We made a mistake, or something is down | Shows "that didn't work", and the log has the rest. The transaction is undone |

`false` also answers "did this happen now?", when the same thing twice is no mistake: `spend` and `once` say it for the second time.

This is what the second rule is good for. One picture costs one credit, it is drawn later, and support can see it:

```ts
await spend(db, { id, owner: `user:${user.id}`, kind: "picture" }, async (tx) => { // access
  await later(tx, "draw", { id }); // jobs
  await note(tx, { who: `user:${user.id}`, did: "draw", about: `picture:${id}` }); // history
});
wake();
```

When one line fails, none of them happened. The same `id` again does nothing at all, because the work stands inside `spend`.

## From a block to your feature

For you, and for the agent that works with you.

1. **See what is there.** `bun run add` lists the blocks, `bun run add <name> --dry-run` shows every file it would touch.
2. **Read its README:** what is in it, where it stops, how to build on it. If the thing you need is past the point where it stops, you know now and not in a week.
3. **Add it and run `bun run check`.** It passes before you change anything, so later failures are yours.
4. **Write the next test,** for what your product needs, and see it fail.
5. **Change the copy.** Under "Build on it" stands where. What stands after "Keep" is the promise that others rely on. When you change that, look at every block in "Used by" first.
6. **Put what you learned into your own `AGENTS.md`,** so the next session starts there.

Commit after step 3. The difference between that commit and today is what makes your product yours, and it shows what to carry over when a block here gets better.

**Improvements don't reach your copy by themselves.** `bun run blocks` says which blocks are in it, from which version, and which of their files you changed. [The releases](../wiki/releases.md) say what to carry over.

To take over a newer block, in a clean working folder of your project:

1. Copy its folder from `templates/<yours>/.agents/skills/blocks/` of this collection over the one in your project, and those that its README lists under "Brings along".
2. `bun run blocks diff <block>` shows three things apart: what is new in the block, what you changed, and where both did. Carry over what is new. An agent does that well, because the README says what each part promises.
3. `bun run db:generate`, and read what it writes. Your rows stay. It asks when a column has another name, and a release that needs that says so.
4. `bun run check`. Jobs that your old version planned are done by the new one.

For the files of the template itself, `template.json` has the commit that your project was made from: `git diff <commit> -- templates/<yours>` in this collection shows what is new since then.

Every push tries steps 3 and 4: a project of the last release with every block, and two rows in every table, gets today's tables (`bun scripts/updates.ts --blocks`).

## A block is a folder

`shared/fullstack/blocks/<name>/`, and the same folder in every project that can take blocks, under `.agents/skills/blocks/`.

| In it | What it is |
| --- | --- |
| `README.md` | What it promises, where it stops, what happens while one of its pages is open and something changes, how to build on it. At its end the few lines that it puts into files of yours, each with the place where they go |
| `files/…` | Whole files, at the path that they get in the project |
| `files.nextjs/…`, `files.tanstack/…`, `files.ai/…` | The same, only for that kind of project |
| `sql/…` | A rule that Drizzle can't write, as a migration of its own |

### A page for both frameworks

A block writes its page once. Only two thin things differ, and both have the same names in both:

| Where | What |
| --- | --- |
| `files/src/features/<block>/Thing.tsx` | The page itself: gets its data as props, its words with `useLanguage()`, and knows no framework |
| `files/src/features/<block>/states.tsx` | How it can look: empty, full, refused, over, each with data that nobody had to put into a database. `bun run states` shows them in both languages, and one browser test reads them all, light and dark, on a desk and on a phone |
| `files/src/features/<block>/page.server.ts` | What the page shows, for one person. Tested with a database, once |
| `files.nextjs/…/actions.ts`, `files.tanstack/…/actions.ts` | What the page may do. In Next.js Server Actions made with `change`, in TanStack Start one line for each server function in `functions.ts` |
| The route | Reads the data and hands it over |

The page uses `Form`, `useChange`, `Sure` and `useTime` from `src/lib/`. They know how an answer brings the page up to date in each framework (`useCall.ts`), where the focus goes, and what to do without a connection. What a change brings back, such as a new key, arrives at `got`: `call(() => makeKey(key), { got: setMade })`. What outlives a login asks `isFresh()` first. `teams`, `staff`, `profile`, `keys`, `notices`, `access`, `uploads`, `forms` and `booking` are built this way. Start from `teams`.

So an agent reads one page to decide, and opens the code only for what it changes. To change a block, put it into a project, work there with types and tests, and take it back: `bun scripts/all-blocks.ts <project> --write`.

## The blocks

`bun run add <name>` in a project made from `5-tanstack-start-fullstack`, `5-nextjs-fullstack`, `6-ai-chat` or `7-ai-agents`. This list is written from the code. After a change run `bun scripts/blocks.ts`.

**Every block fits into every one of the four.** `bun run add` looks at files, tables and exported names before it writes, and the gate puts all blocks into a new project of each template and runs everything there.

<!-- blocks:start, written by scripts/blocks.ts -->

### With pages, ready to use

| Block | What it is | Brings along | Pages | Tables |
| --- | --- | --- | --- | --- |
| [`access`](../shared/fullstack/blocks/access/README.md) | Who may use what, until when, and how much of it |   | `/mine` (signed in) | `access`, `credits`, `spent`, `taken` |
| [`booking`](../shared/fullstack/blocks/booking/README.md) | Booking a time | [holds](../shared/fullstack/blocks/holds/README.md), [jobs](../shared/fullstack/blocks/jobs/README.md), [limits](../shared/fullstack/blocks/limits/README.md), [staff](../shared/fullstack/blocks/staff/README.md) | `/book/<offer>`, `/booking/<key>`, `/bookings` (signed in) | `bookings`, `closings` |
| [`forms`](../shared/fullstack/blocks/forms/README.md) | Forms that anybody may send | [jobs](../shared/fullstack/blocks/jobs/README.md), [limits](../shared/fullstack/blocks/limits/README.md), [staff](../shared/fullstack/blocks/staff/README.md) | `/contact`, `/inbox` (signed in) | `messages` |
| [`keys`](../shared/fullstack/blocks/keys/README.md) | API keys |   | `/keys` (signed in) | `api_keys` |
| [`mend`](../shared/fullstack/blocks/mend/README.md) | Jobs that got stuck | [history](../shared/fullstack/blocks/history/README.md), [jobs](../shared/fullstack/blocks/jobs/README.md), [staff](../shared/fullstack/blocks/staff/README.md) | `/stuck` (signed in) |   |
| [`notices`](../shared/fullstack/blocks/notices/README.md) | Notices, and pages that update themselves |   | `/notices` (signed in) | `notices` |
| [`profile`](../shared/fullstack/blocks/profile/README.md) | A new name, a new email address |   | `/new-email` |   |
| [`second-step`](../shared/fullstack/blocks/second-step/README.md) | A second step when somebody signs in |   | `/second-step` | `two_factor` |
| [`selling`](../shared/fullstack/blocks/selling/README.md) | Selling: once, every month, as a gift, without an account | [access](../shared/fullstack/blocks/access/README.md), [jobs](../shared/fullstack/blocks/jobs/README.md), [limits](../shared/fullstack/blocks/limits/README.md), [watch](../shared/fullstack/blocks/watch/README.md), [webhooks](../shared/fullstack/blocks/webhooks/README.md) | `/bought/<number>`, `/buy/<product>`, `/open/<code>` (signed in), `/purchases` (signed in), `/withdraw` | `caught_up`, `purchases`, `withdrawals` |
| [`staff`](../shared/fullstack/blocks/staff/README.md) | Staff | [history](../shared/fullstack/blocks/history/README.md), [second-step](../shared/fullstack/blocks/second-step/README.md) | `/people/<id>` (signed in), `/people/index` (signed in) | `staff`, `suspensions` |
| [`teams`](../shared/fullstack/blocks/teams/README.md) | Teams | [limits](../shared/fullstack/blocks/limits/README.md), [lists](../shared/fullstack/blocks/lists/README.md) | `/join/<id>` (signed in), `/t/<team>` (signed in), `/teams` (signed in) | `invitations`, `team_members`, `team_projects`, `teams` |
| [`uploads`](../shared/fullstack/blocks/uploads/README.md) | Files from people | [jobs](../shared/fullstack/blocks/jobs/README.md) | `/uploads` (signed in) | `uploads` |

### Without pages, to call from yours

| Block | What it is | Brings along | Pages | Tables |
| --- | --- | --- | --- | --- |
| [`agents`](../shared/fullstack/blocks/agents/README.md) | Agents behind your app | [jobs](../shared/fullstack/blocks/jobs/README.md) |   |   |
| [`agreed`](../shared/fullstack/blocks/agreed/README.md) | Who agreed to what, and when |   |   | `agreed` |
| [`ai`](../shared/fullstack/blocks/ai/README.md) | Answers from a model | [access](../shared/fullstack/blocks/access/README.md), [limits](../shared/fullstack/blocks/limits/README.md) |   |   |
| [`faults`](../shared/fullstack/blocks/faults/README.md) | An error is told once, and then counted | [jobs](../shared/fullstack/blocks/jobs/README.md) |   | `faults` |
| [`history`](../shared/fullstack/blocks/history/README.md) | What happened to this one, and who did it |   |   | `history` |
| [`holds`](../shared/fullstack/blocks/holds/README.md) | While it is yours, nobody else gets it |   |   | `claims`, `things` |
| [`jobs`](../shared/fullstack/blocks/jobs/README.md) | Work after the answer |   |   | `jobs` |
| [`limits`](../shared/fullstack/blocks/limits/README.md) | Limits for visitors and people |   |   | `limits` |
| [`lists`](../shared/fullstack/blocks/lists/README.md) | Long lists, search and export |   |   |   |
| [`ops`](../shared/fullstack/blocks/ops/README.md) | Alarms that an agent looks into first | [faults](../shared/fullstack/blocks/faults/README.md), [jobs](../shared/fullstack/blocks/jobs/README.md), [limits](../shared/fullstack/blocks/limits/README.md), [watch](../shared/fullstack/blocks/watch/README.md) |   |   |
| [`public-api`](../shared/fullstack/blocks/public-api/README.md) | A public API | [keys](../shared/fullstack/blocks/keys/README.md), [limits](../shared/fullstack/blocks/limits/README.md), [lists](../shared/fullstack/blocks/lists/README.md), [teams](../shared/fullstack/blocks/teams/README.md) |   |   |
| [`smtp`](../shared/fullstack/blocks/smtp/README.md) | Mail through any server |   |   |   |
| [`watch`](../shared/fullstack/blocks/watch/README.md) | When something is wrong and nothing failed | [jobs](../shared/fullstack/blocks/jobs/README.md) |   | `missed_sign_ins`, `watches` |
| [`webhooks`](../shared/fullstack/blocks/webhooks/README.md) | Webhooks |   |   | `webhooks` |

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
- [ ] Its `README.md` has the reasons on top, and then the sections `What is in it` (written from the code), `Where it stops` and `Build on it` with a line `Keep`. What it changes in files that exist stands last, under `In your files`.
- [ ] It has a sentence in `site/words/en.ts` and `hu.ts`, and `bun run cover` has put it into the picture of the README.
- [ ] The number of things it can do is as small as the promise allows. Everything else is a line under "Build on it".

`bun run check` refuses a README without these sections, and blocks that need each other in a circle. It also refuses a job that nobody does, a setting that nobody reads, a table that nobody fills and an address that nobody answers. `bun run map --open` shows all of these ties, and `bun run map <block>` those of one block. Look there before you change what others use.
