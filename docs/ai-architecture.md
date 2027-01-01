# The AI templates: architecture

Two new steps on the ladder, one engine underneath. Everything runs on one server with Docker and Postgres, or on Vercel. Written 24 December 2026 from eight research reports and the owner's notes. `measured` means we ran it here, `read` means we read it in the source or the official docs, `opinion` is a judgement.

**Status:** built, in both templates. Section 13 says what building it changed, section 16 what nobody has proven yet. Paragraphs that begin with “as built” say where the code went another way.

## 1. The short version

| | |
| --- | --- |
| Templates | `6-ai-chat` (a chat that knows your documents) and `7-ai-agents` (agents that act, remember, run for days and work together) |
| Base | `5-tanstack-start-fullstack`: accounts, Postgres, mail, tests, hosting |
| Model access | AI SDK 7 for one model call at a time. Any provider, OpenRouter, a gateway, or a model on your own machine |
| The loop | Ours, small, in Postgres. No agent framework and no workflow engine |
| Search | pgvector and Postgres full text, in the same database |
| Long runs | Rows in Postgres. A server can stop in the middle and another one goes on |
| Money | Our own ledger and limits, checked before every model call |
| Safety | Code around the model decides. The model only proposes |
| Extra services | None required. Sandbox, speech, reading scans, web search and trace viewers are off until their setting is there |

## 2. Why two templates, and not five or one

The request names five levels: a chat, an agent with tools, a personal assistant, a team of agents, a software factory.

- **Not one per level.** CopilotKit published OpenMuse, OpenDots and OpenDuet as separate apps, and retired all three into one server with different looks within months (read). Levels 2 to 5 share their run log, approvals, limits and memory. Five copies would drift apart.
- **Not one for everything.** Most products that want AI want a chat over their own content. That needs no worker, no approvals and no sandbox, and rule 3 of this repository says to start on the lowest step that does the job.
- **So the line is drawn where the machinery changes:** a chat finishes inside one request. An agent outlives it.

| Level | Where | What it adds |
| --- | --- | --- |
| 1 Chat | `6-ai-chat` | Any model, files, answers with sources, limits, usage page, voice input |
| 2 Agent | `7-ai-agents` | Tools, approvals, runs that survive a restart, MCP, artifacts |
| 3 Assistant | `7-ai-agents` | Memory, skills, schedules, suggestions to improve itself |
| 4 Team | `7-ai-agents` | Subagents, a task board agents claim work from, a budget for the whole tree |
| 5 Factory | `7-ai-agents`, off until configured | Sandbox, GitHub, checks that decide, pull requests |

In `7-ai-agents` each level is a feature folder. Deleting `features/factory` leaves a working team, deleting `features/teams` leaves a working assistant. The gate proves that by building the template without them.

The engine lives in `shared/ai` and is copied into both templates, like `shared/fullstack`. It takes a `Request` and returns a `Response`, so it also works in Next.js. That gets a tested block, not a third template.

## 3. The engine

```
browser ──▶ route ──▶ thread log ──▶ run ──▶ one step at a time ──▶ thread log ──▶ browser
                          ▲                   │  model call
                          │                   │  or one tool call ──▶ policy ──▶ approval?
                          └───────────────────┘                          │
                                                  limits and ledger ◀────┘
```

**One step is one model call or one tool call.** After each step the result is a row. The loop is a function that reads the log, does the next step and writes it down. It holds nothing in memory that matters.

### Why no framework

| Option | Why not as the base (24 Dec 2026) |
| --- | --- |
| Vercel Workflow SDK | On Vercel its storage isn't your Postgres. On your own server most killed steps go on after a restart. One that had a job of its own, such as the fourth of several at once or a second try, stays locked for four hours, unless `WORKFLOW_POSTGRES_JOB_LOCK_STALE_SECONDS` is set, for which its docs say 30 ([#6250](https://github.com/vercel/workflow/issues/6250), open, read on 31 Dec 2026). Offered as a block |
| HarnessAgent 2 of the AI SDK | Experimental, wants a sandbox for every tool, no limits on money, and built on the Workflow SDK (read, 24 December). It doesn't repeat a tool that was cut off, unlike the plain loop of the SDK |
| DBOS | A good engine, but the team declined PGlite, which our tests and `bun run dev` use, and it does not run on Vercel (read) |
| Inngest, Trigger.dev, Restate, Temporal | Each needs its own server. Inngest's is SSPL, Restate's is BSL (read) |
| eve | Refuses Bun, needs Node 24, a compiler and the Workflow SDK, and counts money after it is spent (read). The critical hole of 18 December is closed in 0.83.0 |
| pi-durable | The closest design to ours, and we take its rules. "The API changes without notice", and no Postgres storage (read) |
| Mastra, LangGraph, OpenAI Agents SDK | Each brings its own way to store a conversation, and ours has to stay readable SQL (opinion) |
| Claude Agent SDK | Only Claude, about 340 MB per platform, its own licence terms (read) |

