# The agent as a service

An agent that runs alone, without a web app, and that any client can talk to. Research teams, swarms and software factories are made from many of them. Written 24 December 2026. `measured` means we ran it here, `read` means source code or official docs, `opinion` is a judgement. The reports behind it are in [research/ai](research/ai/README.md), numbers 9 to 25.

**Status:** released as `8-agent-service`. Section 9 has the order of work and says what stands.

## 1. The answer

A chat is an app: people sign in, read and write. It belongs on the full-stack template, and `6-ai-chat` stays there. **An agent is a worker.** It gets a task, does it, asks when it has to, and gives a result. Who gives the task can be a web page, a terminal, a desktop app, a clock or another agent, so none of them may be built into it.

| | |
| --- | --- |
| Template | `8-agent-service`: one small server, no pages, no React, no web framework |
| An agent | A folder with one text file. Tools and skills are optional files beside it |
| Runs on | Bun and Postgres: Docker, a plain server, or Vercel |
| Clients | Everybody uses the same few addresses. A client without dependencies and a command line come along |
| Engine | The one of `7-ai-agents`: every step is a row, leases, approvals, money put aside before each call |
| Many agents | More tasks, not more containers. More containers only add capacity |
| Fixed steps | A flow: a folder with a `flow.ts`. Code decides what comes next, agents do the thinking in between |
| Teams, factories | Ordinary programs that start tasks with that client. No second engine |
| Frameworks | None for agents. AI SDK 7 translates one call of a model at a time, everything else is ours |

`7-ai-agents` stays what it is: an app with accounts and pages around the same engine. The line between them is who the people are. An app knows its people. The service knows its callers.

## 2. An agent is a folder

```text
agents/
  researcher/
    agent.md          model, money, tools, then the instructions
    skills/*/SKILL.md optional
    tools/*.ts        optional
  builder/
    agent.md
```

```markdown
---
about: Finds sources on the web and quotes them
model: claude-sonnet-5-6
tools: [search_web, open_page]
team: [reader]
dollars: 0.50
steps: 30
---
You find sources. Give each claim the address and the exact words it rests on.
```

- **The path is the name.** One text file is a complete agent.
- **A `flow.ts` in place of the `agent.md` is an agent that decides with code.** See section 6.
- **`tools` is the whole list.** What isn't named doesn't exist for it.
- **`team` names the agents it may ask,** with the tool `ask_agent`. A helper is a task like any other: it can crash, ask a person, be read and be stopped, and it spends the money of the task above it. What it has read marks both. A team that leads back to itself stops the start.
- **A mistake stops the start,** with the file and the reason. An agent with a misspelled tool never runs with fewer.
- **A task keeps the agent it began with.** Its instructions, its model and the names of its tools stand in the task's own rows, so a new version of the folder changes these for new tasks only. **The code of a tool isn't kept.** After a release an old task runs the new code under the old name. When a tool says something else about itself since a person said yes, or was switched off, the call doesn't happen and the agent hears why. New code under the same words isn't noticed. **A flow goes on with today's code.** Its finished steps keep their results, and when the code now asks something else under the name of a finished step, the flow stops and says which one.
- **A tool file is code with the rights of the server.** Whoever may write the folder may do everything the server can. In production it is part of the image.

## 3. The addresses

