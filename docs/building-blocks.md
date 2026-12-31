# Building blocks for the backend

This is the research and the reasons. [Blocks, and how to build on them](blocks.md) is the short guide with the rules and the list of all blocks.

How storage, mail, files, limits and messages can be composed the way components are in React. Written 28 December 2026. **Status: steps 1 to 6 of section 8 are built and tested, the rest is proposed.** `counted` means we looked it up in our own code, `read` means official docs or source code, `tried` means we ran it, `opinion` is a judgement. The first use is [forms and media](forms-and-media.md).

## 1. The answer

Yes, our templates need the same few things again and again. They fit into four levels.

| Level | In React | Here | Rule |
| --- | --- | --- | --- |
| Resource | The browser | Postgres, a file store, a mail sender, a clock, a model, a sandbox | Bought or hosted. The code knows an address and a key |
| Atom | `Button` | One promise with its table and its test, such as "this happens, even after a crash" | Copied into the project, called like a function |
| Block | `LoginForm` | A feature made of atoms: a contact form, a profile picture, a reminder | A block with a server part, a screen and a snippet for static sites |
| App or service | The page | A project that runs by itself | Only when section 4 asks for it |

**We share resources and copy code. We don't turn atoms into services.** No central mail service and no storage service.

## 2. What each template uses today

Counted in the code. "Block" means that the project has it after copying.

| Resource | Static, 0 to 4 | Full-stack, 5 | Chat, 6 | Agents, 7 | Agent service, 8 |
| --- | --- | --- | --- | --- | --- |
| Postgres | | yes | yes | yes | yes |
| Mail sender | | yes | yes | yes | |
| File store | planned in 2 | block | block | block | |
| Clock | | block | block | yes | inside |
| Model | | block | yes | yes | yes |
| Sandbox | | | | yes | yes |
| Telegram, Slack, GitHub | | | | GitHub | yes |

Nobody but the block uses a file store, and no template needs video streaming.

## 3. The atoms

| Atom | Its promise | Today | To do |
| --- | --- | --- | --- |
| `who` | We know who asks: an account, a visitor, a program with a key | Accounts built in, visitors and keys in 8, block `keys` | Stay apart. A person, a stranger and a program have different rights |
| `limit` | Nobody gets more than their share, also with clicks at the same moment | Block `limits`, also for visitors without an account. `usage` in 6 to 8 counts money | Stay apart |
| `once` | What arrives twice counts once | Blocks `webhooks` and `forms`, and the inbox of 8 | One line in a table each time, so it stays without a file of its own |
| `later` | It happens, also after a crash, or somebody is told | Block `jobs`, and the outbox of 8 | Done: three days of tries, an alarm after 15 minutes, a clock for every host |
| `send` | One message goes to one address | `sendMail` in 5 to 7, chats in 8 | Mail over HTTP or SMTP, and an alarm for a chat. Telegram and Slack when an app needs them |
| `file` | A file is what it says, has an owner, and goes when its owner goes | Block `uploads`: owner, room, confirming, clearing up, and it goes with its account | Look inside, make sizes |
| `forget` | What is too old is deleted | Block `jobs`: a number of days for each table in `keep.ts` | |
| `hold` | While it is yours, nobody else gets it | Block `holds`: hours or nights, several of a kind, things together. The demo has its own for whole days | A page for nights. See [booking](booking.md) |
| `access` | Whoever has a right gets in, whatever it came from, and nobody spends more credits than there are | Block `access`, [why](selling.md) | A mirror for rooms and lists elsewhere, when a project has one |
| `agreed` | We can show who agreed to which words, and when | Block `agreed` | |
| `faults` | An error in the app is counted, and a new one is told once | Block `faults`. 8 has its log | Errors in the browser, when somebody misses them |
| `watch` | When something is wrong though nothing failed, somebody hears of it | Block `watch` | A question for each new promise |
| `history` | For a person or a purchase you can see what happened, and who did it | Block `history`, used by `staff` | |
| `live` | A page shows what is new | Block `notices` asks every 20 seconds, answers of agents stream | Enough |

