# What Vercel has for agents, and what of it we use

25 December 2026. The question was whether we reinvent wheels. Vercel Labs has 273 public repositories. We went through the list, read the code of 15 and ran three of them. Stars are from that day. What we already use from Vercel is the AI SDK, for single calls to a model.

## The verdict

| Project | What it is | Verdict | Why |
| --- | --- | --- | --- |
| [chat](https://github.com/vercel/chat) (Chat SDK 4.49) | One interface for Slack, Teams, Discord, Telegram, WhatsApp and more | **Uses its Slack parts** | They check signatures, read what comes in and send what goes out. Its `Chat` stays out, see below |
| [emulate](https://github.com/vercel-labs/emulate) (2,172 stars) | Slack, GitHub, Stripe and others as local servers | **Uses it in tests** | It showed two things about Slack that we had assumed. Version 0.15 can't deliver messages to an app yet, so our test makes those |
| [agent-browser](https://github.com/vercel-labs/agent-browser) (56,835) | A browser that an agent drives from the command line | **Uses it** since 26 December | Our factory couldn't see the pages it builds. Now there is a second image with Chromium for web projects, see [22](22-browser-computer-sandboxes.md) |
| [eve-software-factory-template](https://github.com/vercel-labs/eve-software-factory-template) (1,228) | Foreman: triage, research, plan, build, review, repair, as six agents on eve | Ideas only | A model directs it, ours is a program. It needs eve, Vercel's sandbox and a GitHub app. Worth having: a reviewer from another provider, which ours does with one line (`model:` in `agents/reviewer/agent.md`) |
| [just-bash](https://github.com/vercel-labs/just-bash) (4,558) and bash-tool | Bash without a computer, in memory | Leaves it out | Fast: 300 pages searched in 61 ms, and it stopped an endless loop. But the script of a model then runs inside our server process, and our agents have a real Linux beside it. Good for a host without any sandbox |
| [durable-harness](https://github.com/vercel-labs/durable-harness) (370) and `HarnessAgent` of the AI SDK | Claude Code, Codex or fx as a worker | Not yet | Tempting as a builder in the factory. The key of the provider goes into the sandbox with the project, and what it spends passes by our books. Both are young |
| [open-agents](https://github.com/vercel-labs/open-agents) (5,949) | A template for coding agents in the cloud | Leaves it out | Bound to Vercel's Workflow and sandbox. Ours runs anywhere with Postgres |
| [run](https://github.com/vercel-labs/run) (131) | A small JavaScript machine for code that a model wrote | Not yet | For programs that call tools in a loop. No task has needed it |
| [github-tools](https://github.com/vercel-labs/github-tools) (150) | 101 tools for GitHub | Leaves it out | The factory needs three commands of `gh`. A hundred descriptions cost money in every call |
| [agent-eval](https://github.com/vercel-labs/agent-eval) (286) | Compares coding agents | Leaves it out | Needs Vercel's gateway and sandbox. `bench/agent-models` does the same with hidden tests |
| [deepsec](https://github.com/vercel-labs/deepsec) (8,774) | Agents that search a project for holes | A tool to run now and then | It is for a repository, not a part of a service |
| [json-render](https://github.com/vercel-labs/json-render) (20,213) | Interfaces that a model puts together from your components | Not yet | For the chat templates, when an answer should be more than text, tables and artifacts |
| personal-agent, knowledge-agent, marketing-team templates | Whole apps on eve | Ideas only | Memory that a person agrees to is the same decision as ours |
| [nostics](https://github.com/vercel-labs/nostics) (268) | Errors that say how to mend them | Idea used | A database without tables now says "Run `bun run db:migrate` first" instead of 40 lines of a stack |
| [skills](https://github.com/vercel-labs/skills) (45,076) | Installs skills | Uses it | This repository gets its skills with it |

## The Chat SDK, tried

**Used alone it loses messages.** It writes down the id of a message before the handler runs. Our test had the database away for the first delivery, and then the chat service brought the message again, as Slack and Telegram do. The handler ran once, failed, and never saw it again. Its documentation says so too: "Error propagation does not guarantee retries or durable delivery."

**Its parts in front of our tables lose nothing.** The same test with our own memory saved the message exactly once, on both services.

So Slack is built from both. `@chat-adapter/slack` has three small entries that don't bring the rest along: `webhook`, `api` and `format`. Behind them stand the same inbox and outbox as for Telegram. For the next one, look at its adapter first. On 25 December Slack, Teams, Gmail and Twilio have such entries. The others, such as Discord and WhatsApp, come with the whole SDK.

**Telegram stays our own.** It works, it is tested, and it needs no package.

## What moving Slack in has changed

The inbox and the outbox knew Telegram by name. Now `hear`, `decide` and `openRound` take any channel, and Telegram and Slack are two files that translate. All tests of Telegram passed without a change in what they expect. One wait became shorter for both: Slack hangs up after three seconds, and after a stop we took up to four.

## What a second reader found in it

An agent that hadn't seen the code got the order to break it, as with Telegram. It came with seven findings, six of them real:

| Fault | Now |
| --- | --- |
| `!![x](https://…)` was still a picture, which Slack opens by itself | No `![` leaves the server outside of code |
| Five kinds of text that our code took for code and Slack doesn't, so links and `<!channel>` got through in there | Our code decides what is code, and writes it in the one way that everybody reads the same |
| Words during a stop that took long: Slack heard "I have it", and only a note asked to write them again | Slack hears "bring it again", and does |
| A reply in a thread that also goes to the conversation was ignored | It is a message like any other |
| `!help` that came twice was answered twice | It counts like the rest |
| In the factory, a change that passes the check was thrown away when the builder didn't agree with the reviewer and changed nothing | It comes out with the remark |

The seventh was the id of a person in the log. The real server filters the values of a query out of its log, only the test didn't load that filter.