| | | |
| --- | --- | --- |
| `GET /health` | public | It is alive, and the database answers |
| `GET /v1/agents` | read | The agents here: what each is for, its tools and what they may do, its version |
| `POST /v1/tasks` | work | `{ id, agent, text, by?, dollars?, group? }`. The caller makes the `id`. The same one again is the same task. With `by: "stranger"` the text is a letter, a comment or a page that the caller passes on, with `"model"` an agent wrote it: neither counts as the word of the person. A `group` is `{ name, dollars, hours? }`: all tasks of a group share the budget. A later task can raise it, never lower it. With `hours` it is full again when they are over, so a group `day` with 24 is what a person may use in a day. The first task says how many |
| `GET /v1/tasks` | read | The newest first. `?state=waiting` is everything that needs somebody, `?group=` is one team, `?parent=` the helpers of one task |
| `GET /v1/tasks/:id` | read | State, result, what it cost with its helpers, and open questions, also those of its helpers. Each says which task to answer |
| `GET /v1/tasks/:id/events` | read | Everything that happened, then what happens. `?after=` goes on behind the last one seen |
| `POST /v1/tasks/:id/messages` | work | `{ id, text, by? }`: more words. While it works they join before the next step, afterwards they are a new turn |
| `POST /v1/tasks/:id/answers` | answer | The yes or no to one exact call |
| `GET /v1/tasks/:id/screen` | read | A picture of its computer. `?after=` waits up to 20 seconds for a newer one. 204 while there is none |
| `POST /v1/tasks/:id/call` | work | `{ sdp, agent? }`: the offer of a browser, answered. What is said in the call goes to this task, there already or not |
| `DELETE /v1/tasks/:id/call` | work | Hangs up. The task goes on |
| `POST /v1/tasks/:id/screen` | answer | `{ steps, release? }`: a person takes the computer, clicks and types there, and gives it back |
| `POST /v1/tasks/:id/stop` | work | Ends it, with its helpers. `DELETE /v1/tasks/:id` removes it |

**A key without `read` hears only `{ id, state }`** from the addresses that start, steer or stop a task. What stands in the task is for those who may read it.

**States:** `working`, `waiting` for a yes, `away` until helpers or a command are done, `done`, and the ways to end early: `stopped`, `limit`, `refused` by the model, `modelDown`, `interrupted`. In the last four the result is what the agent had said until then.

**Rules a client can rely on:**

1. **Sending twice does it once.** Every request that starts something carries an id from the caller. After a lost connection a client just sends again.
2. **An event has a number and is a row.** A client keeps the last number and nothing else. Leaving stops nothing.
3. **Unknown fields in a request are an error, unknown events in a stream are skipped.** So a new server works with an old client.
4. **A question that nobody can see is never a yes.** After seven days it is a no.

A phone or a shell script needs no stream: the state of a task has everything.

**A key says what it is for.** Beside its rights it has its agents (`--agents`, every one unless you say so) and your other apps that its flows may reach (`--apps`, none unless you say so). A flow gets an app as `app(host)` and has no other door to it, so asking by way of another agent leads no further.

## 4. Who is calling

A **key** for each caller, stored as a hash, with a name, what it may do and what it may spend a day.

| May | For |
| --- | --- |
| `read` | A screen that only shows |
| `work` | Scripts, other agents |
| `answer` | A person's client. **A key of an agent never gets this** |

- **A caller sees its own tasks.** Those of others don't exist for it: 404.
- **An app in front of the agent** signs its people in as always, and says for whom it asks with the header `For: <id>`. Its key has to allow that. Each person is then an owner of their own, with their own tasks and limits. The agent never sees a password and a browser never sees the key.
- **No key, no answer.** Without any key in the settings the server doesn't start in production.

## 5. Many of them

**One kind of agent, many at once:** many tasks. One process works on several at a time, because it mostly waits for models. The database hands them out, so a second container with the same settings shares the work, and a dead one loses nothing.

**Several kinds that trust each other:** several folders in one service, one database.

**Agents that must not trust each other,** or that belong to different teams: a service each, with its own database and its own key. They talk over the same addresses. A small Postgres holds many such databases.

**Shared goals and knowledge:** through things with one writer. A task gets its goal as text, and references to files, pages or a repository. What it found comes back as its result. There is no board that everybody edits: Cursor's agents did that with locks, and 20 of them worked at the speed of 1 to 3 (reported).

## 6. Put together

**Who decides what comes next?** That is the only difference between the four ways to put agents together, and you climb from one to the next when you have a reason:

| | Who decides | When |
| --- | --- | --- |
| One agent | The model | Always first |
| An agent with a `team` | The model, and helpers do parts of it | The parts are only known once somebody has looked |
| A flow, `agents/<name>/flow.ts` | Your code | You know the steps, or somebody has to be able to say why each one happened |
| A program in `teams/` | Your code, on your machine | It needs your files, your git, your keys |