**Blocks made of them:**

| Block | Atoms |
| --- | --- |
| Contact form (built: `bun run add forms`) | `limit` + `once` + `later` + `send` + `forget` |
| Profile picture, gallery | `who` + `limit` + `file` + `later` |
| Reminder, newsletter | `who` + `later` + `send` |
| Selling something once, monthly or as credits (built: `bun run add selling`, [why](selling.md)) | `access` + `once` + `later` + `watch` |
| Booking a call, a visit, a room or a tool by the hour (built: `bun run add booking`, [why](booking.md)) | `hold` + `limit` + `later` + `send` + `forget` |
| Chat channel for an agent | `who` + `once` + `later` + `send` |
| One app for the forms of many websites (built: a line in `sites.ts`) | The contact form, and nothing more |
| An alarm that an agent looks into (built: `bun run add ops`) | `later` + `send` + `limit` + a door with a list of repairs |

The contact form and a chat channel use nearly the same atoms. That is why the agent service felt like it could do forms: it has them all, only woven into agents.

## 4. Where the comparison with React ends

1. **A block has data.** A button can be exchanged on a Friday, a table can't. So a block brings its migration, and changes add first and remove a release later.
2. **Atoms have to be in the same database as the feature.** "Save the message and plan its mail" is one transaction. Over HTTP it is two steps, and between them a message gets lost. Convex built its Components around the same point: each has its own tables, and all of them commit together (read).
3. **Copies, not packages.** A template must work after `cp -R` ([D1](../wiki/decisions.md)). It is the way of shadcn/ui, for the server.

**A block becomes a service of its own only when** the site has no server (forms of static sites), or the work needs another life than a web app: it runs for hours, starts code of strangers, or needs other hardware (agents, a sandbox, video). Then a door stands in front of it, as `front.ts` does for agents, and the service has its own atoms inside.

## 5. How the pieces run together

```text
static site ── /api/forms ──┐                 full-stack app
            └─ /api/ai ──┐  │                 (its own blocks inside)
                         │  │                        │
                agent service  form service          │        code: separate, can fail alone
                         │  │                        │
        ─────────────────┴──┴────────────────────────┴──────
        one Postgres, a database for each · one file store, a bucket for each client
        one mail sender · one place for alarms                resources: shared
```

This is the useful half of "one app that does it all": one server to update, one backup, one place that raises an alarm. A mistake in one service doesn't stop the others. When the shared Postgres stops, all of them stop, so a client who can't accept that gets a server of their own.

**It doesn't work yet.** Every `deploy/compose.yml` of ours takes ports 80 and 443 and starts a Postgres, so two of our projects don't fit on one server (counted).

## 6. How a block gets into a project

`bun run add forms` in a project made from a full-stack or AI template. Each block fits into all four of them. It reads the blocks that are in the project already, so it needs no network and no registry.

1. **What a block needs is what its code imports.** From the contact form it finds jobs, limits and staff by itself. There is no list that could be wrong.
2. **It plans first.** When a file is in the way that says something else, or your project has a table or an export with the same name, nothing is written at all and it says where. A block that is in the project already is yours: a second run leaves it alone and brings only what is missing.
3. **It reaches the places that people forget:** the setting in `env.server.ts`, `.env.example` and `compose.yml`, the schedule for Vercel, the words of both languages, the page in the sitemap and in the tests, the migration, also with SQL that Drizzle has no word for.
4. **One block serves both frameworks.** Server part, screens and tests are the same. Only what the frameworks do differently is there twice.
5. `template.json` remembers which version a block came from.

The gate puts all blocks into a new project of each kind and runs everything: in a real browser, and the races on a real Postgres (tried).

**Still missing:** a way to bring a block up to date when we improve it (the version is written down, the comparing is not built), and one front for one server, so that several projects share a Caddy and a Postgres.

## 7. What we should not do

- **No layer that hides the provider.** `sendMail` is one function. Whoever changes the service changes the request in it, or uses SMTP, which all of them speak.
- **No rebuilding of the agent service.** Its outbox keeps the order of a conversation, `jobs` doesn't have to. Two atoms with different promises are not a duplicate. New features use the new atoms.
- **No big library of blocks.** An atom is finished when a block needs it. The first block is the contact form.

