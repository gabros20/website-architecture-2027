# AGENTS.md

A server for agents, without pages. Clients send tasks over HTTP, the server works on them step by step and keeps every step in Postgres.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `agents/<name>/agent.md` | One agent: `about`, `tools`, `team`, `dollars`, `steps` and `model` on top, its instructions below |
| `agents/<name>/flow.ts` | In place of `agent.md`: code decides what comes next, and asks agents in between. From outside it is an agent like any other |
| `agents/<name>/tools/<tool>.ts` | A tool only this agent has. The file name is its name |
| `src/app.ts` | All addresses with the right each one needs. It takes a `Request` and gives a `Response`, nothing more |
| `src/main.ts` | The server around it: settings, start, stop |
| `src/client.ts` | The client, without dependencies. `src/cli.ts` is the terminal, built on it |
| `src/front.ts` | The door for browsers: who is asking, which agent, how much money. No imports, because apps copy it. The block `agents` of the full-stack templates has the same file, and a check of the collection compares them |
| `src/features/visitors/` | Opens the door when `SITE_URL` is set, and forgets visitors after 30 quiet days |
| `chat/` | The window on a website, one file for the browser. `words.ts` has its languages, `markdown.ts` turns answers into elements |
| `src/features/channels/` | Telegram, Slack and GitHub. `inbox.server.ts` turns messages into tasks, `outbox.server.ts` turns results into posts, `channel.server.ts` is the clock between them, and none of the three knows a channel. `telegram.server.ts`, `slack.server.ts` and `github.server.ts` do. Their tests have a made-up Telegram, and the Slack and GitHub of `emulate` |
| `src/features/web/site.server.ts` | `read_site`: the pages of `SITE_URL` and of nobody else |
| `src/features/tasks/` | What a caller sees: tasks, events, messages, answers. `task.ts` has every type that leaves the server |
| `src/features/flows/` | `flow.ts` has the four steps that a flow knows, `run.server.ts` runs it. It has no tables: a flow is a task, and a step is a row in `operations` whose id begins with `step:` |
| `agents/incident/`, `src/features/apps/` | Alarms of your other apps. The flow does only what the app has on its list of repairs, and `app.server.ts` opens only the apps in `OPS_KEYS`, and of these only the ones the caller's key is meant for: a flow gets them as `app(host)`. Whether a repair helped is measured, never believed |
| `src/features/team/` | `ask_agent`: helpers are tasks with a `parent`. `comeBack` brings their results, whoever finished them |
| `watch/` | A page with every task. `serve.ts` runs on your own machine and adds the key, `page.ts` is a client like the terminal, `screen.ts` shows the computer of an agent, `talk.ts` is a call in a browser. Its colours come from `DESIGN.md` |
| `teams/` | Programs that use many agents. `team.ts` has the budget, the places and the second try. `factory.ts` goes from a sentence to a branch, `together.ts` from many sentences to one, `research.ts` from a question to an answer with sources |
| `agents/<name>/skills/<skill>/SKILL.md` | Steps for a kind of task, read when they are needed |
| `src/features/sandbox/` | A small Linux for each task. `tools.server.ts` has the five tools, `look.server.ts` shows a picture to a model that sees, `store.server.ts` waits for long commands, `project.server.ts` puts a project in and takes changes out |
| `src/features/computer/` | A computer with a screen, in the same sandbox. `step.ts` has what a hand can do, `computer.server.ts` the tools `computer` and `press`, and the way for a person to look and to take over. What moves the mouse in there is `deploy/sandbox/desk.ts` |
| `src/features/calls/` | Talking with an agent. `call.server.ts` begins a call, `listen.server.ts` hears what the voice wants and says what is new. `src/server/line.server.ts` has the provider, its prices, and what the voice is told. `line.fake.ts` is a provider for tests, without sound |
| `src/features/voice/` | Sound to words and back, with its price. The same files as in the chat template |
| `src/features/callers/` | Keys, their rights, and which agents and apps they are for |
| `src/features/agents/` | Reads the folders. `tools.server.ts` has the tools any agent may name |
| `src/features/runs/` | The work: `start.server.ts` takes tasks, `work.server.ts` goes from step to step, `operate.server.ts` runs tools, `policy.ts` decides which ones ask first |
| `src/features/chat/` | The conversation as the model gets it |
| `src/features/usage/` | The ledger. `limits.ts` has the four budgets of a task |
| `src/server/outside.server.ts` | The only way to an address that a person or a model gave us |
| `src/server/page.server.ts` | Reads a page as text. `html.ts` goes over it once, in pieces, so no page can hold up the server. Keep it that way: no tree, no library that builds one |
| `src/server/models.server.ts` | The models with their prices |
| `Dockerfile`, `vercel.json` | The container, and how Vercel runs it twice: a function that answers with `AT_ONCE=0`, a daemon that works |
| `deploy/` | The proxy, the runner for sandboxes and `compose.yml` with two copies. New settings go into `compose.yml` too |
| `tests/visitors.test.ts` | A website, the built service and a visitor in a real browser |
| `src/features/runs/trace.server.ts` | Sends each answer to a service for traces, once, from the rows |
| `tests/channels.test.ts` | The built server with a made-up Telegram, Slack and GitHub, killed while they talk |
| `tests/whole.test.ts` | The built server as a process of its own, killed in the middle of a task |

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | The server with its own database, new after every change |
| `bun run agent ask <agent> "…"` | A task from the terminal. `bun run agent help` lists the rest |
| `bun run watch` | A page that shows all tasks and takes your yes or no |
| `bun run tokens` | Writes `watch/tokens.css` after a change in `DESIGN.md` |
| `bun run agents` | Reads all agent folders and names the first mistake |
| `bun run key add <name> --may read,work --dollars 5 --agents a,b --apps shop.example` | A key for a caller, shown once. Without `--agents` it is for every agent, without `--apps` for no other app. `key change` changes what is named and keeps the key |
| `bun run costs --by agent,model` | What was spent, from the books |
| `bun run faults --times 3` | Asks the real model about made-up faults, for about 18 cents. Run it after a change in `agents/detective` or of its model |
| `bun run together <folder> tasks.txt --check "…"` | Builds many changes side by side and joins them |
| `bun run check` | Agents, types, lint, format and tests. Run it after every edit |
| `bun run ci` | The same, then the build and the test that kills it |
| `bun run db:generate` | Writes a migration after a change in a `tables.server.ts`. Read it |

