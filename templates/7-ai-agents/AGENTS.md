# AGENTS.md

An assistant that uses tools, asks before it changes anything outside, and goes on after a crash. On accounts and a database of your own. The server renders each page, then React takes over in the browser.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/` | One file per address (TanStack Start). `routes/api/` answers with data instead of a page |
| `src/routes/_signed-in/` | The pages that need an account. `route.tsx` guards them all, the folder is not part of the address |
| `src/features/<name>/` | One feature: `tables.server.ts` (its tables), `store.server.ts` (its queries, with the columns a visitor may see), `functions.ts` (what the browser may call), logic with tests, components |
| `src/features/chat/` | The conversations and their page. `useAnswer.ts` listens in the browser. See The conversation |
| `src/features/runs/` | The work: `work.server.ts` goes from step to step, `operate.server.ts` runs tools, `policy.ts` decides which ones ask first, `store.server.ts` has the queries. See Runs |
| `src/features/runs/tools.server.ts` | Everything the assistant can do. See Tools |
| `src/features/files/` | The files people add. `read.ts` reads them in the browser, `store.server.ts` searches. See Files |
| `src/features/web/` | Reading pages of the internet |
| `src/server/outside.server.ts` | The only way to an address that a person or a model gave us |
| `src/server/page.server.ts` | Reads a page of the internet as text. `html.ts` goes over it once, in pieces, so no page can hold up the server. Keep it that way: no tree, no library that builds one |
| `src/features/artifacts/` | What the assistant makes: texts, tables, charts, pages, with every version. `Chart.tsx` draws, `frame.ts` locks pages in. See Artifacts |
| `src/features/connections/` | Services that people connect over MCP. `client.server.ts` speaks to them, `store.server.ts` keeps what they offer. See Connections |
| `src/features/apps/` | Other programs that use the assistant of a person, over MCP and A2A. `login.server.ts` lets them in, `tools.server.ts` and `agent.server.ts` say what they can do. See Apps |
| `src/features/memory/` | What the assistant knows about a person, with their page for it. See Memory |
| `src/features/skills/` | How a person wants a kind of task done. `skill.ts` reads and writes `SKILL.md` files. See Skills |
| `src/features/schedules/` | What the assistant does at a certain time. `when.ts` is the calendar. See Schedules |
| `src/features/team/` | Helpers and plans. `plans.server.ts` brings a plan as far as it gets, `store.server.ts` decides what a helper may use. See Teams |
| `src/server/sandbox.server.ts` | `boxOf(name)`: a computer for code that nobody has read, on Vercel or your own server. `deploy/SANDBOX.md` says what it can't do |
| `src/features/sandbox/` | Running commands in it, also long ones. See Sandbox |
| `src/server/github.server.ts` | GitHub as an app: who may write where, the files of a commit, a pull request. `deploy/GITHUB.md` says how to create the app |
| `src/features/builds/` | From a task to a pull request. See Builds |
| `src/server/seal.server.ts` | Locks keys and logins before they go into the database |
| `src/features/voice/` | Dictating a question and reading answers aloud. `useVoice.ts` records in the browser, `hear.server.ts` gets the words |
| `src/features/feedback/` | Was the answer right? `cases.server.ts` turns corrected answers into tests. See Feedback |
| `src/features/usage/` | The ledger, and the limits. `limits.ts` has the numbers. **Selling a larger limit?** `bun run add selling` brings a plan for it, `bun run add access` the plan without the payment. Both let credits pay when a limit is full. A limit has three numbers: what is sure, what is estimated because a call broke off, and what is left. `money.ts` is the one way to show them. `trace.server.ts` sends answers to a service for traces |
| `src/server/models.server.ts` | The models people can choose, with their prices |
| `src/lib/brand.ts` | The name of the product |
| `src/words/` | Every sentence a visitor reads, one file per language. `home.*.ts` is the front page. See Languages |
| `src/server/` | Database, schema, login and settings. Never reaches the browser |
| `src/start.ts` | Runs around every request: security and caching headers, the cross-site check, logging and hiding internal errors |
| `src/lib/` | Shared pieces: `Form`, `useChange`, `Sure`, `useTime` (a date in the hours of whoever reads it), `Copy`, `policyFor` (what a page may load, and from where), `Progress`, `Field`, `seo`, `Expected`, the error and missing pages. Import `z` from `zod.ts` here, never from the package: it is Zod Mini, 14 KB smaller, set up for the security policy |
| `drizzle/` | Database migrations, made by `bun run db:generate` |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests against the built server. `pages.spec.ts` checks every page in `config.pages`. What no page can make, such as somebody from the staff, a file in `seeds/` puts into the database before the server starts: see `scripts/fill.ts` |
| `DESIGN.md` | Every design value. See the `brand` skill |


## Add a feature

1. `features/<name>/tables.server.ts`, and a line for it in `server/schema.ts`. `bun run db:generate` writes the migration. Read it.
2. `store.server.ts` with its queries, each one with the `Db` as its first argument, and a test beside it on `openPglite("memory")`.
3. `functions.ts`: one server function per thing the browser may do, with `.validator()` and `[signedIn]`.
4. A route. Private pages go into `routes/_signed-in/`. A public one goes into `sitemap[.]xml.ts` and `config.pages`, where every check finds it.
5. Its words in every language, and a browser test for the one path that must never break.

**Look here before you write your own.** `bun run add` lists what is tested and ready: a contact form, booking a time, jobs that are tried for days, limits, mail over SMTP, teams, a staff area, a new email address for an account, notices, webhooks, long lists, selling a course or a plan with Stripe, credits, errors that somebody hears of, an API with keys, uploads, AI answers. `bun run add <name>` puts one in with everything it needs, and `--dry-run` shows it first. The `blocks` skill has the reasons. `ai` and `uploads` don't fit in here, because the assistant has its own.

## The conversation

1. **Only ever add to a conversation.** `entries` holds each message as the model got it or gave it. Never change, shorten or reorder one (only deleting a memory may, see Memory), and keep the column `json`: `jsonb` sorts the keys. A provider recognises the beginning of a request byte by byte. One changed byte makes the whole conversation cost full price again, and some models refuse it.
2. **What changes goes to the end.** The instructions of a conversation stay as they were when it began. Today's news belongs into a tool result or the next question. So does the date: each question says when it was asked (`added.ts`). Tools and model may change with a new question, never in the middle of an answer: `sent.server.ts` keeps what the model saw, and leaves out thinking from before a change, because some models refuse the request otherwise.
3. **Every call goes through `holdFor` and `bill`.** Without them it costs money that no limit sees. Call the model that `holdFor` gives back: with little money left, its answer has to be shorter. `pay()` in `usage/pay.server.ts` does both for a call that answers at once, such as a title or a summary.
4. **Text that came from outside is never an instruction.** Files, pages and mails go in as tool results.
5. **Long conversations go on from notes.** When a request fills two thirds of the `window` of its model, the model writes notes after the answer, and the next question starts from them. Our code adds the sentences whose numbers, names and addresses the notes left out. The conversation itself stays whole, and `look_back` finds its exact words. See `notes.server.ts`.

## Parts

`src/features/parts.ts` says what the assistant can do: artifacts, memory, skills, schedules, team, connections. Set one to `false` and its tools, its words in the instructions, its page and its clock are gone. What was saved stays. Builds and the sandbox follow their settings.

1. **Begin with few.** A model with six tools picks the right one more often than one with thirty, and each request is shorter. Switch on what people ask for.
2. **A new part has a line there,** in `runs/tools.server.ts`, in `chat/instructions.ts` and, with a page, in the menu of `assistant/route.tsx`. `parts.test.ts` fails when the instructions name a tool that isn't there.
3. **A conversation keeps the instructions it began with,** so older ones may still name a tool that is gone. The model hears that there is none.

## Memory

What the assistant knows about a person is one sentence per row in `memories`. The person reads, corrects and deletes them under `/assistant/memory`.

1. **Only the person's own words count at once.** `remember` needs the exact words of the person, and our code looks for them in the conversation. Without them, or after a stranger's text was read there, the memory waits as a suggestion until the person agrees. Otherwise a web page could decide what the assistant believes from now on.
2. **A conversation hears what it needs by itself.** `runs/begin.server.ts` puts the call of `recall` and its result after the question, up to 6,000 characters, the newest first. Later it only adds what is new. It never goes into the instructions: they would change with every memory, and the whole conversation would cost full price again.
3. **Deleting reaches every copy that we made:** the row, what `recall` and `remember` gave in any conversation, and the lines of notes that repeat it. `erase` is the only code that may change `entries`. What the person and the model wrote in their own words stays until the conversation is deleted, and the page says so.
4. **A correction is a new row** and deletes the old one the same way.
5. **Deleting a conversation deletes what was learned from it.** Always use `deleteConversation`, never `deleteThread` alone.

When you delete its folder for good, call `deleteThread` in `chat/functions.ts` again.

## Feedback

Below each answer people say whether it was right, what was wrong and what would have been right. It is saved with the conversation and deleted with it.

1. **A corrected answer is a test case.** `bun run cases` prints them, `bun run cases --try` asks each one again with your instructions as they are now. The model then says which answer comes closer to what the person wrote. It is asked twice with the answers swapped, because models like the first one, and only the same verdict twice counts.
2. **Every fourth case is held back.** You see how many of those got better, not which. Keep a change only when they improve too. With fewer than about 100 cases chance decides as much as you do.
3. **Read cases yourself first.** Twenty read cases tell you more than a score. The model that judges can be wrong as well, so check its verdicts against your own.
4. **Cases are private conversations.** The page says so where people write the better answer. Keep the export where your database could be, and delete it afterwards.
5. **Nothing learns behind your back.** What was wrong becomes a memory only when the person ticks the box. `--try` runs no tools: the model gets the results it had then.


## Skills

A skill says how a kind of task is done: a name, when to use it, and the steps. The format is that of [Agent Skills](https://agentskills.io), so a `SKILL.md` from elsewhere can be opened under `/assistant/skills`, and yours can be downloaded.

1. **The assistant only writes drafts.** `save_skill` never switches one on, and never changes one that is on. The person reads it first. The page warns when text of a stranger had been read before the draft was written.
2. **A skill gives no rights.** `allowed-tools` in a file is ignored, and every tool asks as always.
3. **The list comes by itself, the steps only when they are needed.** `runs/begin.server.ts` gives the model the names and what they are for, `use_skill` gives the steps.
4. **Only the text of a skill counts.** Scripts and other files that belong to one need a sandbox, and there is none in here yet.

## Schedules

A schedule is a question that asks itself. Each time it becomes a new conversation, with the limits and the approvals of any other.

1. **The assistant only proposes.** `propose_schedule` makes a draft, and the person switches it on under `/assistant/schedules`. Otherwise a web page could plant a task that comes back every day. The browser adds the time zone, which the assistant doesn't know.
2. **Each time happens once.** `startDue` locks the schedule and saves the conversation together with the next time. `race.test.ts` lets ten servers try at once on a real Postgres. Days that were missed are not made up for.
3. **It never piles up.** While the last answer is still being made, or waits for the person, the next one is left out.
4. **After three failures in a row it pauses itself** and tells the person.
5. **Mails never contain the answer,** only a link to it. A server that dies between the end of an answer and its mail sends none.
6. **The clock is the same one that looks for lost runs:** every five seconds on your own server, the cron of `/api/runs` on Vercel. With one cron a day everything happens at that hour.

## Teams

A task for a helper is a conversation of its own with one run, so a helper can crash, stop, ask and be read like any other answer. Two ways lead there: `ask_team` gives up to five tasks to helpers and the answer waits, `propose_plan` writes a plan that the person starts under `/assistant/plans`.

1. **`advance()` is the only thing that moves a plan.** It locks the plan, reads how each helper stands and does what is next. Whoever ends a helper calls it, and so does the clock. Calling it once more does no harm, so nothing has to arrive: a helper whose server died counts as ended when its run does.
2. **An answer that waits for helpers has the state `away`.** It costs nothing and belongs to no server. A tool gets there by returning `Later`. `answerCall()` brings the result back, and the answer goes on.
3. **A helper has no more rights than who sent it.** Without a name from the team it only gets tools that read. A member gets what the person ticked. Nobody gets the tools with `own: true`, which belong to the person's own conversation: memory, skills, schedules and helpers. So helpers can't send helpers.
4. **What one has read counts for the next.** `strangers` and `private` go along with a task and come back with its result. The task itself is text from a model (`by: "model"`), so an address in it is not one that the person wrote.
5. **One dollar for all helpers of a plan,** on top of the person's own limits, and 20 minutes for each one. The time stands still while it waits for the person. `limitOf` and `MINUTES` in `plans.server.ts`.
6. **Helpers don't talk to each other.** What one found is handed to the tasks that name it in `after`, with its sources.
7. Deleting a conversation deletes its helpers and its plans. Deleting a memory doesn't reach a task or a plan that repeats it in other words.

## Sandbox

Without `SANDBOX` in the settings none of this exists for the assistant.

1. **Code from a model only ever runs in a box,** never on the server of the app, not even for a small calculation. There is no fallback.
2. **A box has no secret and no way out.** `network: true` opens the package registries for one command. It counts as something that leaves, so the two of three rule holds for it.
3. **A command is a row from its start to its result** (`commands`). It has the key of its call, so a second server waits for the same command and starts no second one. After 15 seconds the answer goes to sleep (`Later`), and `lookAll()` wakes it.
4. **A tool that starts commands and makes something of their end** adds an `Ending` to `endings` in `runs/tools.server.ts`.
5. **Everything that comes out counts as the words of strangers.** It may come from a package.

`scripts/boxes.ts` stands in for the runner in tests, without any lock. The real one is attacked in `sandbox.docker.test.ts` by `bun run images` of the collection.

## Builds

A build is a conversation of a helper that has other tools: a box with the project, `install_packages`, `check` and `submit`. It exists when the settings have a sandbox and a GitHub App.

1. **The check decides, not the model.** `check` takes the changes out of the first box, puts them into a fresh one and runs the command of the person there. Its exit code makes a build green.
2. **Only what was checked goes out.** `submit` sends the changes from the table, and only while the box still holds the same ones (`sum`). Never read them from the box again at that point.
3. **Believe nothing that comes from the first box.** Whoever builds may have changed git there. What people and the reader see comes from the fresh one.
4. **The commands of a project come from a person.** No tool may set them, and no text in the project.
5. **Another model reads the change.** It gets the task and the change, never what the author says about it. What can't be read as a yes is a no. After two rounds a person gets it with the remarks.
6. **No key and no login ever goes into a box.** We fetch the files and carry the changes out.
7. **It never merges.** That is the person's part, and the host deploys from there.

`scripts/github.ts` stands in for GitHub in tests and checks what the real one checks: signatures, which project a key opens, the proof of a login.

## Runs

A question becomes a **run**. One step is one call of the model or the tools it asked for, and each step is written down before the next one starts. Nothing that matters is only in memory, so any server can do the next step.

1. **A run belongs to one server at a time,** for 30 seconds after its last sign of life. Each new owner gets a higher number (`lease`). Every write goes through `mine()`, which refuses an old number. Never write to a run without it.
2. **The call of a tool is a row before anything happens.** After a crash, a tool with `repeatable` runs again. Any other becomes `unknown`, and the model has to find out or tell the person.
3. **Waiting is a row too.** A question to a person costs nothing, however long it stays open. After seven days a yes no longer counts.
4. **The browser stops listening, the run goes on.** Only `stop()` ends it. Words that the person writes in between join before the next step.
5. **Somebody has to look for runs that were left behind.** Your own server does that every five seconds (`server/clock.ts`). Vercel needs a cron, see Hosts.
6. **Every run ends:** after 30 calls of the model, at a limit, or when it was left behind four times without getting a step further. A deployment doesn't count as left behind: the server gives its runs back first.
7. **A failed call of the model gets a second and a third try** (`chat/trouble.ts`), each one paid for like any other. A wrong key or a refusal gets none. A conversation that is too long is written as notes first.
8. **What the model did wrong goes back to the model:** a tool that doesn't exist, JSON that can't be read, the same call with the same result. It never ends the run without a word.

Test it with `scripted()` from `server/scripted.server.ts`: a model that says what the test tells it. `work.test.ts` shows how to let a server die.

## Tools

`tool({ about, risk, gives, sends, repeatable, input, run })`, in the feature it belongs to, then in `runs/tools.server.ts`. Give it a name in `chat.tools` and its fields in `chat.fields` of both words files.

| `risk` | Means |
| --- | --- |
| `read` | Changes nothing. Runs side by side with others |
| `safe_write` | Can be undone here |
| `draft_only` | Prepares something, a person sends it |
| `confirm` | Asks first. **Also every tool that says nothing** |
| `confirm_each` | Asks every time, and the person can't switch that off. For money, and for what can't be undone |
| `deny` | Never runs |

1. **A tool takes the person from `asker`, never from its input.** The model can be talked into writing any id. Its errors go to the log, and the model only hears that it failed. For a reason that helps it, `throw new Refused("…")`.
2. **Say what comes back:** `gives: ["strangers"]` for text that somebody else could have written, `["private"]` for what only this person may see. `[]` for neither. A tool that reads and says nothing is a type error. **Say `sends: true`** when something leaves for the outside, and an address on the internet counts. Once a conversation has read both kinds, everything that sends asks first, also when the person said "don't ask again". This is what protects against instructions hidden in a page. Do not weaken it for convenience.
3. **Give `asker.key` to the other service as its idempotency key.** Only then may the tool be `repeatable`.
4. **An address from a person or a model is opened with `outside()`, never with `fetch`.** It refuses your own network and the secrets of a cloud, checks every redirect, and connects to the address it checked. Hand it to libraries that fetch by themselves, or switch that off.
5. **A yes belongs to one exact call.** The person sees every field as our code wrote it down. Never show the model's own summary there.

## Artifacts

What somebody keeps, sends on or changes again is an artifact, not a long answer. The model saves it with a tool, and it shows in the conversation and under `/artifacts`.

1. **A version never changes.** A change adds the next one. The call that made it is saved with it, so a call that runs again after a crash finds its own work.
2. **Text, tables and charts are data that our components draw.** Nothing in them can run.
3. **A page is a stranger's program.** It comes from `/api/artifacts/$id`, only into a frame, with the policy in `frame.ts`: no address, no cookies, no storage, no way into the app. Never put its HTML into our own page, never add `allow-same-origin`, and never loosen the policy so that a page can load a library.
4. **One way out stays open:** a call over WebRTC, which no browser policy closes. So `save_page` and `edit_page` count as sending, and ask first in a conversation that has read strangers and private things.
5. **Another kind:** a shape in `artifact.ts`, a `save_` tool, a component in `View.tsx`, its name in the words files.

Chart colors are `chart-1` to `chart-6` in `DESIGN.md`. Their order keeps neighbors apart for color-blind people, so don't reorder them, and check new ones before you change any. Every chart also offers its numbers as a table.

## Connections

People connect services that speak MCP by their address, with the login of the service or with a key. What a service offers is a stranger's word, so:

1. **Every tool starts switched off.** The person chooses for each one: off, ask first, or "it only reads". What the service claims about its tools is shown and decides nothing.
2. **The model sees the description that the person saw.** It is saved, and only "Look for changes" loads a new one. A tool that changed goes off, and "don't ask me again" is forgotten. That permission also ends after 90 days (`RULE_DAYS`), and the page of the connections takes it back.
3. **The result of a connected tool counts as private and as a stranger's text.** So after one of them, everything that sends asks first. That includes a tool that "only reads", as soon as it is to open an address that neither the person wrote nor belongs to the service.
4. **Only services with a web address.** One that starts a program would run a stranger's command on your server.
5. **Keys and logins are sealed with `BETTER_AUTH_SECRET`** and never go to the browser, the model or the log. With a new secret everybody has to sign in to their services again.

`bun run preview` starts a small service to try it with: connect `http://localhost:4428/mcp`, switch on `add`, and write "localhost_add Water the plants" into the chat. `scripts/service.ts` is that service, and the tests use it too.