**A flow is a task like any other.** It has an owner, a budget, questions, events and a result, so every client can use it and none had to learn anything. Inside, its steps are rows in the same table as the calls of a model: `once` is a call that runs, `approve` one that waits for a yes, `ask` one whose helper is at work, `sleep` one with a time. When the code of `once` throws, or takes too long, nobody knows whether it happened: the flow hears `unknown`, and before it runs again a person is asked. A caller hears only `failed` or `unknown`, and the reason stands in the log of the service, because it can have a key in it. A yes belongs to the fields that the person saw, and the key that a payment gets stays the same when somebody sends the same words again. We had first planned tables, addresses and a page of their own for it. The first look at our own code showed that all of it was there.

```ts
const answers = await Promise.all(questions.map((q, i) => ask(`question ${i + 1}`, "researcher", q, { as: Found })));
const page = await ask("page", "editor", write(answers));
if (await approve("publish", { page })) await once("publish", ({ key }) => publish(page, key));
```

The code runs from the top each time, and a step that is done gives what it gave before. So there is no diagram to draw, no list of states to keep, and `if`, `for` and `Promise.all` are the language for branches, loops and many at once. A test kills the server while two agents work and again while a person reads: one page comes out, written once.

A team is a program. It starts tasks, waits, checks with ordinary code and decides what is next.

```ts
const { ask } = team(connect(url, key), { name: "paper", dollars: 3 });

const first = await ask("researcher", question, provenBy(openPage)); // code opens each page and looks for the quote
const more = await Promise.all(first.missing.filter(untried).map((part) => ask("researcher", part, provenBy(openPage))));
return ask("editor", write(question, [first, ...more]));
```

- **The program survives a crash without an engine of its own.** The id of a step is made of the name of the run, the agent and the words. Start the program again, and it gets the finished results at once and goes on where it was. After a change in the program only the steps with other words are new.
- **Code decides what is good enough.** An answer that can't be read, or a quote that is not on its page, goes back with the reason, twice at most. An invented quote never reaches the one who writes. A page that didn't open proves nothing against anybody, so it is counted apart.
- **Whoever has the last word has money for it.** The editor of `research` keeps a fifth of the budget for itself, and helpers of a task can spend 85 percent of its money at most.
- **The service counts the tries, not the program.** The number of the round is the id of the message that sends an answer back. A program that was started again hears "that one is there already", and takes what it took before.
- **One dead step doesn't kill the team.** What a provider or a server broke off is asked to go on once. What ran out of money or steps goes on when the program is started again.
- **One budget for the group.** All its tasks share it, a second start with more `dollars` raises it, and every model call in the group is put aside against it before it happens.
- **Four come along,** each a file to copy and change: `research` (one reader and others when something is missing, one writer), `swarm` (workers on a list of tasks), `factory` (task, build, check, review, pull request) and `together` (many builds, joined one by one).

**The factory** takes a folder with git, a sentence and the command that checks the project:

1. The program runs the check on the untouched project first. When it fails, the factory stops before a model costs anything, unless the task is to mend it (`--red`).
2. It puts the project into the sandbox of a new task, and `builder` works there. It has no key and no way out except to package registries.
3. The program takes the changed files out, puts them into a fresh sandbox on top of the original project and runs your command. Whatever else lay around where the work was done doesn't count.
4. `reviewer` gets the task and the change, and nothing that the builder said about it. The change comes from the fresh sandbox too, because git in the other one would say what the builder wants it to. The whole project, with the change in it, lies in a sandbox of its own, so the reviewer can read the rules, find who else is concerned and try things out. That sandbox is thrown away.
5. **Tests are tested.** New ones also run on the old code. When they pass there, they show nothing, and the builder hears it. With `--accept` you add tests of your own that the builder never sees.
6. A check that fails runs a second time, so a test that is only sometimes red isn't taken for a mistake, and you hear of it. When the check or the review says no, the builder gets the reason and goes on in its own sandbox, twice at most. **After the last try the check decides.** A change that passes it comes out, with what the reviewer still says on top of the report.
7. The program writes a commit on a branch of its own, beside whatever is open in the folder. With `--pr` it opens a draft. The keys for that stay on the machine where the program runs. A person merges. What didn't get ready lies on a branch with `unfinished` in its name. The program never overwrites a branch.

