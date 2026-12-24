# Factories, swarms, deep research as compositions of one agent (24 Dec 2026)

Marks: **[M]** measured by its author, **[C]** claimed, **[O]** opinion, **[R]** I read it in code or a spec.

## 0. Verdict
- A factory is mostly ordinary code: a state machine that calls agents as steps. That is what the serious ones describe.
- Deep research (fan out readers, one writer) has the best evidence for many agents. Free swarms that write code have the worst.
- One contract is enough. Build it on the template's runs, expose it over A2A 1.0 with one small extension. No second engine.

## 1. Parts of serious factories
Picked by evidence of use, not stars. n/s = not stated.

| Factory | Intake | Shared state; who writes it | Worker, isolation | Check | Review, merge | Evidence |
|---|---|---|---|---|---|---|
| [Stripe Minions](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) | Slack, internal tools | git branch, thread; code pushes | one agent on a warm EC2 devbox, no prod or internet | code: lint, then CI, at most 2 rounds | human, human | 1,300+ PRs a week [C] |
| [Spotify Honk](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3) | fleet job with a prompt | PRs; only outer code pushes and talks | one agent, locked container, few tools | code verifiers, then a model judge on diff + prompt | existing PR flow | 1,500+ merged [M]; judge vetoes about 25%, half then recover [M] |
| [Symphony (OpenAI)](https://github.com/openai/symphony/blob/main/SPEC.md) | Linear ticket | tracker is the board; agent writes tickets via host-held key; scheduler only reads | one workspace per issue, code schedules, retries, stops | CI, watched by the agent | human moves status; agent shepherds the landing | +500% landed PRs, some teams, 3 weeks [[C](https://openai.com/index/open-source-codex-orchestration-symphony/)] |
| [Vercel AI SDK factory](https://vercel.com/blog/building-a-software-factory-for-ai-sdk) | GitHub webhooks | GitHub + a queue | classify, analyse, implement, review agents; a sandbox each, only that task's secrets | probe that fails before the fix | review agent scores risk; human merges | 25-35% of merged PRs, 70-80% of issues closed [C] |
| [Shopify River](https://shopify.engineering/under-the-river) | public Slack | Postgres append-only session log | loop outside the sandbox; disposable sandbox; credential proxy | repo tests, CI, merge queue | human | 3,536 co-authored PRs merged in 30 days [M] |
| [Mastra Factory](https://mastra.ai/blog/announcing-mastra-factory-beta) | GitHub, Linear, Slack | board with stages, each manual or auto | agent per stage, sandbox | n/s | review stage; human | 25-35% of its own PRs [C] |
| [StrongDM](https://factory.strongdm.ai/) | specs written by people | repo; scenarios held outside it | agents loop | scenarios judged by a model against cloned services | none by humans | works [C]; no outcome numbers |
| [kōjō](https://github.com/xavidop/kojo) (code read, use unproven) | GitHub, Slack, schedules | one Postgres: queue with `FOR UPDATE SKIP LOCKED`, lease, heartbeat (`internal/store/store.go:1295`, `postgres/limits.go:69`) [R] | orchestrator + subagents; Docker, K8s or E2B box | commands, then a model critic (`docs/design.md:124-128`) [R] | draft PR; auto-merge opt-in | spend caps per team, repo, person (`internal/core/limits.go:17`) [R] |

[fctl](https://github.com/hyperstructure/fctl) splits it the same way: a control plane holds state, hosts dial out and run `claude` in a box, events are numbered and journaled so a reconnect loses nothing (`docs/architecture.md:81`) [R].

Part by part:

| Part | Code or model | State and who writes |
|---|---|---|
| Intake | code takes it; a model may classify | the queue; code only |
| Spec | model drafts, a person approves what is risky | versioned document; planner writes, workers read |
| Queue, claim | **code** | database or tracker; scheduler only |
| Worker | **model** | its own box and branch; only itself |
| Isolation, rights, secrets | **code** | settings from a person |
| Check | **code** runs it in a clean box; a model judge is an extra veto, never the only gate | result row; the checker writes it, never the worker |
| Review | another model with a clean context, then a person | PR comments, verdict row |
| Merge | **code** or person | git; one writer |
| Observation | code | append-only events |
| Budget | code | ledger; hold before a call, settle after |

Review by a fresh context helps: Cognition reports about 2 bugs per agent PR, 58% severe, and best results with no shared context [[M](https://cognition.ai/blog/multi-agents-working)]. A model grading its own work praises it [[O](https://www.anthropic.com/engineering/harness-design-long-running-apps)].

## 2. Sharing context and goals without corruption
| Mechanism | Who | What happened |
|---|---|---|
| Lock files in git, own clone per container | [Anthropic C compiler](https://www.anthropic.com/engineering/building-c-compiler), 16 agents | worked while tests were independent; on one big task (Linux kernel) all hit the same bug and overwrote each other until a known-good compiler split it [M]. New features often broke old ones until CI blocked it [C] |
| Shared coordination file with locks | [Cursor, first try](https://cursor.com/blog/self-driving-codebases) | locks held or forgotten; 20 agents ran at the speed of 1-3 [M]; agents avoided hard tasks [C] |
| Optimistic concurrency | Cursor | simpler, same drift [C] |
| Planner tree; workers know nothing of each other, return one written handoff | Cursor, final | about 1,000 commits an hour [M]. A central integrator was a bottleneck and was removed; they accept a small error rate and clean up on a release branch [C] |
| Task list with dependencies, self-claim, messages | [Claude agent teams](https://code.claude.com/docs/en/agent-teams) | still experimental; documented: task status lags and blocks dependents, slow shutdown [C] |
| Bounded subagents, results to storage, references back | [Anthropic research](https://www.anthropic.com/engineering/multi-agent-research-system) | vague tasks made 3 agents do the same search; 50 subagents for a simple question in early versions [C] |
| Roles, patrols, merge queue agent | [Gas Town](https://steve-yegge.medium.com/welcome-to-gas-town-4f25ee16dd04) | author: some work gets lost, very expensive [C]; [third party](https://paddo.dev/blog/gastown-two-kinds-of-multi-agent/): about $100 an hour, failing tests auto-merged [C] |
| Peer messages with loop guard | [sikemux ADR 0012](https://github.com/nodelike/sikemux) | caller identity from the process tree; two agents only messaging each other are held (`docs/architecture/0012-agents-talk-to-agents.md`) [R] |

Also published: importing a backlog on full auto was bursty and made hard-to-review work, and a wrong triage became wrong PRs ([Mastra](https://mastra.ai/blog/announcing-mastra-factory-beta)) [C]. Hundreds of builds on one machine made disk the limit ([Cursor](https://cursor.com/blog/self-driving-codebases)) [M].

Rule that follows: **single writer per thing.** Workers own a branch or a result row. The board has one writer (code). Knowledge moves as handoffs and references, not as a shared editable page. "Writes stay single-threaded" is also [Cognition's](https://cognition.ai/blog/multi-agents-working) advice [O].

## 3. When many beat one
Wins:
- Breadth-first research: lead + subagents beat one Opus 4 by 90.2% on an internal eval [[M](https://www.anthropic.com/engineering/multi-agent-research-system)]. Price: about 15x the tokens of a chat (a single agent is about 4x). Token use alone explained 80% of the variance on BrowseComp. Parallel calls cut time by up to 90%.
- Parallelisable analysis: centralised teams +80.9% on finance tasks ([Google](https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/), [paper](https://arxiv.org/abs/2512.08296v3)) [M].
- Work that splits by itself (failing tests, issues, fleet migrations): C compiler, 100k lines, about 2,000 sessions, $20,000 [M].
- Generator + evaluator on work at the edge of the model: working app at $200 where solo gave a broken one at $9, one run [[M](https://www.anthropic.com/engineering/harness-design-long-running-apps)]. The author says the evaluator is not worth it for what the model already does alone.

Loses:
- Sequential reasoning: every multi-agent variant was 39-70% worse [M, Google].
- Equal thinking budget: one agent matches or beats teams on multi-hop reasoning; much of the gain elsewhere is just more compute [[M](https://arxiv.org/abs/2604.02460)].
- Unchecked parallel agents amplify errors up to 17.2x, 4.4x with an orchestrator [M, Google].
- 7 multi-agent frameworks failed 41-86.7% of tasks [[M](https://arxiv.org/html/2503.13657v3)], older models. Top modes include repeating steps 15.7%, ignoring the task 11.8%, wrong verification 9.1%, none 8.2%.
- Coding with many dependencies: Anthropic calls it a poor fit today [O].
- One trained agent can do deep research alone ([OpenAI](https://openai.com/index/introducing-deep-research/)) [C]. So "one" is the baseline to beat, per project, with an eval.
- Running a lights-off factory: one team stopped after 3 months because the code degraded ([Horthy](https://newsletter.pragmaticengineer.com/p/context-engineering-with-dex-horthy)) [C].

Cost levers: Uber cut cost per session 52% from its peak by routing and context work [[M](https://www.uber.com/us/en/blog/efficient-software-factory/)].

## 4. Start, address, watch, stop, pay
| Form | Start / stop | Address | Fits |
|---|---|---|---|
| Container (Docker) | compose replicas; stop = cancel row, then SIGTERM | service name | own server; the default |
| Serverless (Vercel) | a request starts work, cron picks up lost runs; no process to kill | URL | same code; stop must be a row the loop reads |
| MicroVM / sandbox | API per task | id | for code nobody has read, not for the agent loop (River keeps the loop outside) |
| Cloud agent API | vendor call | vendor id | a worker behind the same contract, via an adapter |

- **Database:** one per agent (per folder), shared by all replicas of it; leases sort them out. Different agents do not share tables: separate database and role on one Postgres server. The orchestrator owns the board; workers reach it only through the contract. This keeps rights real and lets a folder move to another host. (kōjō and River use one Postgres for one system [R/C]; Symphony needs none because the tracker is the state [R].)
- **Watch:** numbered events, resumable from a cursor; the parent stores the cursor.
- **Pay:** the parent reserves the child's budget from its own, the child enforces it, returns what it spent, the rest is released. The child's own daily limit still applies. Provider keys per agent, so one leak or runaway is bounded.

## 5. The smallest contract
```
GET  /agent                      what it does, input and output shape, what proof it can give
POST /tasks {key, input, refs[], budget{money, minutes, steps}, may[], wants: schema, parent}
       -> {id}                    same key = same task, never a second run
GET  /tasks/:id/events?after=n   started, step, question, spent, artifact, ended (numbered, kept)
POST /tasks/:id/answers {question, call_digest, answer, by}     a yes fits one exact call
POST /tasks/:id/stop             -> ends as stopped, with spent; children stopped too
GET  /tasks/:id -> {state: working|waiting|done|failed|stopped|out_of_budget,
       result, artifacts[{ref, sha256}], proof[{check, exit, on_sha, by}],
       spent, read: [strangers, private]}
```
Three rules: the caller can only narrow rights (`may` is a subset); `proof` is written by code that is not the worker, and a caller that matters runs its own check on the same hash; every task ends (deadline), also while waiting.

The template already has most of it: runs with leases, questions as rows, `Later`, hold/settle, stranger/private labels, a check in a fresh box. Missing: budget and key from the caller, a cursor on events, a proof record, and answering questions from outside (today `/api/agent` can ask, watch, read, stop; an app never says yes).

**Carrier: [A2A 1.0.0](https://a2a-protocol.org/latest/specification/).** It has Task, contextId, artifacts, states incl. input-required, auth-required, canceled, rejected, subscribe, cancel, push notifications, agent card, extensions [R]. Missing: budget and spend; guaranteed idempotency (messageId dedupe is only MAY); resume of events from a cursor (subscribe gives the current task first, no replay in the text I read); proof and who checked; a question bound to an exact call; narrowing of rights and taint labels; a cancel that reaches children. Put these in one extension plus task metadata.
- [MCP Tasks](https://github.com/modelcontextprotocol/ext-tasks) (stable 2026-07-28): good for "slow tool": poll, input_required via `tasks/update`, ttl. Cancel is cooperative, progress notifications are not supported, no budget [R]. Offer it as a second door, not as the core.
- [ACP](https://agentclientprotocol.com): editor to coding agent. Has permission requests, cancel, usage with cost including child sessions [R]. Use it to drive a vendor CLI as a worker, not between services.

## 6. Three compositions (`call` = create task with key, wait durably; answers survive a restart)
Deep research:
```
research(q, budget):
  plan = call(planner, {q}, budget*0.05, wants=[{question, sources_hint, out_of_scope}])
  parts = dedupe(plan)[:max_parts(budget)]
  found = parallel(parts, p -> call(reader, p, share(budget*0.6, parts), may=[read_web],
                   wants=[{claim, url, quote}]))
  claims = [c for r in found if r.done for c in r.result
            if fetched(c.url) and c.quote in text(c.url)]        # code, not a model
  gaps = call(critic, {q, claims}, budget*0.05, wants=[question])
  if gaps and rounds < 2 and left(budget) > min: add one more round
  report = call(writer, {q, claims}, budget*0.2, may=[])         # one writer, cannot leak
  assert every citation in report is in claims                   # code
  return report, proof=claims, failed_parts=[p for p in parts if not done]
```
Software factory:
```
on issue(e):                                   # key = repo+issue+revision
  if e.author not allowed or open_tasks > cap: stop            # code
  spec = call(analyst, {e as stranger text}, may=[read_repo])
  if risk(spec.files, spec.kind) > low: ask_person(spec)       # rules in code
  for try in 1..3:
    build = call(builder, {spec, base: sha, notes}, box, may=[read_repo, write_box])
    check = run_in_fresh_box(person_command, base + build.patch)   # code
    if check.exit != 0: notes = check.tail; continue
    verdict = call(reviewer, {spec, build.patch}, may=[read_repo])  # other model, no author notes
    if verdict != yes: notes = verdict.remarks; continue
    pr = open_pr(build.patch, key=patch_sha)                   # code holds the token
    return pr                                                  # merge: person or merge queue
  hand_to_person(notes, spent)
```
Swarm on a shared list:
```
table tasks(id, goal, needs[], paths[], state, owner, lease_until, attempt, result)   # one writer: code
tick():                                        # safe to call twice, from clock or any event
  lock board
  for t where running and child_of(t).ended: save result; accept(t) else retry or give_up
  for t where running and lease_until < now: stop(child_of(t)); t.owner = none
  if spent(board) >= budget or no_progress(last N) or rounds > max: stop_all(); report; return
  if nothing ready and goal not met and replans < K:
      add(call(planner, {goal, handoffs}, wants=[task]) after check: no cycles, no duplicates)
  for t in ready(needs done, paths not held, slots free):
      claim(t, lease); start(worker, t, key=(t.id, t.attempt), budget=share())
accept(t): check passes on current main, then merge queue lands one at a time; else back to ready
```
Never a model: claim and lease, state changes, budgets and limits, rights and secrets, running the check and reading its exit code, dedupe keys, merge and publish, stop conditions, counting attempts, verifying that a quoted source exists.

## 7. Attack: how this fails in practice
1. **The check is weak.** Workers satisfy the check, not the goal ([StrongDM](https://factory.strongdm.ai/) saw `return true` [C]). Keep some checks outside the worker's reach; the worker must not edit what judges it (tests, CI files, the folder).
2. **One big task.** No split, so N agents pay N times for one bug (C compiler). The orchestrator must be able to say "use one".
3. **Vague delegation.** Duplicates and gaps. `wants`, paths and out_of_scope belong in every task; dedupe in code.
4. **Green alone, red together.** Two clean patches that disagree in meaning. Re-check after rebase; one merge at a time, which then becomes the throughput limit.
5. **Review is the bottleneck.** More PRs than people read. Cap open PRs in code; allow "nothing to do" as a result.
6. **Correlated judges.** Planner, worker and reviewer of one model share blind spots; a fresh context helps, it does not prove.
7. **Laundered instructions.** A web page read by a reader becomes a "finding", then a task for a builder with a token. Results must carry the stranger label, rights only narrow, the writer and publisher get no tools.
8. **Budget overshoot.** Calls in flight and many children at once. Reserve before starting; stop at the next step, not instantly; keep a margin.
9. **Orphans and doubles.** A stop that is only a request (MCP says so), a retry that starts a second child. Keys, leases, fencing numbers, and a sweeper.
10. **Waiting forever.** A child asks, nobody answers, parents hold slots. Questions need a deadline and a default of no. Symphony requires that no run stalls on input [R].
11. **Vercel.** Short functions, callbacks or polling, cron granularity, many replicas times 10 database connections. Polling a fan-out costs money; push needs signed callbacks. Prove this path with a test.
12. **Version skew.** A deploy lands while tasks run; pin the folder version per task ([Anthropic uses rainbow deploys](https://www.anthropic.com/engineering/multi-agent-research-system) [C]).
13. **A folder is not enough for a factory.** It also needs a repo that builds cleanly in a fresh box, fast tests and written rules. Shopify and Stripe credit that groundwork, not the agent [C].
14. **No eval, no proof it helps.** Each composition needs a one-agent baseline at equal budget; drop it if it does not win.

Not checked: Ramp's post (did not load), Cloudflare Astro's numbers beyond summaries, Mastra Factory's code, push-signing details in A2A. kōjō, fctl and sikemux were skimmed, not audited.
