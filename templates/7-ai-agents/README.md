# AI agents

Stone 7 of the [template collection](../../README.md). An assistant that does things: it uses tools, asks before it changes anything outside, and goes on after a crash. [The plan behind it](../../docs/ai-architecture.md) says why it is built this way, and what nobody has tried yet.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
bun run dev                        # http://localhost:4408, with its own database. No Docker, no key
bun run add                        # features to put in: a contact form, jobs, teams, a staff area …
```

Without a key the answers come from a script, and everything around them is real. In production the app only starts like that with `SCRIPT=on`. Put `ANTHROPIC_KEY`, `OPENAI_KEY` or `OPENROUTER_KEY` into `.env` for a real model, or `MODEL_URL` and `MODEL_NAME` for one on your own machine (Ollama, vLLM, LM Studio).

**Good for** an assistant that works for a person: looks things up, writes, sends, and takes its time.
**Not for** a chat that only answers. `6-ai-chat` does that with half the parts.

## What it is made of

There is no agent framework in here. What decides, remembers and pays is our own code, and everything it knows is in Postgres.

| Part | With what |
| --- | --- |
| The app | TanStack Start, React and Bun, accounts from better-auth, Drizzle on Postgres: `5-tanstack-start-fullstack` |
| The loop: ask the model, run tools, go on | Our own. One step is one call of a model or a tool, and each is a row before the next one begins. No workflow engine and no queue |
| Talking to a model | [AI SDK 7](https://ai-sdk.dev), one call at a time. It never runs a tool and never decides whether to go on |
| Other programs | The official packages for MCP and A2A. AG-UI is spoken by our own code and checked with its client |
| Code that the assistant writes | Runs in Docker with gVisor on your server, or in Vercel Sandbox |

[The plan](../../docs/ai-architecture.md#3-the-engine) says why not eve, Mastra, LangGraph or the Workflow SDK.

## What is inside

- **Work that survives.** Every step is saved before the next one starts. We killed the server in the middle of an answer: the next one finished it by itself after 32 seconds, 30 of them to be sure that the first one is gone.
- **Nothing happens twice.** A tool that was running when the server died runs again only if that can do no harm. Otherwise the assistant says that it isn't certain.
- **It asks first.** Every tool that changes something outside waits for a yes to this exact call, for days if it has to. A yes works once.
- **It makes things, not only answers.** Texts, tables, charts and small web pages, each with all its versions, to look at in the conversation and to download.
- **It remembers you, and you can look.** What you said about yourself counts in every later conversation. What it only concluded waits until you agree. You can correct and delete everything on one page.
- **You teach it once.** Say “make this a skill”, read the draft, and it does the task the same way next time. `SKILL.md` files from elsewhere work too. A skill never gives it rights.
- **It comes back by itself.** A reminder tomorrow at eight, a summary every Friday. It proposes, you switch it on, and a mail tells you when the answer is there or needs your yes. After three failures it stops and says so.
- **Helpers share the work.** The assistant sends up to five at once and goes on when they are back. For bigger work it proposes a plan, and you start it. You can look into every helper, answer it or stop it. One that fails or takes too long never holds up the rest, and all of them together have a budget.
- **It can work things out with code.** In a sandbox that has no secret and no network, on Vercel or on your own server with gVisor. A calculation may take ten minutes, and the answer sleeps meanwhile. It can look at a chart it has drawn, and with a browser in the sandbox at a page it has built. Off until you set it up.
- **It builds software, and your check decides.** Say what should change in a project on GitHub. It works in a sandbox, your own command has to pass in a second, fresh one, another model reads the change, and you get a pull request. It can't merge, and no key of yours is ever in the sandbox. Off until you connect a GitHub App.
- **It gets better from real mistakes.** People say what was wrong and what would have been right. `bun run cases --try` asks those questions again after you changed the instructions, and tells you whether the answers improved.
- **It works with the services you already use.** People connect them over MCP and decide for each tool whether it's off, asks first or may simply read.
- **Your other programs can ask it.** Give Claude, ChatGPT or an editor its address, and they can search your files and ask your assistant. Agents of other companies reach it over A2A, and an app with its own chat window over AG-UI. You let each one in yourself, and take it back with one click. Off until you switch it on.
- **Instructions hidden in a page stay harmless.** An assistant that has read a stranger's text and your private data can't send anything without asking you.
- **You can cut in.** What you write while it works joins before its next step.
- **Conversations that stay cheap.** Providers charge about a twentieth for a beginning they have already read. Every request here begins with exactly the bytes of the one before, and a test holds that.
- **Limits that hold.** Money is put aside before each call and settled after it, for five hours, for a week, and for the whole site in a day. Fifty questions at once can't get past, and none is refused because of money that another one only holds for a moment.
- **Your files, with sources.** Add PDF, Word, Excel, Markdown or text, or a page by its address. The model searches them, and every number in its answer leads to the passage. An invented number stays plain text. The browser reads the files, so no document is ever opened on your server.
- **Scans and pictures too.** A small model writes down what stands on a scanned page, and says what a picture shows. Nobody keeps the picture.
- **Dictate instead of typing.** The words land in the question box, where you can correct them. ElevenLabs, OpenAI or a Whisper server of your own writes them down, and the button only shows up when one is connected.
- **Listen to an answer.** The voices of the device read it for free. With ElevenLabs or a speech server of your own it sounds better.
- **You see what it did.** Every answer has a page with its steps, how long each one took and what it cost, helpers included. Langfuse or any other service that speaks OpenTelemetry can get the numbers too. What people say stays with you.
- **Any provider.** Anthropic, OpenAI, everything on OpenRouter, or your own server. One file has the list and the prices.
- **Safe to show.** What a model writes becomes elements, never HTML. A picture becomes a link, because its address could carry your words to a stranger.
- Accounts, mails, English and Hungarian, light and dark, and the checks of `5-tanstack-start-fullstack`.

## Where it stops

- Every person works alone with the assistant. Conversations, files, memory and skills belong to one account.
- Code, a browser and changes in a project are off until you set up a sandbox and a GitHub App.
- It works for people who sign in. For programs, chats like Telegram, or many agents without pages take `8-agent-service`.
- Prices of models stand in a file, and you keep them up to date.
- Not proven yet: gVisor, Vercel Sandbox and a real GitHub App under it, and hundreds of answers at once. [The list](../../docs/ai-architecture.md#16-not-proven-yet).
- Anybody can open an account, and with it spend what its limits allow, until `SIGN_UP` says who may.
- **Take another one when** programs hand over the tasks: `8-agent-service`. When people only ask and read, `6-ai-chat` is the same with much less to look after.

## Build on it

- **Begin with less.** `src/features/parts.ts` has a switch for each part: artifacts, memory, skills, schedules, team, connections. What is off is gone from the tools, the instructions, the menu and the clock.
- **Something it should do** is a tool with a `risk`. Without the line it asks first. When the service speaks MCP, connecting it takes no code at all.
- **Something it should do the same way each time** is a skill, and no longer instructions.
- **Work with fixed steps** doesn't need the assistant to decide. Write a job with `bun run add jobs`, or a flow in `8-agent-service`.
- **Keep:** the person comes from `asker` and never from the model, and text from outside is never an instruction.

## Put it online

Copy `.env.example` and fill it in. The database needs pgvector, which Neon, Supabase and RDS have. Then Vercel, or your own server with Postgres, HTTPS and daily backups from one file ([deploy/VPS.md](deploy/VPS.md)).

`AGENTS.md` has the folder map, the rules and the commands.