## 8. Order of work

1. ✔ Pass on the missing settings, and the check for them.
2. ✔ `bun run add`.
3. ✔ The atoms for the form: `later` for days with an alarm, `send`, `limit` for visitors, `forget`.
4. ✔ The block `forms`, tested in all four templates that have a database and pages.
5. ✔ Forms of static sites reach the service, **without forwarding.** The browser sends them straight to it. Forwarded, all visitors of a site would come from one address, and the limit for each visitor would stop the sixth. A site only names the service in its content policy.
6. ✔ The form service, as a project made with `bun run new` and `bun run add forms`. **What it took by hand is one line for each website.** The block had to grow for that, by 81 lines in 675.
7. One front for one server, when the form service moves in beside the agent service.
8. `file`, with pictures as its first block.

**What would have proved this wrong:** a step 6 with more code of its own than the blocks gave it. It has none.

## 8a. An alarm that an agent looks into

The second test of the blocks, across two templates. An app has an alarm, and the agent service finds the cause, does what the app allows, and says how it went.

```
app: job is late ── hands over ──▶ agent service: flow "incident"
  │                                   1. looks at the app         code
  │  asks every minute                2. what is the cause?       a model, no tools
  │                                   3. a repair from the list   code
  ▼                                   4. waits, looks again       code
person: once, how it ended ◀────────  solved, or what is left
```

