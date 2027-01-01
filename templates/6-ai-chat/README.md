# AI chat

Stone 6 of the [template collection](../../README.md). A chat with a language model, on your own accounts, your own database and your own limits.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
bun run dev                        # http://localhost:4407, with its own database. No Docker, no key
bun run add                        # features to put in: a contact form, jobs, teams, a staff area …
```

Without a key the answers come from a script, and everything around them is real. In production the app only starts like that with `SCRIPT=on`. Put `ANTHROPIC_KEY`, `OPENAI_KEY` or `OPENROUTER_KEY` into `.env` for a real model, or `MODEL_URL` and `MODEL_NAME` for one on your own machine (Ollama, vLLM, LM Studio).

**Good for** an assistant for your customers or your team, a tutor, a help desk.
**Not for** one question with one answer inside another product: the `blocks` skill of `5-tanstack-start-fullstack` has that, it is called `ai`.

## What it is made of

| Part | With what |
| --- | --- |
| The app | TanStack Start, React and Bun, accounts from better-auth, Drizzle on Postgres: `5-tanstack-start-fullstack` |
| Talking to a model | [AI SDK 7](https://ai-sdk.dev), one call at a time. It translates to Anthropic, OpenAI, OpenRouter or your own server |
| Answers that survive, limits, search in your files | Our own code in Postgres, with pgvector for the search |

## What is inside

- **Answers that survive.** They are saved while they are made. Reload the page, lose the connection or open another device, and the same answer goes on.
- **Conversations that stay cheap.** Providers charge about a twentieth for a beginning they have already read. Every request here begins with exactly the bytes of the one before, and a test holds that.
- **Limits that hold.** Money is put aside before each call and settled after it, for five hours, for a week, and for the whole site in a day. Fifty questions at once can't get past, and none is refused because of money that another one only holds for a moment.
- **Your files, with sources.** Add PDF, Word, Excel, Markdown or text, or a page by its address. The model searches them, and every number in its answer leads to the passage. An invented number stays plain text. The browser reads the files, so no document is ever opened on your server.
- **Scans and pictures too.** A small model writes down what stands on a scanned page, and says what a picture shows. Nobody keeps the picture.
- **Dictate instead of typing.** The words land in the question box, where you can correct them. ElevenLabs, OpenAI or a Whisper server of your own writes them down, and the button only shows up when one is connected.
- **Listen to an answer.** The voices of the device read it for free. With ElevenLabs or a speech server of your own it sounds better.
- **It gets better from real mistakes.** People say what was wrong and what would have been right. `bun run cases --try` asks those questions again after you changed the instructions, and tells you whether the answers improved.
- **You see what happens.** Send the steps, times, tokens and costs of every answer to Langfuse or any other service that speaks OpenTelemetry. What people say stays with you.
- **Any provider.** Anthropic, OpenAI, everything on OpenRouter, or your own server. One file has the list and the prices.
- **Safe to show.** What a model writes becomes elements, never HTML. A picture becomes a link, because its address could carry your words to a stranger.
- Accounts, mails, English and Hungarian, light and dark, and the checks of `5-tanstack-start-fullstack`.

## Where it stops

- It answers and searches in files. It changes nothing for anybody. For that take `7-ai-agents`.
- Conversations and files belong to one person. Nobody can share them or work on them together.
- Everybody has the same limits, until you add `access` and give somebody a plan.
- Prices of models stand in a file, and you keep them up to date.
- A file is read and not kept. When people need the original back, add `uploads`.
- Not proven yet: how good the search is in Hungarian, and how well a real model reads scans.
- Anybody can open an account, and with it spend what its limits allow, until `SIGN_UP` says who may.
- **Take another one when** it should do something, such as write into a calendar or look something up every morning: `7-ai-agents`. When the chat is only a help beside a shop, take `5-tanstack-start-fullstack` with `bun run add agents`.

## Build on it

- **What it knows and how it talks** are its instructions. Collect mistakes with "Feedback", and `bun run cases --try` says whether a change made it better. Before there are any, `bun run questions` asks twenty of ours.
- **Another thing to look up** is a tool, see "More" in `AGENTS.md`. Test it with a model that says what the test tells it.
- **What isn't about the chat,** such as selling or a contact form, is a block: `bun run add`.
- **Keep:** a conversation only grows and is never rewritten, and every call to a model goes through `holdFor` and `bill`.

## Put it online

Copy `.env.example` and fill it in. The database needs pgvector, which Neon, Supabase and RDS have. Then Vercel, or your own server with Postgres, HTTPS and daily backups from one file ([deploy/VPS.md](deploy/VPS.md)).

`AGENTS.md` has the folder map, the rules and the commands.