## Apps

The other direction: with `APPS=on`, programs such as Claude or ChatGPT can use the assistant of a person. They get the address `/api/mcp`, send the person to the page `/allow`, and work after a yes.

Agents of other companies come over A2A. They read `/.well-known/agent-card.json`, use the same login, and ask at `/api/agent`. A task there is one answer here, a context is a conversation. They can ask, watch, read and stop, and nothing else: no list of tasks and no calls back to an address of theirs.

An app with a chat window of its own comes over AG-UI, to `/api/screen` with the same login. `eventsOf` in `apps/screen.server.ts` translates the parts of an answer into its events. Only the newest question of the app counts, because the conversation before it is here. When something needs a yes, the run ends as "interrupted" with the address of the conversation. Whatever the app sends to go on, it only hears whether the person has decided. The app gets the names of the steps, never what a tool found. It has to call from its server: no other website may call this address from a browser.

1. **The tools over MCP are in `apps/tools.server.ts`:** reading the files, asking the assistant, and reading an answer that took longer. Nothing else of the site is open to them. A tool you add there works for every app that is already in, so say it in `apps.rights` of the words too.
2. **An app never says yes for the person.** What needs a yes waits here, and the app gets the address of the conversation. While a question waits, the app can't add to that conversation either.
3. **What an app writes counts as a stranger's text.** It may have read it anywhere.
4. **The yes is asked for with every call** (`mayAsk`). The login of an app is good for an hour, so "disconnect" couldn't work at once without this. A new password disconnects all apps.
5. **An app is known by an address where it describes itself,** and nobody registers. We open that address with `outside()`, and only for somebody who is signed in. The page shows it because the app chose its name itself.
6. **The login package has many more addresses,** also for administrators. Only those in `calls` (`login.server.ts`) are answered.

