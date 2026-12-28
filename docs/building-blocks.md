# Building blocks for the backend

How storage, mail, files, limits and messages can be composed the way components are in React. Written 28 December 2026. **Status: proposed, nothing of it is built.** `counted` means we looked it up in our own code, `read` means official docs, `opinion` is a judgement. The first use is [forms and media](forms-and-media.md).

## 1. The answer

Yes, our templates need the same few things again and again. They fit into four levels.

| Level | In React | Here | Rule |
| --- | --- | --- | --- |
| Resource | The browser | Postgres, a file store, a mail sender, a clock, a model, a sandbox | Bought or hosted. The code knows an address and a key |
| Atom | `Button` | One promise with its table and its test, such as "this happens, even after a crash" | Copied into the project, called like a function |
| Block | `LoginForm` | A feature made of atoms: a contact form, a profile picture, a reminder | A recipe with a server part, a screen and a snippet for static sites |
| App or service | The page | A project that runs by itself | Only when section 4 asks for it |

**We share resources and copy code. We don't turn atoms into services.** No central mail service and no storage service.

## 2. What each template uses today

Counted in the code. "Recipe" means that the project has it after copying.

| Resource | Static, 0 to 4 | Full-stack, 5 | Chat, 6 | Agents, 7 | Agent service, 8 |
| --- | --- | --- | --- | --- | --- |
| Postgres | | yes | yes | yes | yes |
| Mail sender | | yes | yes | yes | |
| File store | planned in 2 | recipe | recipe | recipe | |
| Clock | | recipe | recipe | yes | inside |
| Model | | recipe | yes | yes | yes |
| Sandbox | | | | yes | yes |
| Telegram, Slack, GitHub | | | | GitHub | yes |

Nobody but the recipe uses a file store, and no template needs video streaming.

## 3. The atoms

| Atom | Its promise | Today | To do |
| --- | --- | --- | --- |
| `who` | We know who asks: an account, a visitor, a program with a key | Accounts built in, visitors and keys in 8, recipe `public-api` | Stay apart. A person, a stranger and a program have different rights |
| `limit` | Nobody gets more than their share, also with clicks at the same moment | Recipe `limits` counts, `usage` in 6 to 8 counts money | Stay apart. Let `limits` work for visitors too |
| `once` | What arrives twice counts once | Recipe `webhooks`, and the inbox of 8 | Name it as an atom, so a form can use it |
| `later` | It happens, also after a crash, or somebody is told | Recipe `jobs`, and the outbox of 8 | `jobs` gives up after two hours and tells nobody. Let each kind say for how long it tries, then raise an alarm |
| `send` | One message goes to one address | `sendMail` in 5 to 7, chats in 8 | One small function per way: mail, Telegram, Slack, webhook. `later` calls them |
| `file` | A file is what it says, has an owner, and goes when its owner goes | Recipe `uploads`, half of it | Look at it, make sizes, clean up |
| `forget` | What is too old is deleted | Only in 8 | One job with a number of days for each table |
| `live` | A page shows what is new | Recipe `notices` asks every 20 seconds, answers of agents stream | Enough |

**Blocks made of them:**

| Block | Atoms |
| --- | --- |
| Contact form | `limit` + `once` + `later` + `send` + `forget` |
| Profile picture, gallery | `who` + `limit` + `file` + `later` |
| Reminder, newsletter | `who` + `later` + `send` |
| Payment | `once` + `later` |
| Chat channel for an agent | `who` + `once` + `later` + `send` |
| Alarm for ourselves | `later` + `send` |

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

## 6. What is missing

1. **A block says what it needs.** Other recipes, packages, settings and resources, at the top of its file, for a program to read. Today it is a sentence.
2. **`bun run add forms`** in a project copies a recipe with everything it needs, adds its tables and settings, and runs the check. `scripts/recipes.ts` does most of it already, only for all recipes at once and only for our own test. The form service would need seven recipes, too many to copy by hand.
3. **A check that every setting arrives.** Built on 28 December: `src/server/env.test.ts` compares the settings with `deploy/compose.yml`. It found `MODEL_WINDOW` missing in `6-ai-chat` and `7-ai-agents`, the three settings of Vercel Sandbox in `7-ai-agents` and `8-agent-service`, two addresses for servers of one's own in `8-agent-service`, and the GitHub settings of `7-ai-agents` for everybody who doesn't use `sandbox.compose.yml`.
4. **Screens.** 11 of 12 recipes have only a server part. A block has three faces: the server, a screen with the classes of `kit.css`, and a snippet for static sites, as `chat.js` is for agents.
5. **One front for one server:** one Caddy and one Postgres that several projects share.

## 7. What we should not do

- **No layer that hides the provider.** `sendMail` is one function. Whoever changes the service changes the request in it.
- **No rebuilding of the agent service.** Its outbox keeps the order of a conversation, `jobs` doesn't have to. Two atoms with different promises are not a duplicate. New features use the new atoms.
- **No big library of blocks.** An atom is finished when a block needs it. The first block is the contact form.

## 8. Order of work

1. Pass on the missing settings, and the check for them.
2. `needs` in the recipes, and `bun run add`.
3. The atoms for the form: `later` for days with an alarm, `send`, `limit` for visitors, `forget`.
4. The block `forms` with its three faces, tested in both full-stack templates.
5. Several addresses behind `/api` in the static templates, and forwarding in `2-astro-vanilla`.
6. The form service as a project made with `bun run new` and `bun run add`. **That is the test of all this:** what we have to write by hand there is what the blocks still lack.
7. One front for one server, when the form service moves in beside the agent service.
8. `file`, with pictures as its first block.

**What would prove this wrong:** if step 6 needs more code of its own than the blocks gave it, the blocks are cut in the wrong places. Then stop and keep only the contact form.
