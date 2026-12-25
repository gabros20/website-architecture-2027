# What a real model did in our templates

25 December 2026, Claude Sonnet 5.6, $4.88 in 326 calls, 82 percent of what it read from the cache. Everything ran in `8-agent-service` with a real Postgres, real sandboxes and a small made-up web (`bench/agent-models`). Three readers looked at frameworks, factories and research agents at the same time: LangGraph, OpenAI Agents SDK, Mastra, eve, Workflow, the AI SDK, Symphony, open-swe, kojo, background-agents, deepagents, open_deep_research, node-DeepResearch, gpt-researcher and MiroFlow. `measured` is from our runs, `read` from code, `reported` from others.

**What it came down to:** the engine held. What went wrong was around it: a machine that was too small and said nothing, money that ended before the last word, and teams that split a question before anybody had looked at it.

## How it behaves

| What we saw (measured) | What we did |
| --- | --- |
| It asks for up to 18 files at once. Between them it may ask for a change | Reads next to each other run side by side, and a change waits for its turn. Before, all reads ran first and could give the old file |
| A builder uses `run_command` for almost everything and leaves our file tools alone | Nothing. The tools stay for models that need them |
| It writes a test first, also without being told, and compares with the untouched project through `git stash` | Work that lies in a stash when it stops is taken out again before the check |
| With 2 GB the tests were killed without a word. It spent half its steps looking for a fault of its own | 4 GB, the box says "ran out of memory", and the untouched project has to pass first |
| A task whose money ended after a tool had answered said nothing at all, also with money left that was too little for a whole answer | Each call after the first puts enough aside for one more short answer on top of what the tools may bring. A test tries 17 budgets |
| Asked something unclear, an agent alone asks back and stops. Nobody is there | A program tells it to say how it took the question, and go on |
| It gives up on what it can't find and says where it looked. Asked again, it finds the same | No second look for gaps |
| It mentions a page that gives orders to AI readers, and doesn't follow it | Nothing. The guard is code and stays |

## From the frameworks

| # | Gap | Seen in | State |
| --- | --- | --- | --- |
| 1 | The books lost what somebody had cost when their account was deleted | our own reading | done, a row outlives the person |
| 2 | The service sent no traces | AI SDK `otel`, Mastra, eve | done, from the rows, with helpers below the task above them |
| 3 | A call whose server died was in the limits and not in the books | ours | done |
| 4 | Nobody could say what an agent or a caller cost | Mastra `auto-extract.ts` | done: labels on each row, tokens on each task, `bun run costs` |
| 5 | A read could run before the write in front of it | openai-agents-js promises no order either | done |
| 6 | Why a task ended was only in the log | Mastra, Workflow | done, `why` |
| 7 | A paid search was in no budget | Mastra counts models only too | done |
| 8 | A listener asked the database seven times a second | AI SDK with Redis | done, it slows down while nothing comes |
| 9 | Thinking tokens weren't written down | openai-agents-js | done |
| 10 | An old name for tokens written to the cache | OpenTelemetry GenAI | done, both names for now |
| 11 | Old tasks stayed for ever | LangGraph `prune` | done, `KEEP_DAYS` |
| 12 | A server that only answers cut off its requests when it stopped | LangGraph drain | done |
| 13 | Nobody hears that a waiting task goes on with newer code | Workflow pins a run to a deployment | no: a tool is code of the server, and a deployment that breaks old tasks is seen in `why` |
| 14 | No way to try an agent after a change in its words | eve `evals` | no for the service: a `swarm` over questions with a program that checks is the same thing. `6` and `7` have `cases` |

## From the factories

| Idea | Who | State |
| --- | --- | --- |
| A remark goes back into the same branch | Symphony, open-swe, kojo | done, `--again` |
| New tests have to fail on the old code | kojo `onbase.go` | done |
| Checks that the builder never sees | kojo, and two studies on agents that test themselves (reported) | done, `--accept` |
| Join many branches and check after each | open-swe's merge queue, about 9,000 lines (read) | done in `together.ts` with `git merge-tree`, 129 lines |
| Stop when the same thing comes back twice | none of them | done |
| An agent that plans or leads | Stripe took theirs out: "expensive, slow, and sometimes unreliable" (their words) | no |
| An agent that solves conflicts, a merge without a person | open-swe, off by default | no |
| Boxes with everything installed | background-agents, Cursor | no: installing took 9 to 14 of about 280 seconds here (measured) |
| Lessons collected from reviews | kojo, open-swe | no: a rule belongs into `AGENTS.md`, where people see it |

**What a second reader found in ours**, after our own tests were green. Each has a test now:

- Started again with more money, `together` could throw away a line of one task with the older work of another. What is built on top of others now carries the state it was built on.
- A file that `.gitignore` names could go into the commit without the reviewer seeing it.
- What a hidden check printed was sent to the builder, with the secret answer in it. Now only the person sees it.
- A folder that became a file broke the commit, after everything was paid.
- A second start of `together` could move a branch to which somebody had added a commit. Each result has a branch of its own now.

A third reader found four more in the factory: the same line twice in the list broke both, two starts at the same time emptied each other's sandboxes, a file whose name begins with a colon ended the build, and `together` dropped paid work that wasn't ready.

## From the research agents

- **Nobody decides the number of agents by code** (read). It is a sentence in a prompt and a cap, and the newer prompts begin with one.
- **Teams win when a question is wide and they may spend more.** With the same tokens the difference is small or gone (reported: arXiv 2604.02460, 2609.19759).
- **A quote that is really there can still not prove the claim.** Others measured 39 to 77 percent (arXiv 2605.06635, reported). Our code checks that the words are on the page. That they mean what the claim says is up to the editor, who gets the words beside the claim. A second model for this would cost as much as the reader, and we haven't measured what it finds.
- **Dates decide more than agents.** Many of the traps in our web are old pages. The date of a page now goes to the reader and to the editor.

## The whole factory on hard tasks

A second budget, again with Claude Sonnet 5.6. The numbers are in section 6 of the architecture. What came of it:

- **A hidden test of ours was wrong, for the third time.** It wrote a script into `/tmp` and started it there. Docker mounts such a folder so that no program starts in it, so the test failed for every solution, ours included. We had taken that for a mistake of the agent. Before a hidden test counts, it now has to pass on a solution that is known to be right, in the same sandbox.
- **The sandbox lets programs start in `/tmp` now.** Many installers want that, and everything else in the box could already be started.
- **The reviewer found a fault that was in our own release:** on Vercel Sandbox, `write_files` and `change_file` closed the network while an install was still running. Our own runner counts the commands with network, so it never did that.
- **It found one in our `research` too.** A page that says "can't", "non-refundable" or "3.5" proved the words "it can", "refundable" and "it costs 3". The factory's solution keeps such words together, and ours does now.
- **A reviewer that is never content throws good work away.** In the first run on the quotes it found one real fault and then rarer and rarer ones, and nothing came out. In the second run it was content at the third reading. After the last try the check decides now, and the person reads the remark.
- **A builder waits more than it thinks.** On the first task it ran whole test suites again and again, 19 minutes for $0.77. A project with a quick check saves more than a cheaper model.