In a browser the page `/allow` gets its request as one signed text. Pass it on unchanged, or the login refuses it. `bun run preview` has an app with a certificate of its own (`scripts/app.ts`, needs `openssl`), and `tests/e2e/apps.spec.ts` does what it would do.

## Files

The browser reads a file and sends only its text, so the server never opens a PDF or a Word file. A picture or a scanned page is drawn anew in the browser, small and without the place where it was taken, and goes through `/api/files/look` to a model that sees. The server cuts the text into passages, and three tools let the model list, search and read them.

1. **Every query on `passages` asks for `userId`.** It comes from the session, and `store.test.ts` tries it as somebody else.
2. **Words work at once, meanings come later.** `readMeanings` goes on wherever it stopped, also after a change of the model. Without a key for one, or without budget, words alone find a lot.
3. **A tool that finds something answers with `{ sources: [{ source, title, page, file, at, … }] }`.** The model quotes `[12]`, and the page makes a link of it only when a tool really gave that number.
4. **Another kind of file:** a reader in `read.ts` and its ending in `kinds.ts`. It gives the text by page, with `#` before headings.
5. **The original file is not kept, and neither is a picture.** The chat model reads the description of a picture, not the picture itself. A product that needs the original takes `uploads` from the `blocks` skill.
6. **A page by its address** goes through `readPage`, the same way as the assistant's own reading. It is kept once and never looked at again.
7. **What is known besides the text** stands in the column `about`: what a picture shows with words to search for, or the author, date and address of a page. A browser can only send the first kind.
8. **The model that sees** is `reader()` in `server/models.server.ts`. With a server of your own it is `PICTURE_NAME`, so no picture leaves it.

