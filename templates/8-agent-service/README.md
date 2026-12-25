# Agent service

Stone 8 of the [template collection](../../README.md). Agents without a website: a server that takes tasks, works on them and says how it goes. A website, a terminal, a desktop app or another agent can be the client. [The plan behind it](../../docs/agent-architecture.md) says why it is built this way and what is not proven yet. [See it lose a server](https://website-architecture-2027.vercel.app/agent-service) in the middle of twelve tasks.

```bash
bun install
bun run dev                                  # http://localhost:4409, with its own database. No Docker, no key
bun run agent ask researcher "Say hello"     # in a second terminal
```

`bun run watch` opens a page with every task on http://localhost:4419: what each agent does and spends, and the questions that wait for your yes. Point `AGENT_URL` and `AGENT_KEY` to another service to watch that one.

Without a key the answers come from a script, and everything around them is real. In production it only starts like that with `SCRIPT=on`. Put `ANTHROPIC_KEY`, `OPENAI_KEY` or `OPENROUTER_KEY` into `.env` for a real model, or `MODEL_URL` and `MODEL_NAME` for one on your own machine.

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

## Agents that write code

An agent with `run_command` works on a small Linux of its own, one for each task, with Bun, Node, Python and git in it. It holds no secret of yours and reaches nothing but the package registries. [deploy/SANDBOX.md](deploy/SANDBOX.md) says how to get one: from Vercel, or on your own server with gVisor.

```bash
bun run factory ~/work/shop "Show prices with two decimals" --setup "bun install" --check "bun run check"
```

One agent builds. Your command checks the result in a fresh sandbox, and a second agent reads the change with your whole project beside it. When either says no, the first one hears why and goes on, twice at most. Then there is a branch in your project, and with `--pr` a draft pull request. Your open files stay as they are, and you decide what is merged.

Fifty of them are a loop around `factory()` in `teams/factory.ts`. Give them one budget, and ten work at a time. With ten small tasks and Claude Sonnet 5.6 one builder alone was right every time, for 7 cents each. The check and the reviewer add about 3.5 cents and 10 seconds, and had nothing to say about those ten. Of ten mistakes that we planted, the reviewer found all, also a broken rule that stands only in `AGENTS.md`. So write down there what matters to you.

## Skills and schedules

A folder `agents/<name>/skills/weekly-report/` with a `SKILL.md` is a skill in the [open format](https://agentskills.io). The agent always sees its name and description, and reads the steps when it needs them. So many skills cost little.

For something every morning, a line in cron is enough. The date is part of the task, so two clocks still start one task:

```bash
0 7 * * *  cd /srv/agents && date +"Look for news about paper. Today is \%F" | bun run swarm researcher
```

## A chat on your website

Set `SITE_URL=https://your-site.example`, let your site forward `/api/*` to this service (`config.hosting.api` in the static templates), and add a button:

```html
<button type="button" data-chat data-away="Nobody answers right now">Ask us</button>
<script>
  document.querySelector("[data-chat]").onclick = ({ currentTarget: button }) =>
    import("/api/ai/chat.js").then((chat) => chat.open(), () => (button.textContent = button.dataset.away));
</script>
```

Visitors ask the agent `guide`, which reads your pages when it is asked, so there is nothing to teach or to keep up to date. Its words are in `agents/guide/agent.md`. The window weighs 5 KB, loads with the first click and takes the colours of your site. All visitors together may spend `SITE_DOLLARS` a day, two unless you say otherwise.

**In an app with its own login,** copy `src/front.ts` into a route and say who is signed in. The full-stack templates have a recipe for it, `agents`:

```ts
export const POST = front({ service: AGENT_URL, key: AGENT_KEY, agent: "guide", who: async () => (await getUser())?.id });
```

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
- **Limits that hold.** Dollars per task with its helpers, per group of tasks, per caller and per day, put aside before each call. Six tasks that start together can't get past the budget of their group: they wait for each other instead.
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

**On Vercel** the same image runs twice. A function answers requests, and a daemon without an address does the work. Both are in beta there.

1. In the project settings: `DATABASE_URL`, `API_KEY`, the key of a model, `PORT=4409` and `AT_ONCE=0`. The zero keeps work out of the function, which stops when nobody asks it anything. `vercel.json` gives the daemon its own number.
2. Before each deployment that brings a migration: `bun run db:migrate` with the `DATABASE_URL` of production.
3. Put the region of your database into `vercel.json` in place of `iad1`.

The daemon runs only for production, never for a preview, and not when the project sits in a subfolder of its repository. It costs memory around the clock: the free plan has 420 GB hours a month, which one daemon of 1 GB uses up in 17 days, and then no task moves until the next month.

**Anywhere else** it needs a Postgres, `DATABASE_URL`, `API_KEY`, the key of a model and `bun run db:migrate` before it starts.

`AGENTS.md` has the folder map, the rules and the commands.
