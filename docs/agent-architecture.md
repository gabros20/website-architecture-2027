# The agent as a service

An agent that runs alone, without a web app, and that any client can talk to. Research teams, swarms and software factories are made from many of them. Written 24 December 2026. `measured` means we ran it here, `read` means source code or official docs, `opinion` is a judgement. The reports behind it are in [research/ai](research/ai/README.md), numbers 9 to 17.

**Status:** being built. Section 9 has the order of work and says what stands.

## 1. The answer

A chat is an app: people sign in, read and write. It belongs on the full-stack template, and `6-ai-chat` stays there. **An agent is a worker.** It gets a task, does it, asks when it has to, and gives a result. Who gives the task can be a web page, a terminal, a desktop app, a clock or another agent, so none of them may be built into it.

| | |
| --- | --- |
| Template | `8-agent-service`: one small server, no pages, no React, no web framework |
| An agent | A folder with one text file. Tools and skills are optional files beside it |
| Runs on | Bun and Postgres: Docker, a plain server, or Vercel |
| Clients | Everybody uses the same nine addresses. A client without dependencies and a command line come along |
| Engine | The one of `7-ai-agents`: every step is a row, leases, approvals, money put aside before each call |
| Many agents | More tasks, not more containers. More containers only add capacity |
| Teams, factories | Ordinary programs that start tasks with that client. No second engine |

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
- **`tools` is the whole list.** What isn't named doesn't exist for it.
- **`team` names the agents it may ask,** with the tool `ask_agent`. A helper is a task like any other: it can crash, ask a person, be read and be stopped, and it spends the money of the task above it. What it has read marks both. A team that leads back to itself stops the start.
- **A mistake stops the start,** with the file and the reason. An agent with a misspelled tool never runs with fewer.
- **A task keeps the agent it began with.** Instructions and tools come from the task's own rows, so a new version of the folder changes new tasks only.
- **A tool file is code with the rights of the server.** Whoever may write the folder may do everything the server can. In production it is part of the image.

## 3. The nine addresses

| | | |
| --- | --- | --- |
| `GET /health` | public | It is alive, and the database answers |
| `GET /v1/agents` | read | The agents here: what each is for, its tools and what they may do, its version |
| `POST /v1/tasks` | work | `{ id, agent, text, dollars?, group? }`. The caller makes the `id`. The same one again is the same task. A `group` is `{ name, dollars }`: the first task of a group sets the budget, and all share it |
| `GET /v1/tasks` | read | The newest first. `?state=waiting` is everything that needs somebody, `?group=` is one team, `?parent=` the helpers of one task |
| `GET /v1/tasks/:id` | read | State, result, what it cost with its helpers, and open questions, also those of its helpers. Each says which task to answer |
| `GET /v1/tasks/:id/events` | read | Everything that happened, then what happens. `?after=` goes on behind the last one seen |
| `POST /v1/tasks/:id/messages` | work | More words. While it works they join before the next step, afterwards they are a new turn |
| `POST /v1/tasks/:id/answers` | answer | The yes or no to one exact call |
| `POST /v1/tasks/:id/stop` | work | Ends it, with its helpers. `DELETE /v1/tasks/:id` removes it |

**States:** `working`, `waiting` for a yes, `away` until helpers or a command are done, `done`, and the ways to end early: `stopped`, `limit`, `modelDown`, `interrupted`.

**Rules a client can rely on:**

1. **Sending twice does it once.** Every request that starts something carries an id from the caller. After a lost connection a client just sends again.
2. **An event has a number and is a row.** A client keeps the last number and nothing else. Leaving stops nothing.
3. **Unknown fields in a request are an error, unknown events in a stream are skipped.** So a new server works with an old client.
4. **A question that nobody can see is never a yes.** After seven days it is a no.

A phone or a shell script needs no stream: the state of a task has everything.

## 4. Who is calling

A **key** for each caller, stored as a hash, with a name, what it may do and what it may spend a day.

| May | For |
| --- | --- |
| `read` | A screen that only shows |
| `work` | Scripts, other agents |
| `answer` | A person's client. **A key of an agent never gets this** |

- **A caller sees its own tasks.** Those of others don't exist for it: 404.
- **An app in front of the agent** signs its people in as always, and says for whom it asks with the header `For: <id>`. Its key has to allow that. Each person is then an owner of their own, with their own tasks, memory and limits. The agent never sees a password and a browser never sees the key.
- **No key, no answer.** Without any key in the settings the server doesn't start in production.

## 5. Many of them

**One kind of agent, many at once:** many tasks. One process works on several at a time, because it mostly waits for models. The database hands them out, so a second container with the same settings shares the work, and a dead one loses nothing.

**Several kinds that trust each other:** several folders in one service, one database.

**Agents that must not trust each other,** or that belong to different teams: a service each, with its own database and its own key. They talk over the same nine addresses. A small Postgres holds many such databases.

**Shared goals and knowledge:** through things with one writer. A task gets its goal as text, and references to files, pages or a repository. What it found comes back as its result. There is no board that everybody edits: Cursor's agents did that with locks, and 20 of them worked at the speed of 1 to 3 (reported).

## 6. Put together

A team is a program. It starts tasks, waits, checks with ordinary code and decides what is next.

```ts
const { ask } = team(connect(url, key), { name: "paper", dollars: 3 });

const parts = await ask("editor", split(question), json(asListOfQuestions));
const found = await Promise.all(parts.map((part) => ask("researcher", part, json(asFindings))));
const checked = await proven(found.flat(), openPage); // code, not a model
return ask("editor", write(question, checked));
```