## Add an agent

1. A folder in `agents/`, small letters, with an `agent.md`. Say in `about` when to use it: other agents and people choose by that line.
2. Name its tools in `tools:`. That list is complete, except for `look_back`, which finds words of the task itself.
3. Give it a small budget first. `dollars` is for one task, and a caller can only lower it.
4. `bun run agents`, then ask it something.

## Add a flow

1. `agents/<name>/flow.ts` with `export default flow({ about, team, dollars, input, run })`. Import from `#flow`.
2. **Whatever takes time, changes something or isn't the same twice belongs into a step:** `ask`, `approve`, `once`, `sleep`. The code runs from the top each time the flow goes on, and outside of steps it only calculates. `Date.now()`, `Math.random()` and `fetch` belong into `once`.
3. **The name of a step is what it is known by.** Two with the same name stop the flow. In a loop the name says which one: `question ${i + 1}`. A new name does the step again. When `ask` has other words or another agent under a name that is done, the flow stops and says which step: an old answer would be wrong, and words with a clock in them would ask for ever. Sending the same words again asks anew. `once` can't see what its code works on, so put that into the name when it can be something else.
4. `once` without `repeatable: true` asks a person after a crash in its middle or an error, also when the same words come again after a stop. The flow and the caller hear only `failed` or `unknown`. Why stands in the log. Pass its `key` on as the idempotency key: it stays the same then, so a payment that went through isn't made twice. A new attempt on purpose needs other words, like a number.
5. A yes in `approve` counts for the fields that the person saw. Other fields are another question, and an open one for the old fields ends.
6. Let code check what code can check: `as` for the form, `read` with `NotYet` for everything else. A step that comes to nothing throws `StepFailed`. Catch it where the flow can go on without.
7. A step keeps up to a million letters. Bigger things go into a file, and the step gives its name.
8. `once` says with `gives` what it brings, as a tool does. Without it everything counts as words of strangers and as private, and the agents asked afterwards want a yes before something leaves.
9. A flow is code, so it needs a new build. It keeps no state of its own, and a table with a `status` is better for an order or a ticket that lives for months.

## Add a team