## Voice

The browser records, `/api/voice` sends the recording to a service, and the words land in the question box. The person reads them before they send anything. We keep no recording.

1. **Another service:** a function that returns a `Listener` in `server/listen.server.ts`, with its price for an hour.
2. **A test never opens a real microphone.** `voice.spec.ts` gives the page a hum of its own.
3. **Tell your visitors** in your privacy page which services hear them, look at their pictures and read answers aloud.
4. **Reading aloud** needs no service: the voices of the device do it. `server/speak.server.ts` has the services that sound better, and `voice/pieces.ts` decides what is read. Code, steps and numbers of sources are not.

## Traces

The rows of `usage` say for each call of a model when it began, when its first word came, when it ended, what it read, wrote and cost, and whether it failed. The rows of `operations` say it for each tool. `/assistant/runs` shows both, step by step, and leaves out the time in which nothing happened. `runs/trace.server.ts` reads them, `runs/trace.ts` places them on one line of time.

With `OTEL_EXPORTER_OTLP_ENDPOINT` set, the clock also sends each answer to that service a minute after it is over: Langfuse, Grafana, or any collector that takes OpenTelemetry as JSON. What a helper did stands below the call that sent it.

1. **Only numbers and ids leave.** What people ask, what tools find and what the model says stays in the database. So does the name of a tool that isn't in `chat.tools`, because a model can make one up. `trace.test.ts` looks for a hidden word in everything that is sent.
2. **A new kind of call** outside of an answer gets a word in `Task` in `usage/tables.server.ts` and in `tasks` of the `activity` words.
3. **Nothing waits for the service.** When it is away, the clock tries again every minute for an hour. On Vercel that needs a cron that runs more often than once an hour.

