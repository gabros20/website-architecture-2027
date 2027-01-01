# Agent service

Stone 8 of the [template collection](../../README.md). Agents without a website: a server that takes tasks, works on them and says how it goes. A website, a terminal, a desktop app or another agent can be the client. [The plan behind it](../../docs/agent-architecture.md) says why it is built this way and what is not proven yet. [See it lose a server](https://website-architecture-2027.vercel.app/agent-service) in the middle of twelve tasks.

```bash
bun install
bun run dev                                  # http://localhost:4409, with its own database. No Docker, no key
bun run agent ask researcher "Say hello"     # in a second terminal
```

On Linux, `bun run check` needs a Chrome or Chromium for the tests of the two pages (`BUN_CHROME_PATH` says where). macOS brings its own.

`bun run watch` opens a page with every task on http://localhost:4419: what each agent does and spends, and the questions that wait for your yes. Point `AGENT_URL` and `AGENT_KEY` to another service to watch that one.

Without a key the answers come from a script, and everything around them is real. In production it only starts like that with `SCRIPT=on`. Put `ANTHROPIC_KEY`, `OPENAI_KEY` or `OPENROUTER_KEY` into `.env` for a real model, or `MODEL_URL` and `MODEL_NAME` for one on your own machine.

**Good for** work that runs without anybody looking, for several clients, or for many agents at once.
**Not for** an assistant that people open in a browser and sign in to. `7-ai-agents` has the accounts and the pages.

## What it is made of

There is no agent framework in here. The part that decides, remembers and pays is our own, about 13,000 lines of TypeScript that you can read, and everything it knows is in Postgres.

| Part | With what |
| --- | --- |
| The loop: ask the model, run tools, go on | Our own. One step is one call of a model or a tool, and each is a row before the next one begins |
| Surviving a crash, sharing the work | Postgres. A server takes a task for 30 seconds at a time, and another one takes over. No queue, no Redis, no workflow engine |
| Talking to a model | [AI SDK 7](https://ai-sdk.dev), one `streamText` for each call. It translates to Anthropic, OpenAI, OpenRouter or your own server. It never runs a tool and never decides whether to go on |
| Budgets, approvals, keys | Our own. Code around the model decides, the model only proposes |
| Code that agents write | Runs in Docker with gVisor on your server, in Vercel Sandbox or in E2B |
| The server | `Bun.serve` and Drizzle. No web framework, no React |

[Why not eve, Mastra, LangGraph or the Workflow SDK](../../docs/ai-architecture.md#3-the-engine) has the reasons, each looked up in its code.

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

Use that when the agent should decide what to split. When you know the steps, let code decide, in a flow or in a program. Agents never talk to each other behind its back, so none of them can step on another.

## A flow: code decides what comes next

A folder with a `flow.ts` in place of the `agent.md`. The steps are the same each time, and agents do what needs thinking:

```ts
import { flow, z } from "#flow";

export default flow({
  about: "Answers a letter, after a person has read the answer",
  team: ["researcher", "editor"],
  dollars: 2,
  async run({ input, ask, approve, once, sleep }) {
    // A letter is not the word of whoever sends it here: start this with `by: "stranger"`.
    const kind = await ask("kind", "editor", `What is this letter?\n\n${input}`, { as: z.object({ isOrder: z.boolean() }) });
    if (!kind.isOrder) return "Nothing to do";
    const [stock, price] = await Promise.all([
      ask("stock", "researcher", `Is it there? ${input}`),
      ask("price", "researcher", `What does it cost? ${input}`),
    ]);
    const reply = await ask("reply", "editor", `Write an answer.\n\n${input}\n\n${stock}\n\n${price}`);
    if (!(await approve("send", { reply }))) return "Not sent";
    await once("mail", ({ key }) => sendMail(reply, { idempotencyKey: key }));
    await sleep("a week", 7 * 86_400);
    return ask("later", "editor", `Write a friendly question whether everything arrived.\n\n${reply}`);
  },
});
```

**From outside it is an agent.** The same client, the same page to watch, the same chat in Telegram, the same budget. Another agent can ask it. So you can begin with an agent, and when you know the steps, a flow takes its place under the same name.

| Step | What it does |
| --- | --- |
| `ask` | Gives an agent a task. With `as` the answer has to fit a schema, with `read` your code checks it. What isn't good enough goes back with the reason, twice at most |
| `approve` | A person sees exactly these fields and says yes or no |
| `once` | Code that changes something. When the server dies in the middle, or the code throws, nobody knows whether it happened: a person decides, or it runs again when you say `repeatable: true`. `gives` says whether it brings words of strangers or private things |
| `sleep` | A minute or a month |

- **Every step is written down under its name.** After a crash the code runs again from the top, and each finished step gives at once what it gave before. So everything outside of a step only calculates: no clock, no chance, no address.
- **Waiting costs nothing.** While its agents work or a person sleeps on it, a flow is a row in Postgres and no program.
- **A mistake in the code is no loss.** Mend it, start the service and send the same words once more: it goes on where it broke off. To do a step again, give it another name.

`agents/briefing` is a complete one. It runs without a key:

```bash
bun run agent ask briefing '{"subject":"paper","questions":["Who made it first?","How did it come to Europe?"]}'
```

## An alarm that an agent looks into first

`agents/incident` is a flow for your other apps. When one of them raises an alarm, it looks at what the app says about itself, asks the agent `detective` for the cause, does a repair if the app has one on its list, waits a minute, and looks whether it helped. Code does all of that except the thinking.

- **The app decides what may be done,** as a list of names. An agent can't add to it or send anything along.
- **The app also sees to it that a person hears of it.** When this service is down or slow, the alarm goes to a person as it did before.
- What the errors of an app say may come from a stranger. The worst they can reach is a repair that wasn't needed.
- **How good is it?** `bun run faults` asks your model about eleven made-up faults and compares the answers. Once through costs about 6 cents.
- When the mistake is in the code, the report has a description for a developer. `bun run factory` makes a branch of it, and you merge.

The full-stack templates bring the other half with `bun run add ops`. Here you need the app's address with its key, and a key for the app:

```bash
OPS_KEYS=https://shop.example=<OPS_KEY of the shop>     # .env, with commas between several apps
bun run key add shop --may read,work --dollars 1 --agents incident --apps shop.example   # OPS_AGENT_KEY for the shop, shown once
```

A key reaches only the apps in `--apps`, also by way of other agents, so one shop can't start a repair in another. `bun run key change shop --apps shop.example` gives an older key its app, and the key stays.

Any other program can do the same with two answers at `/api/ops`: `src/features/apps/app.server.ts` says which.

## A program that uses many agents

When the work begins and ends on your own machine, such as with a folder of code, a program in `teams/` does it from outside. Four come along, to copy and change. The first two:

```bash
bun run research "How did paper come to Europe?"            # one reads, code checks every quote, one writes
bun run swarm researcher --dollars 5 < questions.txt        # one task for each line, ten at a time
```

`research` begins with one agent. Others join only for parts of the question that nobody has looked for yet. A quote that isn't on its page never reaches the answer, and what nobody found is in it as not found, with where they looked.

Both go on where they were after a crash. Nobody starts them again but you, with the same words. `research --alone` gives the same question and the same money to a single agent. Compare before you keep the team: on six questions with Claude Sonnet 5.6 one agent cost 5 cents each and got five of them right. For the sixth it asked back instead of answering. The team got all six, for 12 cents each.

Agents find pages with a key from Brave in `SEARCH_KEY`, or with your own SearXNG in `SEARCH_URL`. Without one they only open addresses that you give them.

## Agents that write code

An agent with `run_command` works on a small Linux of its own, one for each task, with Bun, Node, Python and git in it. It holds no secret of yours and reaches nothing but the package registries. [deploy/SANDBOX.md](deploy/SANDBOX.md) says how to get one: from Vercel, or on your own server with gVisor.

```bash
bun run factory ~/work/shop "Show prices with two decimals" --setup "bun install" --check "bun run check"
```

One agent builds. Your command checks the result in a fresh sandbox, and a second agent reads the change with your whole project beside it. When either says no, the first one hears why and goes on, twice at most. After that your command still has the last word, and a remark that the reader keeps stands on top of the report for you to decide. Then there is a branch in your project, and with `--pr` a draft pull request. Your open files stay as they are, and you decide what is merged.

| Option | What for |
| --- | --- |
| `--issue 12` | The task is an issue on GitHub |
| `--again <branch>` | You have read the branch and something is wrong with it: say what, and the work goes on there |
| `--accept <folder>` | Tests of yours that the builder never sees. Its own tests can be wrong in the same way as its code. When one of yours fails, it only hears that something is missing, and you see what |
| `--red` | The check may fail before any change, because the task is to mend it. Without it a project that fails its check stops the factory before a model costs anything |

**Pages get looked at.** With `SANDBOX_KIND=web` there is a browser in the sandbox. The builder opens the page it has changed, uses it and looks at it, and so does the one who reads the change. Browser tests of your project run in the check as well: the 70 of our template `1-vite-vanilla` pass in there. [deploy/SANDBOX.md](deploy/SANDBOX.md) says how.

New tests are tried on the old code too. When they pass there, they show nothing, and the builder hears that.

**Many changes at once,** one task on each line. All are built side by side, each without knowing of the others. Then they come together one by one, and your check runs again after each: two changes can each be right and break each other. One that doesn't fit is built again on top of the rest.

```bash
bun run together ~/work/shop tasks.txt --setup "bun install" --check "bun run check" --dollars 10
```

It names the branch at the end, and every task that didn't make it with the reason. What such a task had done so far lies on a branch of its own. The same command goes on where it ended, but not while the first one still runs.

With ten small tasks and Claude Sonnet 5.6 one builder alone was right every time, for 7 cents each. The check and the reviewer add about 3.5 cents and 10 seconds, and had nothing to say about those ten. Of ten mistakes that we planted, the reviewer found all, also a broken rule that stands only in `AGENTS.md`. So write down there what matters to you.

On four hard tasks in a real project, one builder alone passed every hidden test. In two of them the reviewer still found a real fault that no test had noticed, and the whole factory cost 1.2 to 3.5 times as much. Use it where a mistake is expensive.

## An agent with a computer

`operator` gets a whole computer: a Linux with a screen, a browser, a terminal, files and an editor. It is for work that has no other way in, such as a program or a website without an interface for machines.

```bash
bun run agent ask operator "Open the calendar on intranet.example and tell me what is on for Friday"
```

It needs the sandbox on your own server with `SANDBOX_KIND=desk`, see [deploy/SANDBOX.md](deploy/SANDBOX.md). `COMPUTER_HOSTS=intranet.example,*.wikipedia.org` says which websites it may open. Without that it has none.

- **It reads the screen as words.** Programs already tell screen readers which buttons and fields they have. The agent gets that list, with a number for each, and clicks by number. So it works with models that can't see, and the conversation stays small. For what words don't say, it asks a model that sees about the picture.
- **Several steps go in one call,** and the answer has only what changed. Filling in a form and sending it took 0.6 seconds here, and opening a page 0.9. The model takes much longer than that, so it should be asked as seldom as possible.
- **You see its screen** in `bun run watch`, can take the mouse from it, sign in somewhere yourself and give it back. It never learns a password you typed.
- **It asks before it buys, sends or deletes.** A button with such a word can only be pressed after your yes. That goes by the words on the button, in English and Hungarian, so it is a help and no wall. The wall is `COMPUTER_HOSTS`, and which accounts it is signed in to.

It is not your own computer, and nothing in here reaches for that one.

## A chat in Telegram

1. Write to [@BotFather](https://t.me/BotFather), send `/newbot`, and put the token into `TELEGRAM_BOT_TOKEN`.
2. Start the service and write `/start` to your bot. It answers with your number.
3. Put that number into `TELEGRAM_ALLOW` and start the service again.

This also works on a laptop, because without `PUBLIC_URL` the service asks Telegram for news itself. With it, Telegram calls the service, and any number of copies can answer. `deploy/compose.yml` sets it for you.

Everything you write belongs to one conversation until you send `/new`. More words while the agent works join before its next step. `/stop` ends it. When a tool needs a yes, you get the whole question with two buttons, and only you can press them. One that is too long to show in full can't be agreed to there.

- **Only people in `TELEGRAM_ALLOW` get an answer,** and only in a chat of their own, never in a group. They may say yes, so choose them like people who get a key.
- **No message is lost.** Each one is in the database before Telegram hears that it arrived, and each answer before it is sent. When Telegram is away, answers wait for up to a day. A test kills the server three times while six people wait. An answer that was being sent in the moment of a death can arrive twice, because Telegram has no way to say “this one again”.
- **Nothing opens by itself.** No link shows a preview, and pictures in an answer are links. Otherwise a stranger's page could have your words sent away in the address of a picture.
- `TELEGRAM_DOLLARS` is for all of them together, for a day. It reads no pictures.
- **You can speak instead of writing.** With `ELEVENLABS_KEY`, `OPENAI_KEY` or a server of your own in `VOICE_URL`, a voice message is written down and becomes a task like any other. The bot shows you what it heard, because you are the only one who can tell whether that is right. With a voice in `ELEVENLABS_KEY` or `SPEECH_URL` a short answer also comes back as sound. A yes is always a button.

## A chat in Slack

1. Create an app at [api.slack.com/apps](https://api.slack.com/apps) from this manifest, with the address of your service in the two places:

   ```yaml
   display_information:
     name: Agents
   features:
     bot_user:
       display_name: Agents
     app_home:
       messages_tab_enabled: true
       messages_tab_read_only_enabled: false
   oauth_config:
     scopes:
       bot: [chat:write, files:write, im:history, im:write]
   settings:
     event_subscriptions:
       request_url: https://agents.example/channels/slack
       bot_events: [message.im]
     interactivity:
       is_enabled: true
       request_url: https://agents.example/channels/slack
   ```

2. Install it into your workspace. Put its bot token into `SLACK_BOT_TOKEN` and its signing secret into `SLACK_SIGNING_SECRET`, start the service, and have Slack verify the address under “App Manifest”.
3. Write something to the app. It answers with your id, which goes into `SLACK_ALLOW`.

It works like the one in Telegram, with the same promises, and with three differences. Slack keeps the slash for itself, so the commands are `!new` and `!stop`. It needs an address that it can reach, so a laptop needs a tunnel. And it brings a message only three times more, the last time after five minutes: when your service or its database is away for longer than that, the message is lost. Answers still wait for a day.

The parts that know Slack come from Vercel's [Chat SDK](https://github.com/vercel/chat): they check the signature, read what comes in and send what goes out. Remembering is ours. Used alone, the SDK remembers a message before it is handled, so in our test one that came while the database was away was lost.

## Comments on GitHub

Somebody writes `@agents what is missing here?` in an issue or a pull request, and the answer comes back as a comment.

1. Create an app under Settings → Developer settings → GitHub Apps → New GitHub App. Turn off “Webhook”, and give it two rights for repositories: Issues and Pull requests, both “Read and write”. Its name is what people write after the @.
2. Put its “App ID” into `GITHUB_APP_ID`. Generate a private key there and put that file into `GITHUB_APP_KEY`, in one line: `base64 < agents.private-key.pem | tr -d '\n'`.
3. Install the app in your repositories and name them in `GITHUB_REPOS`, such as `acme/shop`.
4. Start the service and write `@agents hello` in an issue. The log says your number, which goes into `GITHUB_ALLOW`.

The bot is meant when a line begins with its name, in a comment or in a new issue. It gets the issue and what was said there before. Each issue has a conversation of its own with each person. `@agents /new` begins again, and `@agents /stop` ends what it does. When a tool needs a yes, the comment shows what it would do, and you write `@agents yes 128`.

- **It works without an address,** on a laptop too, because the service asks GitHub for news every ten seconds. As long as nothing is new, that costs nothing of what GitHub allows. What was written while the service was away gets its answer for up to a day.
- **Only private repositories.** In a public one everybody would read the answers. When a repository becomes public, the bot stops there within an hour.
- **Only people in `GITHUB_ALLOW`,** by their number. When somebody else has changed a comment, it no longer counts as the words of its author.
- **Its key opens little:** one repository at a time, only issues and pull requests, for an hour, even when the app may do more.
- **An answer never stands there twice,** also when the server dies while it writes. No answer calls anybody with an @ or leaves a trace in another issue.

It answers questions about an issue. It doesn't see your code by itself and opens no pull request. The factory does that, from your terminal.

## Call an agent

Put `CALL_MODEL=gpt-realtime-2.1-mini` next to your `OPENAI_KEY`, and `bun run watch` gets a button "Call". You talk, the agent works, and when it has something you hear it.

```
you ──── sound ────► voice model          a voice, that knows nothing and may do nothing
                        │ "Find the price of ink"
                        ▼
                     this service ──► a task like any other ──► the agent, its tools, its budget
```

- **The voice is only a front.** It has three tools: give the agent something to do, stop it, hang up. Everything it hands over is a task in Postgres, which you can read afterwards, with the words that you said.
- **Hanging up stops no work.** Call the same task again and it goes on from there, by voice or in writing.
- **A yes is given on the screen, never in the call.** A voice can be misheard, played from a speaker or made by a machine.
- **The sound doesn't come through your server.** Browser and provider have a line of their own, so it is as fast as they are. Your server listens on a second line. It has the key, the tools and the bill, and it can hang up.
- **A server may die during a call.** Another one picks up the second line, tells the voice that it was away for a moment, and the caller stays on the line. A test does that with `kill -9`.
- **It costs money as long as somebody talks.** Money for one answer is always put aside before it begins, against the day of the caller. Without any left the call ends. It also ends after 2 quiet minutes, or after 30 in any case.

For your own app, `client.call()` and [watch/talk.ts](watch/talk.ts), 50 lines without a dependency, are all you need. `CALL_URL` leads to a server of your own if it speaks the Realtime protocol of OpenAI over WebRTC and with a second connection. We found none that says it has both, and tried none. Without a provider, voice messages are the way.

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

**In an app with its own login,** copy `src/front.ts` into a route and say who is signed in. The full-stack templates have a block for it, `agents`:

```ts
export const POST = front({ service: AGENT_URL, key: AGENT_KEY, agent: "guide", who: async () => (await getUser())?.id });
```

## A client in four lines

```ts
import { connect } from "./client.ts";

const agents = connect("https://agents.example", process.env.AGENT_KEY!);
console.log(await agents.run("researcher", "Which of these pages mention a refund?"));
```

`src/client.ts` has no dependencies. Copy it into your project together with the types it imports, or speak HTTP yourself: `src/app.ts` lists all addresses, and `curl` is enough.

## What it did, and what it cost

```bash
bun run costs --days 7 --by agent,model      # or day, caller, group, for
```

The books have a row for each call of a model and each paid search: tokens read, from the cache, written and spent on thinking, dollars, agent, caller and group. They stay when a task is deleted. `KEEP_DAYS=30` deletes tasks in which nothing happened for a month. A call that broke off is in there with an estimate, and `guessed` says how much of a cost that is. A task says the same: `dollars: { spent, guessed, held, most }`, with its helpers.

With `OTEL_EXPORTER_OTLP_ENDPOINT` every answer goes to Langfuse, Grafana or your own collector as a trace, with the steps of its helpers below whoever asked for them. Only numbers, names of tools and ids leave, never what anybody said. A task that ended early says why in `why`, such as `provider 429` or the budget that is empty.

## What is inside

- **Work that survives.** A test kills the server twice in the middle of an answer. The client notices a pause and gets the whole answer, once.
- **Sending twice does it once.** The caller makes the id of a task. After a lost connection it sends the same thing again and finds the same task.
- **It asks first.** A tool that changes something outside waits for a yes to this exact call. The key of an agent can't give one.
- **Long tasks stay sharp.** When two thirds of the window are full, the agent writes notes and goes on. The task itself, exact numbers and the last results stay word for word, and it can look up everything else.
- **Limits that hold.** Dollars per task with its helpers, per group of tasks, per caller and per day, put aside before each call. Six tasks that start together can't get past the budget of their group: they wait for each other instead.
- **A key for each caller,** with its own rights, its own agents (`--agents`) and its own apps (`--apps`). One caller never sees the tasks of another, and an app can ask for each of its people separately.
- **Small.** Ready after 60 ms, 51 MB at rest, 161 MB while it works on a hundred tasks at once (M3 Pro, a script as the model, its own Postgres).
- **Any number of servers.** They share the work through Postgres. Nothing else is needed, no queue and no Redis.

## Where it stops

- It has no accounts and no pages for customers. It knows who calls, and the app in front says for whom.
- It remembers tasks and nothing about people.
- It doesn't start tasks by the clock. One line in cron does, as a client like any other.
- Not proven yet: more than a hundred tasks in one process, the real Telegram, Slack and GitHub, gVisor under the runner, the service on Vercel, and a person in a call. [The list](../../docs/agent-architecture.md#11-not-proven-yet).
- **Take another one when** people should sign in and see their own work. Put `5-tanstack-start-fullstack` with `bun run add agents` in front of it, or take `7-ai-agents` when the assistant is the whole product.

## Build on it

- **Another agent** is a folder with an `agent.md`. Begin with one agent and a small budget, and let others in when its results show what is missing.
- **Steps that you know already** are a flow: code decides what comes next, and a model only answers.
- **A tool, a channel, a team:** `AGENTS.md` has a section "Add …" for each.
- **An app of yours** talks to it through `src/front.ts` or `src/client.ts`. A new address is the last thing to add.
- **Keep:** every address filters by the owner, an id from the caller makes twice into once, and code that a model wrote runs in a sandbox and nowhere else.

## Put it online

**Know who hears what.** [PROVIDERS.md](PROVIDERS.md) says for each provider how long it keeps what your callers write and whether it trains on it. Two of them do until you opt out.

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
