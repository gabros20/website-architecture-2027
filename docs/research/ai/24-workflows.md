# Fixed steps with agents in between

27 December 2026. Some work should run the same way each time: look up, write, check, ask a person, send. Does that need a workflow engine or a state machine? Marks: **tried** here, **read** in code or documentation, **claimed** by its authors.

## What was missing

We had programs in `teams/` that start tasks and wait. They survive a crash, because each task has an id made of its words. But (read in our own code):

| Missing | What happened |
| --- | --- |
| A memory for steps that are plain code | Started again, a program sent its mail again |
| Somebody who starts it again | A program that died on a server stayed dead |
| A way to ask a person, or to wait a month | It would have to stay open that long |
| A place to see it | Only its tasks showed, not the program between them |

## What others do

| | How it remembers | Why not here |
| --- | --- | --- |
| [Workflow SDK](https://useworkflow.dev) 5.13, Vercel | Runs the code again from the top, steps from a log. A compiler finds them | The nearest idea. A compiler, and a second store beside our rows |
| [DBOS](https://dbos.dev) 5.9 | The same, as a library on Postgres | The nearest build. Its own tables, its own leases, and it knows nothing of money or of a yes to one exact call |
| Restate, Temporal, Hatchet | A server of their own | One more thing to run |
| Inngest, Trigger.dev | A service, or theirs on your server | The same |
| Mastra, LangGraph | A graph of nodes with its state saved after each | A diagram in code, where `if` and `Promise.all` say it shorter |
| [XState](https://stately.ai/docs) 5.33 | The state you save yourself | Says where something stands, not what a step has given. A timer that was running starts from the beginning after a restart (read). Its package for agents is between two versions |

They agree on one thing: **code that runs again from the top, with steps that are only done once.** That is the part worth taking.

## What we built

A folder with a `flow.ts`. Four steps: `ask`, `approve`, `once`, `sleep`. Our first plan had two tables, five addresses and a page. Then we looked at what an agent's run has already:

| A flow needs | An agent's run had it |
| --- | --- |
| One server at a time, and another when it dies | The lease with a number |
| Written down before it happens | `operations`, one row for each call |
| A question to a person, exact and only once | The same questions |
| Many agents side by side, and their results | Helpers |
| A budget that holds | The one of the task, for everybody below it |
| To be seen, stopped, listened to | The addresses that every client knows |

So a flow is a run in which code makes the calls and not a model. No new table, no new address, no migration, about 450 lines. **An agent and a flow can take each other's place under the same name.** That is what makes it possible to begin with the simplest thing.

## Decisions

- **The name of a step counts, not its words.** With words, a date in the text would begin a new task each time the flow goes on, and pay for it.
- **Failing is written down too.** Otherwise the code would take one way the first time and another way the second time.
- **A change that was interrupted asks a person.** Nobody can know whether a payment went through. Most engines repeat it and tell you to make it repeatable. Here you say so, and then it is.
- **The same words again go on.** After a mistake in the code the finished steps stay, and only what failed runs again.
- **No schedule.** A line in cron sends a task. **No versions.** While an old and a new server run side by side, a flow that one of them doesn't know waits for the other.

## Tried

Fourteen tests with a script as the model, among them: a server dies in the middle of a payment, a second one takes over while the first still runs, a stop in each state, money that runs out in one branch while another one still spends. One more with the built server, killed while two agents work and again while a person reads.

With Claude Sonnet 5.6, on 27 December 2026: two researchers side by side and an editor took 17 seconds and 10 cents. The server died with `kill -9` while the page waited for a yes, and the flow went on after it without asking a model again. The page had its sources twice, once from the editor and once from the code, so the editor now hears that the code adds them.
