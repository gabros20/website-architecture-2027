# A real model in the agent service

What `docs/research/ai/19-real-models.md` rests on. It costs money: all of it together was $8.17 with Claude Sonnet 5.6 on 25 December 2026, $3.29 of it for the whole factory on the four tasks in `tasks/`.

Before a hidden test counts, run it on a solution that is known to be right, in the same sandbox. Three of ours were wrong at first.

| File | What it does |
| --- | --- |
| `world.ts` | A small made-up web with a search: a lake, its ferries, its council. With old pages, pages that disagree, one that doesn't open and one that gives orders to AI readers |
| `names.ts` | Lets `*.example` lead to it on this machine |
| `research.ts <folder> <round> <team\|alone\|lead> [questions]` | Asks six questions and counts the facts in the answers |
| `factory.ts` | Builds the tasks in `tasks/` in a real project, then runs hidden tests |
| `state.ts` | Judges what lies in the sandbox of a builder that was stopped, without a model |
| `trace.ts <group>` | What happened in the tasks of a group: calls, tools, tokens, dollars |

It needs the service with a key, `SEARCH_URL` pointing to `world.ts`, a runner for sandboxes and a Postgres. Set `DOLLARS_A_DAY` before anything else.