AI SDK 7 gives us the part that is hard to write: the translation to and from every provider. We call it with tools that have no `execute`, so one call is one step and we run the tools ourselves.

### Rules of the loop

1. **Write the intention first.** Before a tool runs, a row says so. After a crash the row shows that it may have happened. A tool marked safe to repeat runs again, any other becomes `unknown` and a person or a check decides. **A call that had to wait is looked at again right before it runs:** is the tool still on, does it now have to ask, and does it still say what the person said yes to?
2. **One worker per run.** A run is leased for a short time and the lease has a number. A worker that lost its lease can't write, because its number is old.
3. **Waiting is a row.** An approval that takes three days costs nothing.
4. **Closing the tab stops nothing.** Stop is its own request. New words from the person go into an inbox and join before the next step.
5. **What a run began with stays.** That is the model, the instructions, the skills and the names of its tools. The code of the tools isn't kept: after a release an old run calls the new one.
6. **Every run ends:** steps, money, depth and the number of helpers all have a limit, and so has a model that goes silent or a server that keeps dying.
7. **One failed call is no failed run.** Busy, broken off, silent or empty: another try, three at most, each through the limits. A wrong key and a refusal get none. "Too long" writes notes and goes on.
8. **Mistakes of the model go back to the model,** as the result of its call: a tool that isn't there, broken JSON, an answer cut off in the middle of a call. We repair nothing, because half a file would look like a whole one.
9. **Every call gets an id of its own.** Some models give two calls the same id, or start counting anew in each answer, and results are found by that id.
10. **The last cent buys an answer.** When the money for a whole step is gone, the model gets one short call without tools to say what it has.

### Streams

The browser reads the same log. It asks for everything after the last number it has seen, over SSE, so a reload or a second device continues where it was. Text goes out at once and is saved about three times a second. Only the reload path reads the database.

### On Vercel

A function works until most of its time is used, gives the lease back and starts the next one. A cron each minute picks up what fell through. **The free plan runs a cron once a day**, so agents there need Pro or an outside clock. The chat needs neither.

## 4. Messages, and why they never change

Providers keep the beginning of a conversation ready and charge a tenth or less for it, as long as it is the same to the last byte. On current Claude models it is more than money: a changed instruction, tool or earlier message can get the next request refused ([docs](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions), read).

- **The log only grows.** What was sent is never edited.
- **Content is stored as `json`, not `jsonb`.** `jsonb` reorders the keys of an object, `json` keeps every byte (measured).
- **A test compares** the request of one turn with the next: the first has to be the beginning of the second. It runs without a key.

The order of a request, from what never changes to what changes each time:

| | Part | Changes |
| --- | --- | --- |
| 1 | Tools, in a fixed order | Only with a new question, and then thinking from before stays out |
| 2 | Instructions, without date or name | Never within a conversation |
| 3 | What we know about the person, as it was at the start | With a new conversation or a summary |
| 4 | Notes on older turns, as the result of a tool | Only when new ones take over |
| 5 | The conversation | Only grows |
| 6 | The new question, then documents, memories and changed facts | New |

**Adding context safely:** it goes to the end, as a tool call with its result written by us, and is stored with the turn. Text that strangers can edit, such as web pages, files and memories, only ever arrives as a tool result. Leaving it out later is not possible, and that is the point.

### Long conversations