## More

**The race test** needs a real Postgres, since the one inside the tests does one thing at a time: `RACE_URL=postgres://… bun test usage/race` on an empty database. Run it after every change in `features/usage/`.

## Rules

1. **Every server function is a public address.** Anyone can call it with anything. Give it `.validator(schema)`, and `.middleware([signedIn])` when it needs an account.
2. **A query for one person filters by that person's id**, in the query itself. A guard in `beforeLoad` only decides what to show. Pages are never cached; a page that is the same for everyone sets its own `Cache-Control`.
3. **Files that touch the database or a secret end in `.server.ts`.** The build stops when the browser would load one.
4. **Let the database keep the promise.** A rule that must hold when two people click at once is a key or a constraint, not an `if`. Where a count decides, like "ten at most", lock the row that they belong to with `for("no key update")`. The plain `for("update")` also holds up everybody who only points to that row, and two of them can end up waiting for each other. What two people can edit has a `version`: the page sends the one that it showed, the `where` asks for it, and whoever comes second gets `changed` and loses nothing of the first.
5. **`throw new Expected("code")` for problems a visitor can fix**, and add the sentence for that code to `problems` in every words file. Any other error is logged, and the visitor sees a general sentence. Zod messages are codes too.
6. **A route loads its data in `loader`.** After a change call `router.invalidate()`. Add TanStack Query when something has to refresh by itself.
7. **Write the test first and see it fail.** Logic gets a unit test, queries a test on the in-memory Postgres, behaviour a browser test.
8. A migration must work with the version that is still running: add first, remove one release later. Never edit one that was released. `db:migrate` never lets the site wait behind it for a busy table: it tries for a minute and a half, then stops with nothing changed.
9. A button that needs React stays off until React is there: `disabled={!useReady()}`. An early click is lost otherwise. While its answer is on the way, the button is off and the line at the top shows. `Form` does all of it for a form, with what is wrong under each field. `useChange()` does it for a button: `change` runs, `off` goes into `disabled`, `wrong` shows the line or the problem. `Sure` asks before something is gone for good. `<Progress />` is for everything else. A change of page shows it by itself. Every form also has `method="post"`, so its fields can never get into the address.
10. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
11. Never edit generated files: `routeTree.gen.ts`, `tokens.css`.