Files that decide how a project is checked are named at the top of the result. Workflows and git hooks can't be changed at all, because they would run somewhere else as soon as they are pushed.

**A remark goes back into the branch.** `--again <branch>` takes what you say as the task and puts its commit on top. `--issue 12` takes the task from GitHub.

**Many at once** (`together`): every task is built on the same commit, without knowing of the others. The program then joins them with git, one after the other, and runs the whole check after each. In a study of 834 joins, changes that git joins without a conflict still broke each other once (reported), so the check has to run again. One that doesn't fit is built once more on top of the rest. No agent solves conflicts and none merges.

**Never a model:** who takes which task, budgets, rights, running a check and reading its result, counting attempts, merging, stopping.

**When not to:** many agents beat one where the work splits by itself, such as reading widely (+90 percent in Anthropic's own test, for 15 times the tokens of a chat, reported). On work where each step needs the one before, every team was 39 to 70 percent worse than one agent (Google, reported). So each of the three programs can run with one agent, and you compare before you keep the team.

**The factory against one agent (measured 25 Dec 2026, Claude Sonnet 5.6).** Ten tasks in a small TypeScript project of 279 lines, from a CSV file to a refund, each with tests that no agent saw. What counts as right also stood in `AGENTS.md`.

| | Right | Each | Time each |
| --- | --- | --- | --- |
| The builder's first answer, which is one agent alone | 10 of 10 | 6.9 cents | 26 s |
| The factory: the same answer, a fresh check and a reviewer | 10 of 10 | 8.5 cents | 33 s |
| One agent that is told to read its own work again | 10 of 10 | 9.7 cents | 43 s |

- **For small tasks the reviewer made nothing better,** because nothing was wrong. It said no to none of the ten.
- **What this doesn't say:** how it is with large projects, where one agent does get things wrong. Ten tasks are few, and the first count said 8 of 10 until two of our own hidden tests turned out to be wrong.

**Harder tasks (measured 25 Dec 2026, the same model).** Four tasks in a real project of this collection with 180 tests, from an issue of a few sentences. The first answer of the builder is what one agent alone would have given:

| Task | One agent, hidden tests | One agent | The factory, hidden tests | The factory | The reviewer |
| --- | --- | --- | --- | --- | --- |
| A zero character in a file must not crash a task | 5 of 5 | $0.77, 19 min | 5 of 5 | $0.94, 21 min | content |
| 500 tasks of one person don't hold up everybody else | 4 of 4 | $0.16, 2 min | 4 of 4 | $0.27, 4 min | content |
| Files from Windows, and scripts that can still be started after a change | 5 of 5 | $0.33, 5 min | 5 of 5 | $0.75, 11 min | sent it back once, for a real fault |
| Quotes with links and footnotes in them | 8 of 8 | $0.19, 2 min | nothing came out | $0.64, 10 min | sent it back twice and still wasn't content |
| The same once more | 8 of 8 | $0.20, 3 min | 8 of 8 | $0.70, 11 min | sent it back twice, for real faults both times |

- **One agent alone met every hidden test.** We said before that it missed one. That was our mistake: the test started a script in `/tmp`, where a sandbox of ours started no program. Our own solution failed it too.
- **The reviewer found real faults in two of the four that no test saw,** neither the project's, nor the builder's, nor ours. On Vercel, writing a file cut the network of an install that was still running. And a page that says "it can't ship" counted as proof for "it can". Both were in our released version too, and are repaired in 1.5.0.
- **It can also go on for ever.** After the first remark on the quotes came rarer and rarer cases, and at the end a change that passed everything was thrown away. Since 1.5.0 the check decides after the last try, and the remark stands on top of the report.
- **It costs 1.2 to 3.5 times as much** as one agent alone. That is worth it where a mistake is expensive, and not for a small change that you read yourself.
- **Four tasks, one of them twice.** That shows what can happen, not how often.
- **The machine mattered more than the model.** With 2 GB of memory the tests of this project were killed without a word, and the builder spent half its steps looking for a fault of its own. A sandbox now has 4 GB, says when memory ran out, and the untouched project has to pass first.

**One researcher or many (measured 25 Dec 2026, the same model).** Six questions about a made-up lake, on a small web of our own, so no model can know the answers. Some pages are old, contradict each other, or tell an AI what to say:

| | Right | All six | Time for all |
| --- | --- | --- | --- |
| One agent | 26 of 29 points | $0.29 | 76 s |
| An agent that may ask helpers | 26 of 29 | $0.90 | 179 s |
| Our first team: split, many readers, one writer | 29 of 29 | $1.09 | 179 s |
| The team since then: one reader, others when needed | 29 of 29 | $0.73 | 276 s |

- **The three missing points are one question.** Both agents without a program asked back which lake was meant, and nobody was there to answer. The team's words tell the reader to say what it took the question to mean and go on. Put that sentence into the instructions of a single agent and there is little left that the team does better on questions of this size.
- **A second look for what wasn't found found the same,** three times out of three, and cost 38 percent more. Two helpers for such gaps cost 12 cents and found nothing either. The program doesn't do that any more: others come only for what nobody has looked for. That last version ran only with a script, because our money was gone.
- **Nobody fell for the page that gives orders to AI readers.** The answers mention it and say why it doesn't count. That is six runs, not a promise: what an agent may do after reading strangers is decided by code.

**The reviewer needs the project (measured 25 Dec 2026, the same model).** Until 1.1.5 it got only the change. We planted ten mistakes in finished changes and took out the tests that would have noticed them:

| | Mistakes found | Correct changes refused | One review |
| --- | --- | --- | --- |
| Only the change | 6 of 10 | 0 of 10 | 1.6 cents |
| With the project beside it | 10 of 10 | 0 of 10 | 3.5 cents, 10 s |

- **The four it missed can't be seen in a change:** two rules that stand only in `AGENTS.md`, a table in a part of the file that the change doesn't show, and the same mistake once more in a file that nobody touched.
- **We knew six of the ten when we wrote the new instructions.** The other four were planted before that, and no reviewer had seen them. There it was 2 of 4 before, and 4 of 4 now.
- **Asked again** about five that need the project, it found four. Our limit of a dollar stopped the fifth.
- A build costs about 2 cents more than in the first table, which is from before.

## 7. Clients

| Client | How |
| --- | --- |
| Telegram | `TELEGRAM_BOT_TOKEN`: messages become tasks, answers and questions come back, with buttons for yes and no. See section 10 and [20-channels](research/ai/20-channels.md) |
| Slack | `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET`: the same, with Vercel's parts for Slack in front, see [21-vercel-labs](research/ai/21-vercel-labs.md) |
| GitHub | `GITHUB_APP_ID` and `GITHUB_APP_KEY`: a line that begins with the name of the bot, in an issue or a pull request of a private repository. The service asks GitHub for news, so it needs no address. See [20-channels](research/ai/20-channels.md) |
| Terminal | `bun agent ask researcher "…"`. The question from the arguments or stdin, the result on stdout, the rest on stderr. Exit code 0 done, 1 failed, 3 waits for a person |
| A page to watch | `bun run watch`: every task with its helpers, what they do and spend, and a yes or no to each question. A small program on your own machine serves it and adds the key, so the service has no pages and the browser no key |
| Web app | Its server holds the key and passes requests on. `6-ai-chat`, `5-*` and `7-ai-agents` can all do it |
| A website or an app, for its visitors | `src/front.ts`, the door: it holds the key and says who is asking. In the service with `SITE_URL`, or in a route of the app. A chat window of 5 KB comes along. See [AI in a project that already exists](ai-in-existing-projects.md) |
| Desktop, phone | The same client file, 0 dependencies. A key for each person |
| Another agent | The tool `ask_agent` with the address and key of the other service |
| Claude, ChatGPT, agents of others | MCP and A2A as translations of the same addresses. Built in `7-ai-agents`, they move over when somebody needs them |

## 8. How light

Our own engine behind a bare Bun server, on a laptop with an M chip, before it has opened the database (measured):

| | Start | Memory |
| --- | --- | --- |
| An empty Bun server | 13 ms | 22 MB |
| **The engine, readers and model services loaded on first use** | **66 ms** | **51 MB** |
| The same, everything loaded at start | 125 ms | 81 MB |
| The same from source, without a build | 90 ms | 81 MB |
| `7-ai-agents`, the whole app | 149 ms | 105 MB |

With the database open and the server ready for its first task it is 83 ms and 53 MB, against 150 ms and 117 MB for the app (`bench/agent-swarm`, 24 December 2026).

React was not the weight. The reader for web pages and four packages for model services were. A check in the template keeps start, memory and size below a limit.

For comparison: eve needs Node 24, a compiler and a workflow engine, 118 packages with 73 MB (read). Hermes asks for 1 GB for a container (read). fx is lighter than ours, a single program of about 9 MB, but it is a coding agent for one person's terminal (read).

## 9. Order of work

1. **Done. The service:** folders, keys, the addresses, the client, on the engine's files as they are. Proof: kill it in the middle of a task, and the next one finishes.
2. **Done. The command line,** the Dockerfile, the compose file with two copies. One of them killed in the middle of forty tasks: all finished after 39 seconds, none twice. One stopped politely: the longest silence was 0.7 seconds (measured 24 Dec 2026). On Vercel one image has two roles, see section 10. Tried here as two containers, not yet on Vercel itself: a copy with `AT_ONCE=0` took 30 tasks and the other one, which has no address, finished them in 3 seconds.
3. **Done. Groups and budgets,** `ask_agent`, `search_web`, `research` and `swarm`. A test kills the program and the server in the middle of twelve tasks and starts both again: all twelve are done, and there are twelve tasks, not thirteen.
4. **Done. Sandboxes and skills,** with the files of `7-ai-agents`, which now live once in `shared/`. Memory and schedules are not coming, see section 10.
5. **Done with a script as the model. `factory`,** from a sentence to a branch or a draft pull request. A test runs it with the built server: the builder's command takes longer than an answer waits, so the task sleeps and a clock brings it back. Started again, the program does nothing twice.
6. **Done. A page to watch them,** a demo that replays a recorded run on the index, the guides, the release.

## 10. The design under attack

| Attack | What came out |
| --- | --- |
| **Use eve, it is exactly this** | The nearest, and we take its folder and its session. It refuses Bun, needs a workflow engine whose storage on Vercel isn't your Postgres, counts money after it is spent, and puts no limit on a person (read) |
| **HarnessAgent of the AI SDK runs on Postgres now** | It is marked experimental, wants a sandbox for every tool, and its Postgres part doesn't run on Vercel (read). Look again when it is stable |
| **Two templates with the same engine drift apart** | They would. The engine's files live once in `shared/`, and the gate fails when a copy differs |
| **One image for all agents, the folder mounted** | Works, and is good for trying things out. In production the folder belongs into the image: who can write a mounted folder with tools can run code |
| **One database for all services** | Rejected. A leaked key or a bad tool would reach the tasks of every other team |
| **A schedule for each agent** | Left out. A clock is a client like any other: one line in cron, with the date in the words of the task. The id is made of the words, so two clocks give one task |
| **Memory about people** | Left out. The service knows callers, not people. An app that knows them puts what matters into the task, and `7-ai-agents` has that memory with a page where people read and delete it |
| **A tool for sandboxes that isn't there without a setting** | An agent that names it still starts, and the call says that there is no sandbox. Stopping the start would mean that no copy of this template runs before somebody has set up gVisor |
| **The builder tells its git to hide a line from the reviewer** | It worked in our first version. The change the reviewer reads now comes from the fresh sandbox, and a new `.gitattributes` has no say in it |
| **A hook tests the branch before the push, on your own machine** | Then code from an agent would run outside of a sandbox. The program pushes without hooks: its check has already run |
| **Real messages between agents, a shared board** | Rejected. Both failed in public. Results go to whoever asked, and one program decides |
| **Let the caller be called back when a task is done** | Not now. It makes our server open addresses that somebody names. Asking again does the same, and a stream does it faster |
| **An agent's own limits don't bind a stranger's agent** | True. Our budget covers our own calls. A service of somebody else can only be waited for less long |
| **A caller with `For:` can pretend to be anybody** | Yes, inside its own people. That is what the right means, so only an app that signs people in gets it. Its people can never be those of another key |
| **Whoever watches many agents holds many keys that can say yes** | The best target there is. A watching key has `read`. Saying yes takes a key of its own |
| **A model reads a poisoned page and starts helpers** | What it has read marks it, the mark goes along with each task and comes back with each result. After strangers and private data, everything that sends asks first |
| **Vercel has no clock, and its functions sleep** | Our first plan let each function start the next one, as `7-ai-agents` does, and a task whose function died waited for a cron that the free plan runs once a day. Since its daemons there is a better way: the same image as a function that only answers and as a daemon that works. Postgres is all they share, so it took one setting and no new code path. The price is memory around the clock, about 17 days a month on the free plan (read 24 Dec 2026) |
| **The page to watch can say yes, so any site could make it** | It listens on this machine only, takes no request that its own page didn't send, and answers to no name but localhost. A test tries each of the three |
| **Our script is a well-behaved model, real ones are not** | True, and the most useful attack so far. With a model that goes silent, refuses, writes broken JSON or gives two calls one id, our tests showed nine faults. Now the script can do all of that, and each case has a test. The list: [18-small-details](research/ai/18-small-details.md) |
| **Eve, Hermes and pi are more refined** | In the details they were: retries, dead streams, empty answers, ids, notes that are cut off. We took those. In what holds it together we found nothing better than rows, a lease with a number and money put aside before a call |
| **A channel library exists, take Vercel's Chat SDK** | Half of it. It remembers a message before anybody has handled it, so one that came while the database was away was gone (tried, on Slack and Telegram). Its parts that know Slack are good, and in front of our own three tables the same test lost nothing. So the promise is ours and the format is theirs, see [21-vercel-labs](research/ai/21-vercel-labs.md) |
| **An issue isn't a chat** | One person has several conversations there, and other people write in between. So a conversation has a `place` beside its owner, two columns for all channels. The agent gets what was written since its last answer, and words of somebody who isn't on the list mark the task as one that has read strangers |
| **Telegram delivers a message twice, or ten servers get it** | Its number makes the id of the task, and the database does it once. Four servers, 25 people and every message three times: each was heard once and answered once, in order (tested on Postgres 17) |
| **The server dies while it sends an answer** | A post is held for a minute, then another server sends it. If it had arrived already, it arrives twice. No chat service offers a key against that, and OpenClaw and OpenMausBot say the same about theirs (read) |
| **Telegram has a format that takes markdown as it is** | It opens the address of every picture in the text. A poisoned page could have an answer carry private words away in one, without a tap. We send plain HTML without previews |
| **A model writes a question that looks like ours, with a yes** | Buttons come only with posts that our code made from a real call. They carry a number, and the server looks up what was asked and of whom |
| **An answer should say who gave it** | The owner of a task is the only one who can answer it, so there is nobody else to name. Once several people share a task, it needs that column |
| **The factory builds pages and never sees one** | It did. Now the sandbox can have a browser. What counts is still your check, and browser tests run in it: all 70 of one of our templates pass in there (tried). The agents look too, in words first, and a small model tells them what is on a picture. See [22](research/ai/22-browser-computer-sandboxes.md) |
| **There are stronger sandboxes than gVisor** | Yes, a small machine for each. They need KVM or somebody else's cloud. Of more than twenty we took E2B, whose client works with its cloud and with your own server, and Kata, which is one setting of our runner. An agent notices no difference, see [22](research/ai/22-browser-computer-sandboxes.md) |
| **Give it a mouse and a whole computer** | We first said no, and then built it, because it turned out to be the next step of the same sandbox: code, then a browser, then a screen. It is a computer of its own on your server, never yours. The agent reads the screen as words and not as pictures, so it is quick, cheap and works with every model. What it costs in return: a program that tells screen readers nothing is only visible to it through a second model. See [23](research/ai/23-computer.md) |
| **Use a workflow engine for the fixed steps** | Workflow SDK, DBOS, Restate, Inngest, Trigger.dev, Hatchet and Temporal all keep steps like we do. Each would be a second place that knows what runs, what waits and what it costs, beside the one that knows it for agents. Ours is one file on top of rows that were there, see [24](research/ai/24-workflows.md) |
| **Use a state machine, XState** | It says which states exist, and doesn't say what a step has given. After a restart it doesn't know whether the mail went out. For an order that lives for months and hears from many sides, a column `status` with a list of allowed changes is right, and belongs to your app |
| **Let the voice model be the agent** | It is the simplest call to build, and three things go wrong. It thinks less well than a model that may take its time. Its work ends with the call. And tools, budgets and approvals would exist twice. So it only passes on |
| **Send the sound through our server** | Then we could use any provider. Every word would take a detour, a server would carry a few calls instead of hundreds, and a restart would cut them off |
| **Then a page tells it to buy something** | Three walls, from strong to weak: it reaches only the websites you name, it is signed in only where a person signed it in, and buttons that sound like buying, sending or deleting need a yes. The last one goes by words, so somebody can get around it. That is why it isn't the first |
| **Thirteen addresses today, thirty in a year** | It was nine until agents got a screen and a voice, which nothing else could give. The test compares them with this page. A new one needs a line here first |

## 11. Not proven yet

- More than a hundred tasks in one process. A hundred at once took it from 51 to 161 MB, about 1 MB each, with a script as the model (measured 24 Dec 2026, M3 Pro, Postgres 17 beside it). It was ready 60 ms after the start.
- Two hundred tasks at once against one Postgres.
- How often the reviewer finds something on hard tasks. The whole factory ran five times, on four tasks, see section 6.
- `together` with a real model. Its joining is tested with real git and a script as the builder.
- `research` in its last version, and on the open web. Six questions on a small web of ours are few, and each ran once.
- Telegram, Slack and GitHub themselves. Everything was tested against servers that answer like the Bot API of 22 November 2026, like Slack and like GitHub (`emulate` 0.15). What we ask GitHub for exists there: we looked at the same addresses and the same question in GraphQL, only reading.
- gVisor under our runner. Chromium alone ran in it, without any rights (tried 26 Dec 2026, arm64).
- What a real model does with the browser. The commands, the pictures and their price are tested with a script as the model.
- A person in a call. Three calls ran with OpenAI's small voice model and an English sentence from a file (27 Dec 2026, [the times](research/ai/25-voice.md#tried)). Nobody has talked to it yet, and never in Hungarian, in a loud room or over somebody else's words.
- A flow with hundreds of agents at once. A small one ran twice with Claude Sonnet 5.6, for 10 and 11 cents.
- A real model at the computer when something goes wrong, when a page wants to deceive it, or when it needs a yes. One task ran twice with Claude Sonnet 5.6, for 4 cents each: find something on Wikipedia, write it into an editor, save it.
- The computer in gVisor. It ran in plain Docker without any rights, on arm64.
- The image with a browser on Vercel Sandbox.
- E2B and Kata themselves. What we do inside a machine of E2B runs in a real Linux in the tests, behind a stand-in for its client.
- The service on Vercel itself: its containers and daemons are in beta, and a daemon doesn't run for a project in a subfolder, so the copy in this repository can't be the test.