1. A large tool result is cut **before** it is sent the first time. A tool to read more gives the rest.
2. When a request fills two thirds of the window, the model writes notes right after its answer, while the person reads. The request for them is the usual one with a question more, so the provider has nearly all of it ready and charges a tenth. Our window is 200,000 tokens, also where the model takes a million: every call pays for all of them.
3. The next question starts from the notes and the last round. The conversation stays whole in the database, and the tool `look_back` finds its exact words.
4. An answer that takes many steps writes notes in the middle, at the same two thirds, and goes on. Its question and the last results, up to a tenth of the window, stay word for word.
5. A price that goes up with the length of a request moves the notes before that point.

**What we took from observational memory** (Mastra): dated notes that only get added to, instead of a summary that is retold each time. Mastra reports 84 to 95 percent on a memory test. A user test found that exact values were lost in conversations with many tool calls, 45 percent against 61 with the full text (reported). So our code compares: sentences of the conversation with a number, a name of a file or an address that the notes don't contain are added to them word for word, the newest first, up to 8,000 characters. A test with a model that forgets everything proves that part. **Not measured:** how good the notes of a real model are.

**Why not earlier.** Mastra writes notes from 30,000 tokens. For a task of 200 steps we calculated what that costs. At 60,000 to 80,000 tokens it would be 4 to 27 percent cheaper than at two thirds of 200,000, depending on the price of cached text, and at 30,000 between 32 percent cheaper and 58 percent dearer. But [one team](https://www.louisbouchard.ai/context-engineering-2026/) compared eleven ways to shorten a conversation, and keeping everything won: 95 percent of the memory questions against 32 with a summary, and it was the cheapest, with 97 percent from the cache (reported). SentinelOne saw no loss over long tasks, but lost structure now and then (reported). So we shorten late, and only once per cycle.

**Words in the middle of an answer** wait in a table and join after the results of the running tools, never between a call and its result. That only adds to the end, so the cache stays valid. AI SDK has the same rule in `experimental_createSteering` (read, 24 December 2026), but it lives in the memory of one process: after a crash, or from another server, the words would be gone.

**Tools may change between two questions.** A release rewords one, or somebody connects a service. The newest Claude models check that nothing before their own thinking has changed, and refuse the request otherwise ([docs](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks), read). So a conversation keeps the tools as the model saw them, takes over new ones with the next question, and leaves out thinking from before that point.

## 5. Tools, approvals and trust

Every tool, ours or from MCP, goes through one function, `policy()`, right before it runs.

| Risk | Meaning | Example |
| --- | --- | --- |
| `read` | Changes nothing | Search documents |
| `safe_write` | Can be undone here | Edit an artifact |
| `draft_only` | Prepares, a person sends | Write a mail |
| `confirm` | Asks first. **Also every tool that says nothing** | Call an unknown API |
| `confirm_each` | Asks every time, also after "don't ask again" | Pay, delete for good |
| `deny` | Never | Read a secret |

"Don't ask again" holds for 90 days and only for the tool that the person saw: its description, its risk, what it brings and sends, and its input. The page with the connections lists these permissions and takes them back. The agent service has none of them: its address for answers refuses the field.

**Two of three.** A run may not do all three alone: read text from strangers, see private data, and change something outside. The run remembers the first two, its helpers inherit them, and the third then asks a person. What counts as the word of the person is only what they wrote themselves: every question says who wrote it, so a letter that an app passes on, or a correction that quotes a model, is neither. No filter finds instructions hidden in a text reliably. A paper by authors from OpenAI, Anthropic and DeepMind broke twelve published defences (reported). So the template removes the ability and does not promise detection.

**An approval belongs to one exact call.** It covers the tool, its arguments, the person and an expiry, and it works once. The signature in AI SDK covers neither the person nor the time (read), so the row in our database decides. The text a person reads is made by our code from the arguments, never by the model.

**Tools act as the person who asks.** They get the account from the session, never from the model, and use the same `store.server.ts` as the pages.

## 6. Money and limits

- **A ledger** with one row per model call: fresh, cached and written input, output, and the cost in whole billionths of a dollar. The cost comes from the provider when it reports one, otherwise from a price list kept in the repository, so a changed price shows up in a diff.
- **Two windows,** like Claude and ChatGPT: five hours from the first message, and a week. Both are single rows, so "how much is left, and until when" is one read.
- **Reserve, then settle.** Before each model call the most it can cost is put aside in one SQL statement. Afterwards the real cost replaces it. When nobody can say what it was, because the line broke, the model went silent or somebody pressed stop before the first word, what it can have cost by then stays in the books. Only a no from the provider is free. A call that finds only money put aside in its way waits for it, and one that finds little left gets a shorter answer. An answer cut off by its length never counts as done.
- **One budget per tree.** Helpers draw from the run that started them.
- **Measured on Postgres 17:** 50 requests at once against a limit of 10 let exactly 10 through, 20 rounds in each of four cases. Settling without a fixed order of locks deadlocked 110 times. With it there were none in 200 reservations, and the sum was exact. PGlite can't show this, because it does one thing at a time, so this one test needs a real Postgres.
- **Own keys** of a customer are encrypted and only ever go to the address of that provider.

Payment stays a block: a webhook adds credits, and our gate decides. Polar for example does not stop anybody at zero (read).

## 7. Documents and search

Read the text in the browser → send it → cut at pages and headings → embed → search both ways.

Level 1 keeps the text and not the file, so no document is ever opened on the server: the readers of PDF and Office files have had holes that ran code. From level 2 on the agent also needs files as files, and those rows of the table count there.

| Part | Choice | Instead, when you need it |
| --- | --- | --- |
| Vectors | pgvector, `halfvec(1024)` | |
| Words | Postgres full text, English and Hungarian, also without accents | BM25 extension, one SQL function to change |
| Both together | Rank fusion: a place in either list counts, in both counts more | A reranker, once a test asks for it |
| PDF | `unpdf`, in the browser. On a server only in a separate process with limits | Mistral OCR or Docling, for thousands of pages |
| Office | `mammoth`, `read-excel-file` | |
| Links | Our own guarded fetch and a reader that goes over the page once (`html.ts`, on `htmlparser2`) | Firecrawl, Jina |
| Pictures and scans | One call to a cheap model: caption, keywords, text. A scanned page word for word | |
| Files | S3. Cloudflare R2, or Garage on your server. A folder in development | |

- **The model searches by itself.** It has `search` and `read_document`, and can look again. It names each passage by a number, and the page links only numbers that a tool really gave.
- **Every query carries the owner,** taken from the session, in the SQL. A test shows that one person never gets a part of another's file.
- **A new version appears at once,** when all of it is ready. Deleting a file deletes its parts, vectors and derived files.
- **MinIO is out:** its repository is archived (read). So is Daytona's.

**Pictures, scans and links as built:** the browser finds the pages of a PDF that are only a picture, draws them itself and sends them one by one, three at once, at most 100 in a file. A page that has text never goes to a model. Drawing also leaves out what a camera hides in a photo. The server passes the picture on, counts it against the person's limits and keeps nothing. What a picture shows, or who wrote a page and when, is kept in its own column next to the text. The test uses a real black-and-white fax scan and looks at every picture that leaves the browser. The chat model gets the description and not the picture, so a question about a detail nobody described has no answer.

**Speech:** record in the browser, upload, transcribe, then the same loop. ElevenLabs Scribe is first for Hungarian, 5.1 percent wrong words in the vendor's own number for an older version (reported). Live calls are in `8-agent-service`: they need no media server when browser and provider talk directly, see [25](research/ai/25-voice.md). Answers are read aloud by the voices of the device, which cost nothing, or by ElevenLabs or an own server in pieces of 600 letters. OpenAI is not in the list: its speech models end on 6 January 2027, and what follows them only works as a live conversation (read).

## 8. Memory and learning

**Memory is a table a person can read, correct and delete.** Each row knows where it came from and how far to trust it. What the person said is active. What the agent concluded, or read somewhere, is a suggestion until the person accepts it. Deleting a conversation deletes what was learned from it.

As built: the model has to quote the person, and our code looks for the quote. Memories arrive as the result of a tool after the question, so the beginning of the request stays the same. Deleting one takes it out of every tool result we stored and out of notes that repeat it word for word. A sentence that the model wrote in its own words stays until the conversation is deleted. So does a memory that notes tell in other words.

No memory product by default. In independent tests the full conversation beats fact memory on recall (read), and Mem0 had a leak between customers in October (read).

**Skills as built:** text only, in the open `SKILL.md` format. The model writes drafts, a person switches them on. The specification has a field `allowed-tools`, with which a file could approve tools for itself. We ignore it. A draft has no tests of its own.

**Schedules as built:** the model proposes, a person switches on, and each time is a new conversation. Ten servers at once started each of 30 schedules exactly once on a real Postgres. Without the lock they started 256. While the last answer waits for the person, the next one is left out.

**The date** came with the instructions at first, and those never change. So a conversation that went on for days believed it was still its first day. Now each question says when it was asked, with the time zone of the browser.

**Learning, honestly:**

| What | How | When |
| --- | --- | --- |
| Feedback | Thumb, reason, corrected answer. The conversation has the instructions, tools and model | Built, level 1 |
| Corrections | Become a test case, and a memory when the person ticks the box | Built |
| Skills it writes | A draft, and a person approves it. It never changes its own rights | Built |
| Better instructions | You change them, `bun run cases --try` asks the corrected questions again. Every fourth case is held back. It doesn't write changes itself: with few cases that finds luck | Built, worth it from about 100 cases |
| Reinforcement learning, fine-tuning | **Not in the template.** It needs thousands of agreed examples and a reward you can trust. OpenAI closed its self-service fine-tuning on 15 December (read). We record what it would need | A project of its own |

## 9. Teams of agents

- **One agent first.** Reported numbers: about four times the tokens of a chat for one agent and fifteen for a team (Anthropic). Four agents reached the same score 20 percent sooner for three times the tokens (Vals AI).
- **Two ways to work together, both plain:** an agent calls a helper like a tool and gets a short result back, or puts a task on a board and another one claims it. No free talk between agents. What another agent says counts as text from a stranger.
- **A helper** gets a task, a form for its answer, its own tools, a budget and a deadline. It never gets more rights than its parent, and never the whole conversation.
- **Reading runs side by side, writing in turn.**
- **No heartbeat.** OpenClaw removed its own in favour of ordinary schedules (read). A schedule pauses itself after repeated failures.
- **The screen** is a list of runs, a board and the transcript of each helper with a stop button.

**As built:** a task is a conversation of its own with one run. Helpers don't claim tasks from a board: one function, `advance()`, looks at a plan and starts what can start, so an order of tasks needs no second mechanism. It locks the plan, and ten servers at once started each of nine tasks exactly once on a real Postgres. An answer that waits for its helpers sleeps as a row. A helper that crashed three times, one that took too long, one without money and one that a person stopped all end the wait. The form for the answer is a sentence in the instructions, not a schema: what comes back is text with its sources. Helpers of helpers don't exist, so the depth is one. Whether a real model gives good tasks to its helpers is not tested.

## 10. Protocols

Read and compared on 24 December 2026.

| | Decision | Level |
| --- | --- | --- |
| MCP, using others | `@ai-sdk/mcp`, version 2026-07-28 of the protocol. Only servers with a web address: one that starts a program would run a stranger's command on our server. Every person switches tools on one by one, and a changed description switches a tool off until someone looks | 2 |
| MCP, being used | `createMcpHandler` of `@modelcontextprotocol/server`: a request in, a response out, no session store. It checks neither who calls nor from where, so that part is ours. Built in `features/apps`, off by default | 2, optional |
| Logging in to our MCP server | Better Auth with `@better-auth/mcp`, on the accounts of the template. Apps are known by the address of their own description (CIMD), so nobody registers. That address is opened with our guarded fetch | 2, optional |
| Agent Skills, `AGENTS.md` | Yes, plain files. A skill can't give itself rights | 3 |
| A2A | One address for agents of other companies, with the login of our MCP server. `@a2a-js/sdk` checks and translates, our own rows are its store. Our own helpers are function calls and rows | 4 |
| ACP (Agent Client Protocol) | Left out for now, in both directions. See below. IBM's protocol with the same letters is archived | |
| AG-UI | One address for apps with their own chat window, with the login of our MCP server. We write its events ourselves, about 80 lines, and `@ag-ui/client` checks them in the tests only. Its browser package weighs 86 KB (read), our own page doesn't need it | 4, optional |
| A2UI | Left out. Our own components draw checked data | |

- **Why no ACP:** editors use it to start a coding agent as a program on the person's computer. (1) Our builder could drive such an agent in the sandbox. But the agent would need the network and a model key in there, and our rule is that neither gets in. (2) An editor could use our assistant. For that it would need a program to start, and the way over the web is still a proposal (read). An editor that speaks MCP reaches the assistant today. Look again when the web version is final.
- **Broken connections:** the new MCP has no sessions and no way to continue a stream, a client just calls again. So every tool of ours that changes something needs a key against doing it twice.
- **Continuing a chat with AI SDK's own way needs Redis** (read). Ours reads the saved pieces from Postgres.
- **One guarded fetch** for every address a person or a model gives us: links, MCP servers, their login pages. It checks the address it really connects to, and nothing else may call the outside with such an address.

## 11. Artifacts and sandboxes

**Artifacts.** Text, tables, charts and pictures are drawn by our own components from checked data. HTML runs in a frame without network, cookies or access to the app, and every version is kept. Open WebUI had a critical hole in exactly this place on 17 December (read), so the preview may reach no address of ours. It can't read your session. We don't promise that nothing can ever leave it.

**Sandbox.** One function, `boxOf()`, decided here with two ways to run, and today with a third, E2B:

| | Isolation | Runs on |
| --- | --- | --- |
| Vercel Sandbox | Its own small machine (Firecracker) | Vercel, or called from anywhere |
| Your server | gVisor under Docker, behind a separate runner | Any ordinary server |

- Hetzner's cloud servers can't run virtual machines inside (read), which rules out Firecracker there. gVisor is the best honest answer on a cheap server, and weaker than a machine of its own.
- **Off until configured,** and it refuses to fall back to ordinary Docker.
- No secret ever enters it. Model calls go through the app with a token for this run, and the network is closed unless a host is listed.

**Sandbox as built:** the runner is one file that starts a container for each box through Docker. We attacked it on real Docker: no address on the internet, no metadata of a cloud, no name server, no neighbour, no write outside its folder. Listed registries only answer a command that asked for them. A program that starts copies of itself until nothing fits ends the container, and the files survive. **gVisor itself is not tested yet,** the attacks ran with Docker's ordinary runtime. Neither is Vercel Sandbox, which needs an account.

**Since 26 December** the sandbox can have a browser in it, and `look_at` lets a small model describe a picture, so a builder sees its page. Chromium also ran in gVisor, without our runner around it. More than twenty other sandboxes were looked at and none added: [22](research/ai/22-browser-computer-sandboxes.md).

**Factory.** Plan (a person approves, the budget is fixed) → build → **the checks of the template decide, not the model** → a second model reviews only the task and the change → a pull request through a GitHub App → the host builds a preview → a person merges. Merging is the deployment, so the app stores no key of the host. An agent that changes the tests gets flagged.

**Factory as built:** a build is a conversation of a helper with its own tools, so stopping, answering, limits and crashes work like everywhere else. The person writes the command that checks a project. It runs in a second, fresh sandbox, because in the first one the model could have changed git, or left a file behind that git ignores. A test does both, and the check stays red. Only the stored changes go out, and only while the sandbox still holds the same ones. The reviewer sees the task and the change, never the words of the author, and an answer that isn't a clear yes counts as a no. After two rounds a person gets the pull request with the remarks. GitHub is asked through its interface for single files, so there is no git and no key in the sandbox. Previews come from the host that is connected to the project. Tests use a GitHub that lives in memory and checks signatures and logins. **The real GitHub, and how good the changes of a real model are, is not tested yet.**

## 12. Data

| Tables | Level |
| --- | --- |
| `threads`, `entries`, `usage`, `limits`, `reservations`, `feedback` | 1 |
| `documents`, `document_versions`, `chunks`, `files` | 1 |
| `runs`, `events`, `inbox`, `operations`, `approvals`, `approval_rules`, `connections`, `artifacts`, `artifact_versions` | 2 |
| `memories`, `summaries`, `skills`, `schedules` | 3 |
| `tasks` | 4 |
| `repositories`, `workspaces`, `check_results` | 5 |

**Traces are these rows.** A page shows each run step by step with time and cost. OpenTelemetry is one file that sends ids and numbers to Langfuse or any other service.

**Traces as built:** the export is one file of our own without a package. AI SDK records questions and answers by default once its telemetry is on (read), so we don't switch it on at all and send our own rows as OTLP in JSON, with the names OpenTelemetry has for AI. A test looks for a hidden word in everything that leaves, also in the name of a tool, because a model can make one up. The clock sends an answer after it is over, so the trace of a crashed one arrives too. Ids come from our own, which makes sending twice harmless. The page leaves out the time in which an answer waited for a person: a yes that came the next morning would otherwise be the whole picture. **Tested against a small server of our own, not yet against Langfuse itself.**

**Tests** need no key: a scripted model answers from a file, in unit tests and in the browser. Real models never decide a push. The agent service tries one on demand with `bun run faults`. The chat and the agents have no such command yet: their trials were done by hand, and the numbers stand in this document and in `wiki/`.

## 13. Order of work

**State, 24 December 2026.** Steps 1 and 2 stand: `templates/6-ai-chat`. Step 3 stands in `templates/7-ai-agents`: runs, tools, approvals, web pages, MCP in both directions and artifacts. So do steps 4 and 5: memory, skills, schedules, feedback, helpers and plans. Step 6 stands too: the sandbox, and the way from a sentence to a pull request. Every answer has a page with its steps, times and costs. The start pages of step 7 stand, in English and Hungarian. What building it changed in this plan:

- What both templates have in common is in `shared/ai`. Their engines differ on purpose: a chat needs no leases and no approvals.
- No `useChat`. The server already saves its own list of parts for reloads, and the browser reads the same list with 60 lines instead of 30 KB.
- A conversation gets its address before the first question, so sending never changes the page.
- Our install rule refuses packages younger than three days. AI SDK is therefore at 7.1.22.
- Two holes in the sketch, both now with a test: a tool call left open by a crash made the conversation unusable, and a server that was only paused could write into a conversation that had gone on without it.
- No index for meanings at level 1. Comparing all 100,000 passages of one person took 0.14 seconds on Postgres 17, 0.35 on one core (measured on a laptop).
- pgvector can only be created by an administrator (tested). Our compose file does it during setup, because the app's own role isn't one.
- Streaming through Caddy with compression arrives word by word (tested).
- Killed with `kill -9` in the middle of an answer, the built server is replaced by the next one, which finishes the answer by itself after 32 seconds (tested on the same database).
- Our own address lookup is honoured by `node:https` in Bun and Node, but only with a new connection for each request, and never for an address written as numbers. The guarded fetch does and tests both. `ipaddr.js` isn't needed, `BlockList` of Node knows the ranges.
- Our first page reader, Defuddle, was a way to stop the whole server: a page of 50 KB with boxes in boxes took longer than ten seconds, and one with 10,000 `div`s more than eight, in which nobody else got an answer (measured). The reader that replaced it goes over the page once, in pieces, and lets others through in between. 2 MB made to hurt take at most 0.3 seconds and hold the server for 78 ms.
- A poisoned page, with a model that obeys it: nothing leaves without a question, in the same answer or a later one (tested with the real tools).
- A server that opened an existing local database never ended after a stop signal, and open Postgres connections can hold one for 20 seconds, while Docker kills after 10. `src/server/boot.ts` ends it 3 seconds after the last request, in all three TanStack templates.
- React empties a box that people typed into before it started. The chat takes the text over (`useTyped.ts`).
- A page that a model wrote runs in a frame with its own response header. We let one try 14 ways out in Chrome 159. Loading, sending, navigating, opening windows and reading cookies all failed. A WebRTC call got out, and `webrtc 'block'` changed nothing. So saving a page follows the rule for tools that send.
- Artifacts are HTML, not React: a React page needs a compiler and a library inside the frame. HTML with a script does the same for small tools.
- TanStack Router restores the scroll position after every refresh of its data, and jumps to the top when the browser hasn't reported one yet. Conversations switch that off and follow their end by themselves.
- MCP needs no list of allowed servers. We save each tool as the person saw it, so a description that changes later never reaches the model by itself.
- Calls that renew the same login at the same moment used up its one-time refresh token, and the person was signed out (found by a test). They now share one renewal. Two servers at the same moment still rely on the library trying again.
- A service that lets nobody register, such as GitHub, needs a key from the person. A login with a client that you registered there yourself isn't built.
- Not tested yet: a real MCP service on the internet. The tests use one made with the official package, with its login.
- Our own MCP server offers few tools on purpose: the files, and one question to the assistant. Everything else stays behind that question, with its approvals and limits. A login token of an app can't be taken back before it ends, so each call also asks whether the person's yes still stands. **Tested with the official client library in the new and the 2025 version of the protocol, not yet with Claude or ChatGPT themselves:** they need a public address.
- A2A has push messages: we would call an address that the other agent names, whenever something happens. Left out. That is one more way to make our server call somebody, and asking again does the same.
- AG-UI gives every call and every message an id, and the client counts the same one once. So after a yes we send all results again and need to remember nothing.
- Building it found a mistake of ours: a run that was stopped while it waited still told new listeners that it waits. The engine corrects its last piece now (tested).
- The A2A library sends the text of every error to the other side, also of one from the database. Only its own errors get through here (tested).
- Bun closes a connection that is quiet for ten seconds, so a stream needs a sign of life more often than that (tested).
- One saved step costs 15 ms on a Postgres next door, and 42 short queries (measured, `bench/agent-steps`; it was 17 ms and 63 in the first release). With a database 1 ms away it is about 57 ms. A model call takes seconds.
- The loop of the AI SDK, with its own way to ask a person, runs an approved tool twice when the server dies inside it and the person tries again. Ours runs it once and says that it can't be sure (recorded by a test, `features/demo/recording.test.ts`).
- An answer goes on after its visitor has left, on Vercel too: our build hands the work to `waitUntil` (tested with a stand-in for Vercel).

Each step ends tested, committed and pushed. A step that fails its proof changes this document.

| | Build | Proof |
| --- | --- | --- |
| 1 | Engine: log, request builder, ledger, limits, scripted model | Same beginning from turn to turn. The limit holds with 50 at once |
| 2 | `6-ai-chat`: chat, files, search with sources, voice input, usage page | One person never finds another's file. A reload continues the answer |
| 3 | Runs, tools, approvals, MCP, artifacts | The server is killed before, during and after a tool call. An approval can't be reused or changed. A poisoned page sends nothing |
| 4 | Memory, skills, schedules, learning | Forgetting reaches every copy. Exact values survive a long conversation |
| 5 | Teams and the board | A lost helper never blocks its parent. The budget holds for the whole tree |
| 6 | Sandbox and factory | No secret is readable inside. A red check never becomes a green pull request |
| 7 | Demos in both languages, release, blocks: Next.js, Workflow SDK, credits | The gate, on both databases |

The public demos answer with the scripted model, so they cost nothing and can't be abused, and they say so on the page.

## 14. Left out on purpose

- A marketplace for skills. 341 of 2,857 skills on OpenClaw's were flagged as malicious (reported).
- Memory and skills that write themselves without anybody looking.
- Office views, org charts and avatars for agents, and free group chats between bots.
- Phone calls. A desktop per agent and live voice are in `8-agent-service` since 27 December 2026.
- A policy language, an evaluation framework, a trace service, Redis, a second database.

Each can be added when a project needs it. None is needed to start.

## 15. The names in the request

| Said | Found |
| --- | --- |
| Muse from Meta | A closed product, launched in September 2026 |
| openmuse, open dot, openduet | Three apps by CopilotKit, retired into OpenBot |
| openBot | CopilotKit/OpenBot. Another project with the same name forbids commercial use |
| Nod, eve | n8n-io/nod and vercel/eve |
| Grok bot, gorkbot, grok boy | xAI's Grok Bot, closed. All bots of an account share one computer |
| open maus bot | milind-soni/OpenMausBot |
| Rakazo | elie222/rakazo, the best data model of all we read |
| pi-mono, durable | Now earendil-works/pi, with the package `durable` |

## 16. Not proven yet

[Which services really answered](hosts.md#which-services-really-answered) has the whole list with dates.

- Whether the scripted loop behaves the same with each real provider. With Claude Sonnet 5.6 it does (24 Dec 2026): tools, questions, words in between, memory, charts, schedules and the cache, which left 2 to 4 tokens of each request at the full price. A local Gemma 4 used a tool and answered. With GPT-6.2 Sol and with GLM 5.4 through OpenRouter, six scenarios of `8-agent-service` went right the same day. Other models behind OpenRouter are not tried.
- gVisor: whether it starts our box at all, how fast it installs packages, and whether Bun runs well in it.
- Vercel Sandbox, and a real GitHub App.
- How good Hungarian search is, how well a real model reads scans and describes pictures, and how a real voice sounds. The tests use stand-ins.
- Whether every browser stops all ways out of an artifact frame.
- Behaviour with hundreds of live answers. The numbers so far are arithmetic.