- **The program survives a crash without an engine of its own.** The id of a step is made of the name of the run, the agent and the words. Start the program again, and it gets the finished results at once and goes on where it was. After a change in the program only the steps with other words are new.
- **Code decides what is good enough.** An answer that can't be read, or a quote that is not on its page, goes back with the reason, twice at most. An invented quote never reaches the one who writes.
- **One budget for the group.** The first task of a group sets it, and every model call in the group is put aside against it before it happens.
- **Three come along,** each a file to copy and change: `research` (many readers, one writer), `swarm` (workers on a list of tasks) and `factory` (task, build, check, review, pull request).

**Never a model:** who takes which task, budgets, rights, running a check and reading its result, counting attempts, merging, stopping.

**When not to:** many agents beat one where the work splits by itself, such as reading widely (+90 percent in Anthropic's own test, for 15 times the tokens of a chat, reported). On work where each step needs the one before, every team was 39 to 70 percent worse than one agent (Google, reported). So each of the three programs can run with one agent, and you compare before you keep the team.

## 7. Clients

| Client | How |
| --- | --- |
| Terminal | `bun agent ask researcher "…"`. The question from the arguments or stdin, the result on stdout, the rest on stderr. Exit code 0 done, 1 failed, 3 waits for a person. `watch` shows all tasks |
| Web app | Its server holds the key and passes requests on. `6-ai-chat`, `5-*` and `7-ai-agents` can all do it |
| Static site | The site forwards to a server that holds the key. See [AI in a project that already exists](ai-in-existing-projects.md) |
| Desktop, phone | The same client file, 0 dependencies. A key for each person |
| Another agent | The tool `ask_agent` with the address and key of the other service |
| Claude, ChatGPT, agents of others | MCP and A2A as translations of the same nine addresses. Built in `7-ai-agents`, they move over when somebody needs them |

## 8. How light

Our own engine behind a bare Bun server, on a laptop with an M chip, before it has opened the database (measured):

| | Start | Memory |
| --- | --- | --- |
| An empty Bun server | 13 ms | 22 MB |
| **The engine, readers and model services loaded on first use** | **66 ms** | **51 MB** |
| The same, everything loaded at start | 125 ms | 81 MB |
| The same from source, without a build | 90 ms | 81 MB |
| `7-ai-agents`, the whole app | 149 ms | 105 MB |

React was not the weight. The reader for web pages and four packages for model services were. A check in the template keeps start, memory and size below a limit.

For comparison: eve needs Node 24, a compiler and a workflow engine, 118 packages with 73 MB (read). Hermes asks for 1 GB for a container (read). fx is lighter than ours, a single program of about 9 MB, but it is a coding agent for one person's terminal (read).

## 9. Order of work

1. **Done. The service:** folders, keys, nine addresses, the client, on the engine's files as they are. Proof: kill it in the middle of a task, and the next one finishes.
2. **Done except Vercel. The command line,** the Dockerfile, the compose file with two copies. One of them killed in the middle of forty tasks: all finished after 39 seconds, none twice. One stopped politely: the longest silence was 0.7 seconds (measured 24 Dec 2026).
3. **Done. Groups and budgets,** `ask_agent`, `search_web`, `research` and `swarm`. A test kills the program and the server in the middle of twelve tasks and starts both again: all twelve are done, and there are twelve tasks, not thirteen.
4. **Sandbox, skills, memory, schedules** as parts you switch on, with their files from `7-ai-agents`.
5. **`factory`,** from a sentence to a pull request.
6. **A page to watch them,** the index, the guides, the release.

## 10. The design under attack

| Attack | What came out |
| --- | --- |
| **Use eve, it is exactly this** | The nearest, and we take its folder and its session. It refuses Bun, needs a workflow engine whose storage on Vercel isn't your Postgres, counts money after it is spent, and puts no limit on a person (read) |
| **HarnessAgent of the AI SDK runs on Postgres now** | It is marked experimental, wants a sandbox for every tool, and its Postgres part doesn't run on Vercel (read). Look again when it is stable |
| **Two templates with the same engine drift apart** | They would. The engine's files live once in `shared/`, and the gate fails when a copy differs |
| **One image for all agents, the folder mounted** | Works, and is good for trying things out. In production the folder belongs into the image: who can write a mounted folder with tools can run code |
| **One database for all services** | Rejected. A leaked key or a bad tool would reach the tasks of every other team |
| **Real messages between agents, a shared board** | Rejected. Both failed in public. Results go to whoever asked, and one program decides |
| **Let the caller be called back when a task is done** | Not now. It makes our server open addresses that somebody names. Asking again does the same, and a stream does it faster |
| **An agent's own limits don't bind a stranger's agent** | True. Our budget covers our own calls. A service of somebody else can only be waited for less long |
| **A caller with `For:` can pretend to be anybody** | Yes, inside its own people. That is what the right means, so only an app that signs people in gets it. Its people can never be those of another key |
| **Whoever watches many agents holds many keys that can say yes** | The best target there is. A watching key has `read`. Saying yes takes a key of its own |
| **A model reads a poisoned page and starts helpers** | What it has read marks it, the mark goes along with each task and comes back with each result. After strangers and private data, everything that sends asks first |
| **Vercel has no clock** | The free plan runs a cron once a day. A task goes on by starting the next function, but one that died waits for the cron. Say so, and recommend a server for agents |
| **Nine addresses today, thirty in a year** | The test compares them with this page. A new one needs a line here first |

## 11. Not proven yet

- More than a hundred tasks in one process. A hundred at once took it from 51 to 161 MB, about 1 MB each, with a script as the model (measured 24 Dec 2026, M3 Pro, Postgres 17 beside it). It was ready 60 ms after the start.
- Two hundred tasks at once against one Postgres.
- Any of the three programs with real models, and against a single agent with the same money.
- gVisor under the sandbox, and the service on Vercel.