| Question | Our answer | Why |
| --- | --- | --- |
| Who promises that a person hears of it? | The app, with a job in its own database. 30 minutes, or 10 when nobody can reach the agent | The agent may be what is broken |
| What may the agent do? | Names on a list in the app, without any input. Each does no harm at the wrong moment | Errors can be caused on purpose to steer an agent. Researchers did that to several of them ([paper](https://arxiv.org/abs/2508.06394)). Their defence is ours: the agent gets fields and numbers, and as little text of strangers as possible |
| Did it help? | Code looks at the app again | An agent that judges itself is an optimist |
| And a mistake in the code? | The report describes it for a developer. `bun run factory` makes a branch, a person merges | Code that goes live by itself needs more proof than an alarm gives |
| Servers? | Nothing yet. `restart: unless-stopped` restarts a dead container without an agent | An agent with a key to the server could do everything a stranger wants |

**What others do** (read): [HolmesGPT](https://github.com/HolmesGPT/holmesgpt) is an open project for the same job in larger systems, with connections to monitoring tools and Kubernetes. It only reads. [Vercel Agent](https://vercel.com/docs/agent/investigation) looks into alerts on Vercel, for Pro with Observability Plus. Both find causes in logs and metrics that we don't have. We take over when a project has such tools: `/api/ops` is one address, and either could read it.

**Tried:** the whole way with separate programs. A form on a static page, the form app, a mail service that was down, the agent service, a chat. From the alarm to "solved" it took 71 seconds, 60 of them the wait before the second look. One mail went out. The model saw neither the address of the visitor nor a key. Later the same way with a real model (Claude Sonnet 5.6), and with [emulate](https://github.com/vercel-labs/emulate) as Resend and Slack: a mail service that was down was solved, one that refused the sender went to a person with the reason.

**Does a real model find the cause?** `bun run faults` in the agent service asks it: eleven made-up faults, among them a used-up quota, a missing setting, a full disk and an error text that gives orders. The last version was right in 28 of 28 answers, for about half a cent each. We wrote the faults and changed the instructions after reading the first answers, so real alarms will be harder. What the runs changed:

- **The app has to say more, not the model guess better.** "Answered 403" can be the key or the sender. Resend sends a word for the reason, and the app now keeps it. It also says how often a job was tried: never means that the clock has stopped.
- **Answers got shorter by about 40%,** and no longer name a repair that only the code knows.
- **One new sentence broke another case.** After it, the model left "too many mails" to a person in three of three answers. Without the command nobody would have seen that.

**Not tried:** real accounts at a mail or chat service, and alarms of an app that people use.

**Next, when a need names it:** the branch for a mistake in the code started by the alarm itself. It needs the project beside the service and a check that fails first because of that mistake.

## 9. Free to move

The question for each piece: what do we have to change to leave this provider, and does it run on a server of our own?

| Piece | Default | Also works, without new code | Leaving means |
| --- | --- | --- | --- |
| Jobs | A table in your Postgres | Every Postgres | Nothing to leave |
| Clock | In the server itself, on Vercel its schedule | Any service that can call an address | Another line in another file |
| Mail | Resend over HTTP | Everything that speaks SMTP: `bun run add smtp` | A setting |
| Files | S3 with a signed address | R2, Hetzner, Tigris, Garage on your own server | A setting |
| Alarm | A line of JSON to a chat | Slack, Mattermost, Google Chat, Discord | A setting |
| Spam | Our own rules and a shelf | ALTCHA, hosted by yourself, when that isn't enough | Nothing to leave |

**What we looked at and why it isn't the default** (read, partly tried, 28 December 2026):

- **Vercel Queues** keep a message for seven days at most and can't join our transaction. A message would be saved without its mail, or the other way round.
- **Workflow SDK** runs on Vercel and on a Postgres of your own, but those are two different engines, and it has 234 packages. It is right when one job has several steps that must not repeat or waits for a person. A mail doesn't.
- **pg-boss** is the best of the finished ones: the same database, our transaction, MIT. It doesn't bring a clock for Vercel either, which is the hard part. **We change to it when** we need an order, limits for each customer or a page for jobs, or when a second fault turns up in our own.
- **Inngest, Trigger.dev, Hatchet** need a service of their own when you host yourself. Trigger.dev asks for 3 processors and 6 GB of memory.
- **The shadcn registry** is made for files that nobody has yet. With a file in the way it stopped in the middle and said that all was well, and it knows no migrations and no container settings (tried, 4.24.1). Our blocks look enough like its items that one could be made from them later.
- **Vercel BotID** only works on Vercel.
- **[emulate](https://github.com/vercel-labs/emulate)** stands in for Resend and Slack in tests, and `8-agent-service` uses it. It doesn't check the signature of an upload, so `uploads` has to be tried with each real store.
- **MinIO** is archived. On your own server take Garage.

**Two things to know about Vercel.** Cron jobs are the old way, and more than one a day stops a deployment on the free plan. Schedules are their successor, still a beta: every 15 minutes at most on the free plan, and 5,000 runs a month for all projects together. That is why ours runs once an hour, the first try of every job doesn't wait for it, and a service that watches the site is the better second clock.

**What our own first version got wrong,** found by comparing it with pg-boss, graphile-worker and DBOS: it gave up after two hours without a word, a server whose clock was ahead of the database found no work, and a request that hung could be done twice.

Sources: [Vercel Schedules](https://vercel.com/docs/schedules/limits), [from cron jobs to schedules](https://vercel.com/docs/schedules/migrate-from-cron-jobs), [Queues](https://vercel.com/docs/queues/pricing), [Workflow SDK](https://github.com/vercel/workflow), [pg-boss](https://github.com/timgit/pg-boss), [graphile-worker](https://github.com/graphile/worker), [DBOS](https://github.com/dbos-inc/dbos-transact-ts), [Trigger.dev on your own server](https://trigger.dev/docs/self-hosting/docker), [shadcn registry](https://ui.shadcn.com/docs/registry/registry-item-json), [ai-startup of Vercel Labs](https://github.com/vercel-labs/ai-startup), [Resend's keys](https://resend.com/docs/dashboard/emails/idempotency-keys), [Nodemailer](https://nodemailer.com/smtp), [mail from Vercel](https://vercel.com/kb/guide/sending-emails-from-an-application-on-vercel), [R2 and S3](https://developers.cloudflare.com/r2/api/s3/api/), [Garage](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/), [Discord webhooks](https://docs.discord.com/developers/resources/webhook), [ALTCHA](https://github.com/altcha-org/altcha), [BotID](https://vercel.com/docs/botid).