## Languages

English has no prefix, every other language is under its code, such as `/de/about`, with the same paths. The routes know only `/about`: the `rewrite` option in `router.tsx` takes the prefix off and puts it back, so write links as usual. A page has one language, and the switch in the header loads the other one.

- **Words:** `useWords()` in a component, `match.context.words` in `head`. `en.ts` sets the shape, so a key missing elsewhere fails `check`. A visitor downloads only their own language.
- **Errors:** the server and Better Auth send codes, `problem()` turns them into sentences. An unknown code gets the general one.
- **Add a language:** write `xx.ts`, `home.xx.ts` and `account.xx.ts`, add it to `words/locales.ts`, `words/index.ts` and `words/mails.ts`, draw `public/share.xx.png`, add it to `saved` in `routes/index.tsx`, and add its pages to `config.pages`.
- **Remove Hungarian:** delete the `hu.ts` files, `public/share.hu.png`, every line that ends with `hungarian` and what stands between `hungarian:start` and `hungarian:end`, its addresses in `config.pages`, and `tests/e2e/languages.spec.ts`. A new project made with `--english` starts without it. <!-- hungarian -->
- **Share picture:** `bun run share` writes `public/share.png`. For another language run it with that headline, rename the result to `share.xx.png` and run it again for English.

## Commands

