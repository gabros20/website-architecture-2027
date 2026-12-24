# Agent service

Stone 8 of the [template collection](../../README.md), still being built. Agents without a website: a server that takes tasks, works on them and says how it goes. A website, a terminal, a desktop app or another agent can be the client. [The plan behind it](../../docs/agent-architecture.md) says why it is built this way and what comes next.

```bash
bun install
bun run dev                                  # http://localhost:4409, with its own database. No Docker, no key
bun run agent ask researcher "Say hello"     # in a second terminal
```

Without a key the answers come from a script, and everything around them is real. Put `ANTHROPIC_KEY`, `OPENAI_KEY` or `OPENROUTER_KEY` into `.env` for a real model, or `MODEL_URL` and `MODEL_NAME` for one on your own machine.

**Good for** work that runs without anybody looking, for several clients, or for many agents at once.
**Not for** an assistant that people open in a browser and sign in to. `7-ai-agents` has the accounts and the pages.

## An agent is a folder

```
agents/clerk/
  agent.md               what it is for, what it may use and spend, and its instructions
  tools/write_note.ts    a tool only this agent has
```

```md
---
about: Writes notes down, and asks before each one
tools: [write_note]
dollars: 0.20
---
You keep a notebook for the people you work for. …
```

A new folder is a new agent. `bun run agents` checks them all and names the file when something is wrong.

## Agents that ask agents

```md
---
about: Takes a bigger question, gives its parts to others and writes one answer
team: [researcher, clerk]
dollars: 2
---
```

With a `team:` an agent has the tool `ask_agent`. Its helpers work at the same time, each as a task of its own, and all of them spend its two dollars. When a helper needs a yes, the question shows up at the task above.

Use that when the agent should decide what to split. When you know the steps, write a program. Two come along in `teams/`, to copy and change:

```bash
bun run research "How did paper come to Europe?"            # many read, code checks every quote, one writes
bun run swarm researcher --dollars 5 < questions.txt        # one task for each line, ten at a time
```

Both go on where they were after a crash: start them again with the same words. `research --alone` gives the same question and the same money to a single agent. Compare before you keep the team.

Agents find pages with a key from Brave in `SEARCH_KEY`, or with your own SearXNG in `SEARCH_URL`. Without one they only open addresses that you give them.

## A client in four lines

```ts
import { connect } from "./client.ts";

const agents = connect("https://agents.example", process.env.AGENT_KEY!);
console.log(await agents.run("researcher", "Which of these pages mention a refund?"));
```

`src/client.ts` has no dependencies. Copy it into your project together with the types it imports, or speak HTTP yourself: there are nine addresses, and `curl` is enough.

## What is inside

- **Work that survives.** A test kills the server twice in the middle of an answer. The client notices a pause and gets the whole answer, once.
- **Sending twice does it once.** The caller makes the id of a task. After a lost connection it sends the same thing again and finds the same task.
- **It asks first.** A tool that changes something outside waits for a yes to this exact call. The key of an agent can't give one.
- **Long tasks stay sharp.** When two thirds of the window are full, the agent writes notes and goes on. The task itself, exact numbers and the last results stay word for word, and it can look up everything else.
- **Limits that hold.** Dollars per task with its helpers, per group of tasks, per caller and per day, put aside before each call. Six tasks that start together can't get past the budget of their group.
- **A key for each caller,** with its own rights. One caller never sees the tasks of another, and an app can ask for each of its people separately.
- **Small.** Ready after 60 ms, 51 MB at rest, 161 MB while it works on a hundred tasks at once (M3 Pro, a script as the model, its own Postgres).
- **Any number of servers.** They share the work through Postgres. Nothing else is needed, no queue and no Redis.

## Put it online

On your own server, one file brings everything: two copies of the service, HTTPS, Postgres and a backup every day. [deploy/VPS.md](deploy/VPS.md) prepares the server.

```bash
export DOCKER_HOST=ssh://deploy@SERVER
docker compose -f deploy/compose.yml up -d --build     # secrets in deploy/.env, SERVERS=4 for more copies
```

We killed one of two copies in the middle of forty tasks: the other one finished them all after half a minute, and nothing happened twice. A copy that is asked to stop hands its tasks over in under a second, so nobody notices a new version.

Anywhere else it needs a Postgres, `DATABASE_URL`, `API_KEY` and `bun run db:migrate` before it starts. Vercel comes later in [the plan](../../docs/agent-architecture.md).

`AGENTS.md` has the folder map, the rules and the commands.