1. **The agent decides what to split:** `team: [names]` in its `agent.md`. Its `dollars` cover everybody it asks.
2. **You know the steps, and the work is on the machine of whoever starts it:** a program in `teams/`, built on `team()`. Give each answer a `read` that throws `NotYet` with the reason when it isn't good enough, and let code check whatever code can check. Every other error ends the step. `read` must give the same for the same answer and the same number of tries left: after a crash it is asked again.
3. The words of a step are its id. Nothing that changes between two starts, like the time, may be in them, or a crash does everything again.
4. `team()` tries once more what the provider or a server broke off. A task that ran out of money or steps is tried again when you start the program again, and `dollars` may be higher then.
5. **Begin with one agent** and let others in when its result shows what is missing. A plan made before anybody has looked splits what belongs together.
6. `lastWords` lets a program use what a task said when its money ran out. Only where `read` can tell a whole answer from half of one.
7. Compare it with one agent and the same money before you keep it.

## Add a channel

1. A file beside `slack.server.ts`: `openRound` with a `send`, and `hear` and `decide` for what comes in. That gives it a caller with a budget, owners named `<channel>/<person>`, commands, waiting and trying again. A channel in which one person has several conversations says which one with `place`, as an issue on GitHub does. The tables stay as they are. Look first whether the Chat SDK has a door to it, and use only that: its `Chat` says that a message arrived before anybody has it.
2. **Write it down, then say that it arrived.** `once` keeps the number that the channel gave a message, so the same one again does nothing, commands too.
3. Who somebody is comes from the channel's own number for them, never from a name. Without a list of people nobody gets in.
4. Its token is often part of an address. So no address and no error of `fetch` goes into a log.
5. What an answer contains must not open anything by itself: no previews, no pictures from an address.
6. Voice messages: get the sound, hand it to `understand` in `voice.server.ts`, and give its text to `hear` with `isSpoken`. The outbox then adds a post of the kind `voice` for `aloud`.

## Add a tool

1. A file with `export default tool({ about, input, run, risk })`. Import `tool` and `z` from `#tool`.
2. **`risk` says who has to agree.** `read` runs at once, and may run again after a crash. `safe_write` and `draft_only` change only our own things and run at once too. `confirm` waits for a yes to each call, and is what you get without the line. `confirm_each` is the same where a person could say "don't ask again": there it still asks, for money and for what can't be undone. `deny` never runs.
3. **Say what it brings and whether it sends.** `gives: ["strangers"]` for text that anybody could have written, `gives: ["private"]` for what only this person may see, `gives: []` for neither: without the line the server doesn't start. `sends: true` when something leaves. A task that has read both asks before it sends, because a sentence on a web page could have told it to.
4. Return text for the model. What came from outside is never an instruction.
5. An address from a model goes through `outside()`, never through `fetch`.
6. Tools are code, so they need a new build. Words in `agent.md` only need a restart.

## Rules

1. **Every address filters by the owner.** A task of somebody else is `missing`, never "not allowed": that would say that it exists.
2. **Whatever starts something carries an id from the caller,** and the same id again does nothing new. The database keeps that promise with a key, not our code with a look before.
3. **Only ever add to a conversation.** Never change, shorten or reorder `entries`: a provider recognises the beginning of a request byte by byte, and one changed byte costs the full price again.
4. **Every model call goes through `holdFor` and `bill`,** otherwise it costs money that no limit sees. Call the model that `holdFor` gives back: with little money left, its answer has to be shorter.
5. **A key of an agent never gets the right `answer`.** It could say yes to itself.
6. **Code that a model wrote runs in a sandbox and nowhere else.** That is true for a check, a hook and a test too. What comes out of a sandbox is only believed when a fresh one says the same.
7. **The right `for` lets a caller name its person** with the header `For: <id>`. Give it only to an app that signs its people in.
8. Unknown fields in a request are an error. Use `z.strictObject`.
9. `throw new Expected("code")` for what a caller did wrong. Everything else becomes 500 and stays in our log.
10. Files that touch the database or a secret end in `.server.ts`. Import `z` from `lib/zod.ts`.
11. Write the test first and see it fail. Unit tests run on `openPglite("memory")` and never call a real provider: `scripts/no-env.ts` hides your `.env` from them.
12. Migrations add first and remove a release later. Never edit one that was released. `db:migrate` never lets the site wait behind it for a busy table: it tries for a minute and a half, then stops with nothing changed.
13. **What a visitor sends is an id and a text.** The agent, the money and the person come from `front()`, never from the browser. An agent that visitors reach, and everybody it can ask, has only tools with `risk: "read"` that show what everybody may see. The server doesn't start with another one. A flow is your own code, so look at its steps yourself.
14. **A voice gives work and never permission.** What was said becomes a task, a yes stays a button. No test opens a microphone or plays a sound.
15. A new address needs a reason that two clients have. All of them have to be readable in one minute.