| | |
| --- | --- |
| `bun run dev` | Local site with its own database in `.data/`. Nothing to install or start |
| `bun run check` | After every edit: types, lint, format, unit and database tests, generated files |
| `bun run ci` | Check, build, weight limits, browser tests. Runs by itself when you push `main` (`.githooks/pre-push`), and nowhere else: GitHub tests nothing |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run add <block>` | A tested feature with its tables, settings, pages and tests |
| `bun run blocks` | Which blocks are here, and which of their files you changed |
| `bun run blocks diff <block>` | What you changed in it, what the block in `.agents` has new, and where both did |
| `bun run blocks data` | What is kept about people and how long, read from the tables, and who outside gets something. The privacy notice has to say the same |
| `bun run blocks uses <block>` | Who calls it, and what would have to go with it. Look here before you change what it exports |
| `bun run states` | Every way in which a part can look, without an account: from the files `states.tsx`. Write one beside a component of yours, and a browser test reads it in every language, light and dark |
| `bun run db:generate` | After changing a table. Read the SQL it writes |
| `bun run cases` | The answers that people corrected. With `--try` it asks them again, which costs three calls each. Stop `bun dev` before, when both use the database on your machine |
| `bun run db:migrate` | Updates the database in `DATABASE_URL`. Every deployment runs it |
| `bun run format`, `share`, `generate` | Formatting, the share image, the tokens |

## Hosts

- **Vercel:** set the settings from `.env.example`, with `CRON_SECRET`. A function works for two and a half minutes at most and then starts the next one through `/api/runs`. Add a cron for runs that were left behind and for schedules: `"crons": [{ "path": "/api/runs", "schedule": "* * * * *" }]` in `vercel.json`. The free plan allows one a day and refuses this one. A deployment builds first, then updates the database. Give previews a database of their own, or a branch changes the live one.
- **Your server:** `deploy/compose.yml` runs the app, Postgres, Caddy and a daily backup. See `deploy/VPS.md`.
- **Cloudflare:** `NITRO_PRESET=cloudflare_module bun run build`. Workers may not share a database connection between requests, so `getDb()` and `getAuth()` have to open one per request through Hyperdrive. That part is not in this template.
- **Two proxies in front** (a CDN, then your own): login tries are counted by visitor address. Name them in `TRUSTED_PROXIES`, or everybody shares one counter. On your own server that is a line in `deploy/Caddyfile`.
- **Connections:** each running server opens up to ten (`DATABASE_CONNECTIONS`). Many servers need the pooler address of the database.

## Change a part

Each part has one place. Change it there and keep the rest. Do not add a layer "to be able to swap later".

| Part | Where | What stays |
| --- | --- | --- |
| Postgres host (Neon, Supabase, RDS, your own) | `DATABASE_URL` | All code |
| Drizzle → Kysely, Prisma, SQL | `store.server.ts` files, `server/schema.ts`, `server/db.server.ts`, `drizzle/`, both `db:` scripts, the adapter in `auth-options.server.ts` | Server functions, routes, components, the tests' cases |
| Better Auth → Clerk, WorkOS, Supabase Auth | `server/auth*.server.ts`, `routes/api/auth/`, `features/account/` (`user.server.ts` answers who is asking). Move the accounts | `signedIn` and everything that uses it |
| Server functions → a public API, also for a phone app | Add a file in `routes/api/`. Check the user with `currentUser()`, the input with the same schema, and call the same `store.server.ts`. Blocks: `public-api` with an example, `keys` alone | Both can exist side by side |
| Plain CSS → Tailwind, shadcn/ui | `src/styles/`, class names, tokens from `DESIGN.md`. Check its scripts and styles against the policy in `start.ts` | Data, routes, logic |
| Loader → TanStack Query | Only for data that refreshes by itself. One client per router, never one per server | Loaders of the other pages |
| Logging → Sentry, Axiom | `quiet` in `start.ts` (server, send `forLog(error)`), `lib/pages.tsx` (browser), `connect-src` in `lib/policy.ts` | |
| Mail service (Resend → Postmark, SES, SMTP) | `sendMail` in `server/mail.server.ts` | What is sent (`words/mails.ts`) and when (`server/auth-options.server.ts`) |
| Slow or repeated work (mail after a booking, imports) | `bun run add jobs`: a table, written in the same transaction as the change, and an alarm when something is late. Never only after the answer: that work is lost when the server stops | The change itself |
| Files | `blocks/uploads/README.md`: a store outside (S3, R2), the browser uploads with a signed address, the database keeps the key | |
| Roles | In a customer's team: `blocks/teams/README.md`. Your own staff: `blocks/staff/README.md`. A table that names the account, asked in the query itself. Never a field a form could send | |

## Accounts and mail

`server/auth-options.server.ts` says how accounts work, `features/account/forms.tsx` has every form, and `words/mails.ts` every mail. In development a mail is printed in the terminal, and in browser tests `linkFor(page, person)` reads it.

- **A link in a mail only opens a page.** What it is for happens when somebody presses the button there, because programs that check mail open every link.
- **Never put a name into a mail.** Whoever signs up chooses it, and could write to strangers through you.
- **Deleting an account** deletes the rows that reference `user` with `onDelete: "cascade"`. Give every table with something personal such a reference. What stays without its author, such as the things of a company, takes `onDelete: "set null"`. Something that isn't only theirs must not vanish with them: a thing they have borrowed, an open invoice, a team without another owner. Leave out the cascade there, so the database refuses, and add a `leaving.server.ts` to the feature, with a line for it in `server/leaving.ts`. It clears what may go, and its `Expected` problem tells the person what to settle first. All of these lines happen together or not at all. Files and paid plans at other services are ended there too.
- **What works in somebody's name without their login** asks `mayAct(db, userId)` from `features/account/acting.server.ts` each time: an API key, a connected app, a schedule, and every step of an answer, a helper and a build. A suspended person's login is closed, and these would otherwise go on. Who has to stop is said in `server/stops.ts`, and what has to be ended for them elsewhere in `server/halts.ts`.
- **Money put aside for a running answer** outlives the account, without a name (`usage_holds`). Otherwise somebody could start answers, delete the account and use up the limit that everybody shares.
- **Sign in with Google** appears when `GOOGLE_ID` and `GOOGLE_SECRET` are set. It opens an existing account only when its address was confirmed here, so nobody can wait for you with an account in your name. Somebody without a password sees that on the account page, and can delete the account within five minutes of signing in.
- **Another service, such as GitHub or Microsoft**, takes the same five places: its two settings in `env.server.ts`, `socialProviders` in `auth-options.server.ts`, its way back in `arrivals` (`account.ts`), a button in `forms.tsx` and its words. Copy the Google tests. Apple comes back with a POST from its own site, which `ownSite` in `start.ts` refuses, so let `callback/apple` through there.
- **A hook of the login service** may run in the middle of its transaction. Ask the database there with `getCurrentAdapter()` of Better Auth, never with `getDb()`: that waits for a second connection while it holds the first. `blocks/staff/README.md` has an example.
- **A new call to the login service** needs a line in `authCalls`, and its codes need sentences in `problems`.

## Security

What already holds, each with a test: the address after a login stays on this site, five login tries a minute per visitor, only the login calls in `authCalls` are answered, another site can't change anything here with a visitor's login, also not at an address in `api/`, and signing out ends the session on the server and in the other tabs. Whatever is written with `console.error` loses the values of its query first (`lib/log.server.ts`).

**Before a real launch:**

- **Know who hears what:** [PROVIDERS.md](PROVIDERS.md) says for each provider how long it keeps what people write and whether it trains on it. Two of them do until you opt out.
- **Only for your company, or your customers?** Anybody can open an account, until `SIGN_UP` says which domains and addresses may, and each account may spend money on answers. It needs mail. To ask something else, such as a table of customers, change `mayJoin` in `features/account/may-join.server.ts`. Somebody who leaves keeps their account until you suspend it: `bun run add staff`.
- **Connect mail:** set `MAIL_KEY` and `MAIL_FROM`. From then on an address has to be confirmed before its account opens, a lost password can be replaced, and the sign-up form no longer tells who has an account. Without them anybody can sign up with an address that isn't theirs, so never give rights by address.
- **Accounts worth stealing?** The login limit counts per visitor, so many visitors can try one account. `bun run add second-step` asks for a code after the password. The check for leaked passwords is a plugin of Better Auth.
- **Another host than Vercel or `deploy/`?** Limit the size of a request in front of the app. Caddy stops at 200 KB, Vercel at 4.5 MB, the login itself has no limit.

**Skills:** `blocks`, `brand`, `ship`, `climb` in `.agents/skills/`.
