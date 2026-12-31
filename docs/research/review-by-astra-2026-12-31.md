# Review by Astra 6.3, and what we found when we checked it

31 December 2026, commit `f07de93`. Astra (`gpt-6.3-astra`, effort max) read our documents, all ten templates, the 23 blocks and 18 reference projects. It could only read. **What is fixed stands in [the task list](../tasks.md).** Its whole answer stands below, unchanged. `F/…` are copies of the reference projects that we have deleted again.

## What we checked ourselves

**Seen by running it.** Each has a test that says what should happen, and fails. The tests are at the end of this file.

| # | What happens | How much it matters |
| --- | --- | --- |
| 1 | On Vercel the clock of `7-ai-agents` calls itself again and again, also when there is nothing to do | High for everybody who adds the cron that our guide shows. The live demo has none and was quiet |
| 14 | A suspended person can go on with an API key | High where `staff` and `public-api` are both used |
| 15 | The last owner deletes their account, and the team stays without anybody | High with `teams`. The recipe says that connecting the check is left to you |
| 6 | The same booking id with another time is answered with "booked", and nothing was booked | High, though our own page makes a new id for each visit |
| 8 | A request that nobody answered can be accepted after its deadline, and keeps its time, when the job hasn't run | Medium |
| 2 | The example in `docs/blocks.md` draws twice for one credit when it is sent twice. The recipe `access` has it right | High, because people copy it |
| 5 | After 90 days a seat can't be given back, because the note about it was deleted | High for seats |
| 16 | "Try again" starts a job a second time while it runs | Medium |
| 21, 22 | A partial give-back sent twice gives back twice. Credits that start tomorrow can be used today | Medium |
| 7, 23 | Staff can open a time that another feature holds. Asking for zero holds nothing and says nothing | Medium |
| 3, 9 | On a real Postgres: one id spent from two pools at once, and one holder that gets two things. Our own blocks lock a row before, so it takes code of your own | Medium |
| 34, 37 | Two open invitations for the same address. A broken cursor gives a database error | Low |

**Right by reading the code:** 17 (any key with the right `work` can start the incident agent for every app in `OPS_KEYS`), 18, 19 (a step that threw is done again, though with the same key for the provider), 20 (the text of an error reaches the caller), 25 (a time chosen on a hidden day is still sent), 27 (a yearly plan is without credits for an hour or more at the turn of a month), 28, 55 and 56 (`uploads` can't be added to the AI templates, and the gate doesn't try blocks there), 57 (the race tests of the blocks run only by hand).

**Seen differently:**

- 12 and 13 are decisions: whoever has the link from the mail, or the long random number, may. The money always goes back to where it came from. But the customer portal of a guest subscription should ask for more.
- 51 is how it is meant: what can't be put in is printed as "By hand". It should be known before anything is written.
- 52: the installer accepts an empty migration, but the test of `holds` fails then, so `bun run check` finds it.
- 10, 11 and 4 need two clicks within milliseconds. We haven't tried them.

**Not checked:** all other numbers.

## What we think of its proposals

- **Yes:** mend the faults first, then no new block until the old ones are proven together. `blocks status` and `blocks diff` for old copies. Race tests of blocks in the gate. A type for the data of a job. Files with an owner, and leaving, removing and handing over in `teams`. Pages for the blocks that have none.
- **Smaller than proposed:** a table of commands for everything. Our blocks have ids already. Comparing what was sent, in booking and credits, is enough until a third block needs it.
- **No:** new names for a dozen functions at once. It breaks every copy and mends nothing. Change a name when its function changes anyway.

---

# Independent architecture review

## Verdict

**The concept holds. The weakest part is the promise that a feature which works in isolation will continue to work when combined with other features, upgraded, or interrupted halfway through an operation.**

I would continue building this collection, but I would temporarily stop adding features and spend the next development cycle making those three promises demonstrable.

The architecture is particularly well suited to independent developers, small product teams and agencies that want to own their applications indefinitely.

The decision to use copied source, ordinary functions and a shared PostgreSQL transaction is sound. Keep it.

The repository already contains enough machinery for payments, permissions and durable agents that it has acquired responsibilities usually associated with a maintained framework, without an equivalent mechanism for distributing corrections.

Several promises about money, ownership, retries and agent execution are stronger than the implementation supports.

The most serious problems are in the connections between otherwise reasonable pieces.

Your best opportunity is to make this the collection of **small features whose guarantees survive composition**, including a way to check those guarantees in somebody else's modified copy a year later.

I would choose that over becoming a larger collection of starters.

### Grades

| Area | Grade | Reason |
|---|---:|---|
| 1. Concept | **8/10** | Ownership of a working first version fills a useful space between component registries and application frameworks, although the maintenance bargain is incomplete. |
| 2. Modularity | **7/10** | Database-first composition is a strong foundation, but ownership, lifecycle and the boundaries between features need enforcement. |
| 3. Block APIs | **6/10** | The conventions are learnable, yet several important operations are surprisingly easy to call incorrectly. |
| 4. Installation and updates | **4/10** | Installation is unusually capable for a local copier, while recovery, migration identity and later improvements are its most consequential omissions. |
| 5. Primitive coverage | **7/10** | The collection covers many hard problems early and leaves several common lifecycle problems to every adopter. |
| 6. Interface | **5/10** | There is a considered visual foundation and three substantial feature interfaces, with too little reusable interaction behavior between them. |
| 7. Stack | **8/10** | Most choices follow actual needs, although the testing cost of the supported combinations is starting to exceed the proof supplied. |
| 8. AI and agents | **6/10** | The persistence, approvals and accounting model is promising, but execution after a release, uncertain external actions and spending boundaries need work before broader reliance. |
| 9. Security, data and operations | **5/10** | Many individual safeguards are sound, but there are reproducible failures involving privileges, payments, reservations, retention and background work. |
| 10. Coding-agent experience | **8/10** | The structure and written instructions are unusually helpful, while machine-readable promises and evidence of compatibility would make them substantially more reliable. |

These are architectural judgments, not test scores. I would currently approve the lower templates for ordinary development, approve the full-stack templates with a project-specific review, and withhold a general production-readiness recommendation for selling and autonomous actions until the high-severity findings below are addressed.

### Evidence and notation

I inspected the supplied source and reference snapshots, and checked relevant current public documentation. This was a **read-only review**. I did not run the applications, modify files, install dependencies, access environment files or append project memory.

For readability, the following are exact path abbreviations throughout the review. Line references refer to the supplied copy.

| Abbreviation | Path |
|---|---|
| `R/x` | `shared/fullstack/recipes/references/x.md` |
| `S/` | `shared/fullstack/` |
| `I/` | `shared/ai/src/features/` |
| `E/` | `shared/engine/src/features/` |
| `H/` | `templates/0-single-html/` |
| `V/` | `templates/1-vite-vanilla/` |
| `W/` | `templates/2-astro-vanilla/` |
| `L/` | `templates/3-astro-react-islands/` |
| `P/` | `templates/4-react-spa/` |
| `T/` | `templates/5-tanstack-start-fullstack/` |
| `N/` | `templates/5-nextjs-fullstack/` |
| `C/` | `templates/6-ai-chat/` |
| `A/` | `templates/7-ai-agents/` |
| `D/` | `templates/8-agent-service/` |
| `D.f/` | `templates/8-agent-service/src/features/` |
| `F/` | `../refs/` |

A reference such as `R/access:267–301` therefore identifies the actual executable code embedded in the Markdown recipe, including its original line numbers.

---

# The five changes that would make the largest difference

## 1. Make a business operation safe to repeat

**This is the first architectural change I would make.**

### The problem

Your most important composition example is incorrect.

The example in `docs/blocks.md:46–55` spends a credit, schedules drawing and writes history in one transaction. But `spend` returns `false` for a repeated operation. It does not throw.

Consequently, a retry schedules another drawing and writes another history entry without spending another credit.

The implementation and the recipe's own example agree about this behavior. The general guide contradicts them. See `R/access:12,23–26,265–301`.

The same underlying problem appears in other forms.

- A booking can be retried with the same ID and different details, and the response can describe an operation that never happened. `R/booking:320–348`.
- Giving back five unused credits twice can return more than the intended five. `R/access:303–329,516–526`.
- The same spending ID can be accepted concurrently against different credit pools. `R/access:115–125,277–299`.
- A flow can repeat an externally successful operation after an exception was recorded as a failure. `D.f/flows/run.server.ts:250–275,385–407`.

Transactions guarantee that a set of database changes succeeds together. They do not establish which request those changes belong to, whether it has already succeeded, or what an earlier response contained.

### The design

First make the existing example correct.

```ts
await db.transaction(async (tx) => {
  const taken = await spend(tx, id, owner, "picture", 1)
  if (!taken) return

  await later(tx, "draw", { id })
  await note(tx, {
    who: owner,
    did: "draw",
    about: `picture:${id}`,
  })
})

wake()
```

Then introduce a small operation receipt for commands where retries matter.

```ts
export interface Command {
  id: string
  actor: string
  operation: string
  input: unknown
}

export type Outcome<T> =
  | { status: "created", value: T }
  | { status: "replayed", value: T }
```

```ts
const result = await executeOnce(
  db,
  {
    id: requestId,
    actor: userOwner(user.id),
    operation: "picture.create",
    input: { prompt, size },
  },
  async (tx) => {
    const picture = await createPicture(tx, { prompt, size })

    await spend(tx, {
      id: picture.id,
      owner: userOwner(user.id),
      kind: "picture",
      amount: 1,
    })

    await later(tx, "draw", { id: picture.id })
    return { id: picture.id }
  },
)
```

The minimal persistent record is approximately this.

```sql
create table commands (
  actor text not null,
  operation text not null,
  request_id uuid not null,
  input_digest text not null,
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (actor, operation, request_id)
);
```

The transaction establishes the receipt before the business changes. A competing call waits on the unique key. Matching input returns the recorded result. Different input under the same key returns a conflict.

Store a result reference wherever possible. Avoid copying personal data into the ledger.

Use this selectively. A Boolean lookup, an ordinary update to a known value, and a rate-limit counter need no such machinery.

For credits, the receipt must survive refunds. The allocation records that explain where credits came from are a separate concern.

There is already a useful precedent in your own repository. The agent service hashes the significant parts of a task request and rejects conflicting reuse of the ID. `D.f/tasks/store.server.ts:43–75`.

A particularly relevant external implementation is `F/milind-soni-openmausbot/server/workflows/store.ts:6–12,32–52`. Its command identity includes actor and tenant, it records a digest, and it distinguishes pending work from a completed result.

### Cost

Medium. One optional table, a transaction helper, changes to the financial and booking APIs, and a migration for existing adopters.

The migration is the expensive part. Existing spending histories cannot necessarily be converted into complete command histories.

### Proof

Use two PostgreSQL connections and deterministic barriers.

1. Submit the same command concurrently 50 times.
2. Assert one business change, one charge, one job, one history entry and one result.
3. Resend it after the response is lost.
4. Resend the ID with changed input.
5. Interrupt it after charging and before scheduling.
6. Refund it and retry the original request.
7. Repeat after retention cleanup.

The proof is the state of all affected tables, including the absence of accidental additional work.

### What speaks against it

Receipts add storage, cleanup decisions and a new convention to learn. Poorly designed global idempotency infrastructure becomes another framework.

That is why I would begin with bookings, credit operations and valuable external actions. Make the pattern earn each additional use.

---

## 2. Treat ownership, authorization and account deletion as one design problem

### The problem

`user:…`, `team:…` and `code:…` are good ways of naming owners. They establish no authority to act on those owners' behalf.

`me` accepts arbitrary additional strings. The caller must establish membership itself. `R/access:146–147`.

The team recipe contains both a safe example, where authorization is part of the update, and weaker examples, where membership is checked before a separate insert. `R/teams:109–158`.

Other combinations reveal the consequences.

- Suspension invalidates sessions, while the public API continues to accept the person's API keys. `R/staff:91–101,120–139`, `R/public-api:87–128`.
- A team can lose its final owner through account deletion. The guide tells the adopter to connect the check, but the installed code leaves it to them. `R/teams:52–62,179–198`, `T/src/server/auth.server.ts:9–22`, `N/src/server/auth.server.ts:10–19`.
- Any authorized agent-service caller with `work` can request an installed agent by name. The incident flow can access any configured operations host. `D/src/app.ts:93–96,170–178,231–237`, `D/agents/incident/flow.ts:18–27`, `D.f/apps/app.server.ts:40–65`.

The last combination matters especially because the operations recipe explicitly recommends one service serving multiple applications. `R/ops:12–17`.

### The design

Keep the owner strings as the database representation.

Require trusted code to construct the actor.

```ts
type Actor =
  | { kind: "user", userId: string }
  | { kind: "key", userId: string, keyId: string }
  | { kind: "service", caller: string }

type Owner =
  | `user:${string}`
  | `team:${string}`
  | `code:${string}`
  | "everyone"
```

Give each feature a small set of authorized entry points.

```ts
createProject(db, actor, { teamId, name })

renameProject(db, actor, {
  teamId,
  projectId,
  name,
})

joinTeam(db, actor, { invitationId })

readHistory(db, actor, { subject })
```

For sensitive actions, establish current authority inside the transaction. Reuse an SQL predicate, or lock the membership and relevant account rows when removal and creation must be ordered.

Do not turn this into a universal policy language.

For account deletion, use the same explicit registration approach as jobs and watches.

```ts
export const beforeAccountDeletion = [
  checkTeamOwnership,
  checkOutstandingLoans,
]

export const afterAccountDeletion = [
  removeStoredFiles,
  cancelSubscriptions,
  removeRemoteIdentities,
]
```

Checks and local changes should share the deletion transaction wherever the authentication adapter permits it. Remote work should be recorded durably before local identity disappears.

For the agent service, add explicit restrictions to callers.

```ts
type CallerPolicy = {
  may: readonly Right[]
  agents: readonly string[]
  operationsHost?: string
  dollarsPerDay: number
}
```

The application caller's configuration establishes which operations host it may manage. A model or incoming task should never select that authority.

If the service is intentionally a single trust domain, say so prominently and start with separate deployments for unrelated clients.

### Cost

Medium. This touches several entry points and requires a small amount of integration code per feature. Some existing function signatures change.

### Proof

Build a reusable authorization test suite around two users, two teams, two application keys and one staff account.

Run it through pages, API keys, background tasks, tools and agent-service requests. Include suspension, revoked membership, simultaneous deletion and key rotation.

The expected outcome is that every path loses authority at the documented boundary.

### What speaks against it

An actor parameter on every function would obscure simple code. SQL helpers, private database functions and value transformations do not all need it.

Put the actor on the public mutation and sensitive read boundary. Keep private helpers ordinary.

---

## 3. Give external work an honest failure model

### The problem

You have already implemented several parts of a durable-work system.

The job queue has an attempt counter, delayed retry, `SKIP LOCKED` and conditional completion. The agent engine has leases, recorded calls, approvals, retries and an unknown outcome. `R/jobs:104–158`, `E/runs/store.server.ts:17–54,72–85`, `E/runs/operate.server.ts:69–120`.

The failure semantics differ between them and sometimes contradict their own descriptions.

Three examples are particularly important.

**Mail.** Jobs retry for three days. The HTTP mail provider remembers an idempotency key for 24 hours. The recipe acknowledges this at the top, then the implementation comment promises that the same job never sends twice. `R/jobs:7–10,94–101,190–191`, `S/src/server/mail.server.ts:9,28–35`. The current [Resend documentation](https://resend.com/docs/dashboard/emails/idempotency-keys) confirms the 24-hour window.

**Operations.** `retryJobs` makes failed jobs immediately runnable, including a retry currently being executed by another worker. It can extend the deadline for valuable external actions without examining their kind. `R/ops:68–89`.

**Agent flows.** An interrupted non-repeatable step can require a decision, which is sensible. An exception after the remote system accepted an operation is recorded as `failed`. A subsequent continuation can repeat it. `D.f/flows/run.server.ts:250–275,359–363,385–407`.

### The design

Use four explicit outcomes for valuable external operations.

```ts
type EffectState =
  | "pending"
  | "running"
  | "confirmed"
  | "unknown"
```

An unambiguous rejection can move to a separately recorded failed state. A timeout after sending an operation generally cannot.

For jobs, retain the current table and add a distinction between the time to try again and a live worker's lease.

```ts
interface JobOptions {
  at?: Date
  retryUntil?: Date
  dedupeKey?: string
  repeat: "safe" | "provider-key" | "reconcile"
}
```

```ts
await later(tx, "refundPurchase", {
  purchaseId,
  refundId,
}, {
  dedupeKey: refundId,
  repeat: "reconcile",
})
```

Each valuable handler states how it finds out whether an earlier attempt succeeded.

- A booking email can tolerate a clearly documented duplicate.
- A refund should be reconciled with the provider before another uncertain attempt.
- An irreversible agent action should stop for review when its outcome cannot be established.
- An ordinary local update can use a unique key and transaction.

For AI costs, an uncertain provider response should carry a conservative estimated cost until a report or reconciliation corrects it.

For the Vercel agent scheduler, change the unconditional continuation to a demand-driven one immediately. See the first fault in the table below.

### Cost

Medium for the job queue. Medium to high for flows and money reconciliation.

Do not rewrite the durable engine first. Start by making the four outcomes observable and testing them around a single real effect.

### Proof

A fake provider accepts a request, persists the effect and then drops the response. Kill the worker at each point before and after the network call. Advance the clock beyond the provider's idempotency window.

Assert either one external effect or a visible unresolved operation requiring a decision.

This is a stronger test than counting successful handler returns.

I would also borrow the stale-worker tests from `F/timgit-pg-boss/test/attemptFenceTest.ts:10–32` and the replay-safety decision from `F/earendil-works-pi/packages/durable/src/harness/tool.ts:278–288`.

### What speaks against it

Most small products can tolerate occasional repeated email. Making every job a workflow would be disproportionate.

Keep the simplest implementation for notifications. Require stronger semantics when a duplicate spends money, transfers ownership or changes something outside the application user's control.

---

## 4. Add provenance, upgrade comparison and recoverable installation

### The problem

The installation mechanism is clever and economical. Its most consequential omission is what happens after installation.

The copy records the template version and a short commit. Adding recipes records the template version against the recipe name. `scripts/new.ts:98–105`, `S/scripts/add.ts:206–211`.

That is enough to locate a historical release under favorable circumstances. It does not establish exactly which files, fragments, optional integrations or migration bodies were installed.

The December 30 release demonstrates the real cost. It describes two cases where payment arrived and access did not. The remedy is to copy selected functions and words by hand. `wiki/releases.md:32–43`.

There is also a current installation problem. Missing insertion anchors are accumulated in `byHand`. The installer can write files, install dependencies, generate migrations and build before reporting the unresolved edits and exiting unsuccessfully. `S/scripts/add.ts:135–143,196–230`.

The claim that a conflict leaves everything untouched needs qualification. `docs/building-blocks.md:97–105`.

### The design

Keep the local command. Keep the readable recipe documents.

Give every installation a precise local receipt.

```json
{
  "recipe": "booking",
  "revision": 4,
  "sourceCommit": "full-source-commit",
  "variant": {
    "framework": "tanstack",
    "languages": ["en", "hu"]
  },
  "files": [
    {
      "path": "src/features/booking/store.server.ts",
      "baseHash": "..."
    }
  ],
  "migrations": [
    {
      "id": "holds.one_at_a_time.v1",
      "hash": "..."
    }
  ]
}
```

A revision changes when the installed behavior or contract changes. The marketing release number and the block revision can evolve independently.

Provide three commands before attempting an automatic updater.

```sh
bun run add booking --plan
bun run blocks status
bun run blocks diff booking --from ../new-template
```

The comparison should identify these cases.

| Original | Project | New version | Action |
|---|---|---|---|
| Same | Same | Changed | Clean improvement |
| Same | Changed | Same | Local customization |
| Same | Changed | Changed | Three-way comparison |
| Unknown | Present | Changed | Manual adoption required |
| Installed | Missing | Changed | Respect the deletion |
| Old SQL | Changed upstream | Applied | Require a new migration |

A developer needs access to the original content for a proper three-way comparison. A hash alone cannot reconstruct it. Keep immutable source snapshots per published revision, or make them retrievable from the recorded full commit. Offer a completely offline path using a second local checkout.

For installation, preflight all paths, anchors, JSON conflicts, dependencies and migration identities. Generate the proposed result in an isolated temporary copy before applying its changes. Record the install receipt only after verification.

A failed post-processing command must leave a resumable state.

### Cost

Medium for provenance and read-only comparison. High for automatic merging of arbitrary projects.

I would deliver the former and defer the latter.

### Proof

Take an old released copy, customize a booking field and an email, and then apply a genuine upstream correction.

A passing demonstration shows the original code, the local edit, the upstream correction, the new migration if needed and a passing regression test. The developer's changes remain intact.

Interrupt installation after each subprocess and verify that repeating the command repairs the installation or reports precisely what remains.

### What speaks against it

Maintaining historical sources and compatibility information imposes work on every release.

But you have already taken responsibility for publishing payment and security corrections. A way to identify affected copies is the cheapest responsible extension of that work.

---

## 5. Make the release gate test the actual promises, including composition and interface states

### The problem

The repository has many checks. The selection of those checks matters more than adding more tests.

`docs/blocks.md:74` offers recipes in four templates.

The automated recipe installation branch of `scripts/gate.ts:55–68` selects templates whose shared sets include `fullstack`. The automated installation planning tests use that same selection. `scripts/add.test.ts:24–28`.

The catalog gives this set to the two templates numbered 5. The chat and agent templates receive `accounts`, `ai` and optionally `engine`. `templates.json:226–238,273–284,307–319,342–355`.

This produces a concrete failure. The uploads recipe wants to create `src/features/files/store.server.ts`. Both AI templates already have a different file at that path. `R/uploads:41–45`, `I/files/store.server.ts:1–15`.

I compared the 285 labeled recipe fragments against the existing target files and anchors in memory. This was the direct whole-file collision I found. It requires no hypothetical customer modification.

There is a second gap. The real PostgreSQL image test scans `templates/<id>/src/**/race.test.ts`. Installed recipe race tests live inside generated projects. `scripts/images.ts:42–57`, `scripts/recipes.ts:10–14`, `R/holds:359–366`, `R/selling:3032–3055`.

The gate does not, by itself, establish the advertised race coverage.

### The design

Give every block explicit compatibility and a compact promise list.

```ts
{
  id: "booking",
  targets: ["tanstack", "next", "chat", "agents"],
  needs: ["holds", "jobs", "limits", "staff"],
  promises: [
    "one-resource-one-time",
    "retry-same-result",
    "pending-expires",
    "guest-can-change-only-own-booking"
  ]
}
```

Use the declared information to select tests. Verify it against imports and discovered files, so it cannot silently drift.

Run these groups.

| Group | Proof |
|---|---|
| Installation | Each advertised block and target, independently |
| Composition | All compatible blocks, plus selected combinations with shared responsibilities |
| Database | Generated migration chain and deterministic concurrency tests against PostgreSQL |
| Upgrade | Previous release with representative data and local edits |
| Interface | Both languages, dark/light, keyboard, slow network, expired state, duplicates, and no scripts where promised |
| Deployment | One smoke test for every advertised production host capability |

Keep this local if that is the operating decision. The architecture does not require hosted CI.

### Cost

Medium. More execution time, fixtures and someone responsible for the compatibility matrix.

Reduce the cost by running cheap structural checks across all combinations and expensive tests against affected boundaries. Do not generate the power set of 40 blocks.

### Proof

Introduce deliberate defects into fixtures.

- Remove an owner predicate.
- Remove the booking exclusion constraint.
- Rename an insertion anchor.
- Install uploads in an AI template.
- Ignore a duplicate spending result.
- Leave a scheduler idle.
- Replay a previous release's pending job.

The release check must fail for each deliberately broken promise.

The Astro template already contains the right model for this work. `W/scripts/fixtures.ts:1–14`, `W/scripts/verify.ts:5–11`, `docs/architecture-final.md:109–118`.

### What speaks against it

A large mandatory matrix would make a small repository unpleasant to maintain.

The solution is to test meaningful boundaries and publish the exact combinations that passed. A smaller supported matrix is preferable to a universal compatibility claim.

---

# Answers to the ten questions

## 1. Does the concept hold?

### Who it is really for

I see four particularly good customers.

| Customer | Why this architecture fits |
|---|---|
| A developer building several products | Repeated work becomes a known starting point, with the freedom to diverge immediately. |
| An agency maintaining client-owned sites | Each client can receive a standalone repository, lockfile, deployment and documented operating instructions. |
| A small product team with a competent technical owner | It can inspect and change the entire feature without waiting for a vendor or maintaining a fork of a large framework. |
| A coding agent working under human technical supervision | Local examples, explicit constraints and executable tests reduce the effort needed to discover the intended design. |

The less suitable customers are people who expect centrally managed upgrades, organizations needing independently certified components, and teams without the ability to maintain backend code after copying it.

The key question for a prospective adopter is whether they want to **own the implementation and its future obligations**. A copy transfers both.

### What you do better

The distinctive product is the combination of five things.

1. A working implementation.
2. A description of its failure cases.
3. A test demonstrating its important properties.
4. A natural place to extend it.
5. A way to run and deploy it independently.

`docs/blocks.md:7–16,119–128` defines that bargain explicitly.

Component registries principally distribute source and presentation behavior. Full application starters supply more integration but choose more product details. Managed backends assume more operational responsibility while introducing a runtime or service commitment.

The potential advantage here is the ability to take a booking engine, an email queue and a staff interface without adopting the owner's entire idea of a booking product.

Protect that advantage.

### Where the concept overreaches

The claim that initial business logic is generally the same is true within a deliberately narrow application boundary.

For example, the supplied booking implementation makes decisions about time zones, manual acceptance, fraud handling, guest identity, reminder policy and staff visibility. `R/booking:3–14,39–43,295–349`.

Those are reasonable decisions for a first implementation. They become wrong surprisingly quickly for medical appointments, paid classes, equipment handovers, regulated bookings or pooled resources.

Similarly, the payment recipe makes decisions about guests, gifts, withdrawals, grace periods, disputes and credit treatment. `R/selling:29–41,58–65`.

I would describe these as **explicit product defaults**. Make them easy to identify and replace. A rule about when two reservations overlap belongs in the reusable core. A rule about how long a particular business waits for staff approval belongs to the feature's policy.

### The year-old copy

Here is the likely progression.

| Time | What happens |
|---|---|
| Day one | The developer gets a clean application with known examples and tests. |
| Month one | They add a block and customize names, fields, roles and pages. |
| Month three | Their database contains data whose meaning depends on those modifications. |
| Month six | Upstream improves an authorization rule or changes a provider integration. |
| Month twelve | Updating the dependencies is possible independently, while applying the behavioral correction requires understanding two diverging implementations. |

The current design acknowledges this. `docs/blocks.md:61–70`, `wiki/decisions.md:238–248`.

I disagree with the last conclusion in that decision record that frequent updates would necessarily mean turning blocks into packages.

There is an intermediate position.

**Keep copied implementation. Maintain versioned contracts, correction notices, regression tests and upgrade comparisons.**

For older copies, publish an advisory containing the applicable recipe revisions, risk, changed behavior, a failing regression test, minimum correction, migration implications and how to verify the result.

Do this even if the implementation remains entirely customer-owned.

---

## 2. Are the modules cut at the right places?

### The present decomposition

I would keep most of the names and boundaries. I would change the distribution of responsibility.

| Block | Judgment | Recommended boundary and reason |
|---|---|---|
| `access` | Too many responsibilities in one implementation | Keep one installation initially, separate grants, credit allocations, transfers and command receipts internally. `R/access:72–125,167–223,267–352`. |
| `agents` | Too incomplete for its description | Install the actual route as an optional variant and make the required identity integration explicit. The route currently appears as an unlabelled example. `R/agents:163–181,210–224`. |
| `agreed` | Right size | Keep the exact accepted words and append-only history. Require an intentional confirmation for newsletter consent. `R/agreed:5–11,63–77`. |
| `ai` | Right size for one answer | Preserve the small boundary. Add retry identity, complete first-call failure handling and an optional cost ceiling. `R/ai:62–88`. |
| `booking` | Right feature, oversized implementation | Separate availability, booking commands, approval policy, communications and framework routes inside the feature. `R/booking:117–147,243–260,295–483,582–657,1225–1269`. |
| `faults` | Conflates detection and disclosure | Retain aggregation. Separate confidential diagnostics from what may be sent to a person or model. `R/faults:74–105,178–186,201–215`. |
| `forms` | Strong reusable feature with a specific trust model | Keep one shared staff inbox only for sites operated by the same trusted organization. `R/forms:32–38,155–172,235–248`. |
| `history` | Right size, weak API boundary | Keep a support history. Add authorized readers and explicit retention prerequisites. `R/history:30–40,51–88`. |
| `holds` | Correct underlying primitive | Preserve exclusion in PostgreSQL. Separate resource capacity configuration from requests for units, and establish holder ownership. `R/holds:65–102,111–177`. |
| `jobs` | Too much operational responsibility | Keep enqueue, claim, finish and retry together. Separate periodic work, retention, notification and host scheduling into small files with their own tests. `R/jobs:84–158,197–271,294–352`. |
| `limits` | Right size | Retain the fixed-window counter with its stated limitations. Add consistent key construction and trusted proxy configuration. `R/limits:21–25,59–87`. |
| `lists` | Example in the wrong layer | The current implementation is a team projects list. Place it beside that example and extract only the cursor and export helpers when another real list needs them. `R/lists:36–71`. |
| `notices` | Right size | Retain user-facing notifications. Tighten reading and acknowledgement semantics. Delivery preferences belong beside it. `R/notices:75–98`. |
| `ops` | Privileged optional feature | Keep separate from ordinary monitoring. Restrict its repairs and callers more severely than the current example. `R/ops:5–17,68–95,163–175`. |
| `profile` | Incomplete integration | Complete the two forms, localized email, authentication registration and rate-limit configuration, or label it explicitly as an implementation guide. `R/profile:18–28,49–61,154–160`. |
| `public-api` | Contains two useful pieces | Separate API key management from the project endpoint example. Add scopes when two permissions actually differ. `R/public-api:69–128`. |
| `selling` | Too large for one mental model | Preserve one user command, separate checkout, provider facts, entitlements, reconciliation, refunds and public pages internally. `R/selling:255–319,392–493,532–787,887–1022`. |
| `smtp` | Appropriate adapter | Keep it behind the existing `sendMail` contract. Make delivery guarantees explicit. `R/smtp:5–8,19–28`. |
| `staff` | Appropriate starting point | Centralize suspension effects and make active-account checks available to API keys and durable work. `R/staff:65–101,120–139`. |
| `teams` | Missing core lifecycle operations | Add safe leave, remove, transfer ownership and invitation cleanup. Keep projects as a removable example. `R/teams:20–32,52–83,152–198`. |
| `uploads` | A signing helper sold as a feature name | Call the current capability `signed-uploads`, or add a minimal owned-file lifecycle. `R/uploads:20–31,53–104`. |
| `watch` | Right concept | Keep invariant checks separate from fault collection. Improve scheduling, completion fencing and reporting failure isolation. `R/watch:82–128`. |
| `webhooks` | Two boundaries worth distinguishing | Keep signature verification provider-specific. Make the transactional inbox reusable and namespaced. `R/webhooks:34–51,62–86`. |

The distinction between installation size and code organization matters. Selling has approximately 3,200 lines including its tests and adapters. Booking has more than 2,300. They can still be convenient single installations.

Splitting them into dozens of separately selectable packages would make installation harder without addressing the real maintenance problems.

### Is one shared transaction the right connector?

Yes. For applications of this size it is the best default in the repository.

There is no need for a message broker, distributed transactions or a general event bus to create an order, assign a right, record history and schedule work in one database.

Your forms implementation is a particularly useful model. It persists the message and queues a job containing its ID in the same transaction. The handler reads the authoritative row later. `R/forms:214–228,305–320`.

The order of responsibility should be explicit.

```text
HTTP request or tool
        ↓
Authenticated actor and validated input
        ↓
Feature command
        ↓
One database transaction
  ├─ authorization at the point of change
  ├─ business state
  ├─ receipt
  ├─ history where required
  └─ deferred work
        ↓
Commit
        ↓
Optional immediate wake-up
```

The important constraint is that no network effect should be required to complete that database transaction.

### Where it breaks at 40 blocks

The problem will arise primarily in shared editing surfaces.

- `src/server/schema.ts`
- `jobs.ts`, `keep.ts`, `rounds.ts`, `watches.ts` and `repairs.ts`
- authentication options
- common language files
- deployment configuration
- global route names
- global table names
- settings names

Those surfaces are visible in `S/scripts/add.ts:12–20,151–191`.

One concrete collision already exists outside table names. The ordinary agents recipe and privileged operations recipe both expect `AGENT_URL` and `AGENT_KEY`, despite recommending different rights for the caller. `R/agents:6,16,166–181`, `R/ops:16–17,43,191–199`.

At 40 blocks, maintain a generated inventory of these shared resources. Fail when two blocks claim the same name with incompatible meanings.

Make registry entries deterministic by sorting and regenerating the owned section. Keep manually written application code outside it.

### Where it breaks with two teams

Suppose one team owns booking and the other owns selling.

They can collaborate well if booking owns reservations, selling owns purchases, and access owns grants. They will struggle if each team modifies the others' tables directly or changes the shape of pending jobs.

Establish four rules.

1. Every table has one feature responsible for writes to it.
2. Cross-feature reads use an exported query or a named SQL predicate.
3. Every durable payload has a version that survives at least the documented deployment overlap.
4. The project owns integration decisions between optional features.

Today, booking reads the internals of claims to infer what staff have closed, and selling directly interprets credits for withdrawal and invariant checks. `R/booking:413–435`, `R/selling:745–755,990–1022`.

These are places to introduce narrowly named queries such as `closuresFor`, `consumptionForSource` and `currentGrantsFrom`. They earn their existence by protecting a real boundary.

### When a block becomes a service

Extract when there is an actual reason.

- Several independently deployed applications require the same authority.
- The work needs a different security boundary.
- It must remain available while the application is being deployed.
- It has meaningfully different scaling needs.
- A separate organization owns its data and operation.

That makes the agent service and a shared forms service plausible early extractions. `docs/building-blocks.md:70–76,87–93`, `docs/ai-in-existing-projects.md:15–37`.

When extracting, replace the shared transaction deliberately.

```text
Local transaction
    └─ order + durable outbound request

Remote transaction
    └─ deduplicated request + remote business change

Local reconciliation
    └─ confirmation, retry or intervention
```

Give the remote service its own data, a stable command ID, versioned request and response schemas, and a status lookup.

Accept that an operation can remain pending.

Medusa's explicit links and compensating workflow steps are instructive here, especially `F/medusajs-medusa/packages/core/core-flows/src/product/steps/create-variant-pricing-link.ts:37–69`. Adopt the compensation idea at a real service boundary. Ordinary PostgreSQL rollback remains the better answer inside the application.

---

## 3. How good are the block APIs?

### The database-first convention should stay

It is simple, readable and effective. `docs/blocks.md:35–38`.

The weakness is that the type generally accepts a database and a transaction interchangeably. A function documented as needing the caller's transaction can accidentally receive the top-level connection.

For example, `later(tx: Db, ...)` and `note(tx: Db, ...)` express the requirement only through the parameter name and comments. `R/jobs:93–101`, `R/history:71–73`.

I would introduce a transaction type for the operations where it truly matters, using the existing database driver's transaction type.

```ts
export type Tx =
  Parameters<Parameters<Db["transaction"]>[0]>[0]
```

Check the exact inferred types against both supported drivers before adopting that declaration.

Then distinguish an operation that manages its own transaction from work that must be included in another one.

```ts
book(db, actor, command)
bookIn(tx, actor, command)

enqueue(tx, job)
note(tx, event)
```

There is no need to expose both variants for every function.

### Names and argument order

Short verbs work well inside a feature folder. Across 40 blocks, names such as `open`, `look`, `take`, `end`, `pass`, `hold`, `left`, `ask` and `answer` become harder to find and easier to misuse.

Use names that carry the important distinction.

| Current API | Problem | Proposed public API |
|---|---|---|
| `give(db, source, owner, gives)` | Three separate concepts and grant replacement behavior | `setGrant(db, { source, owner, rights, credits, startsAt, endsAt })` |
| `end(db, source, why, { undo })` | A Boolean changes historical meaning | `revokeGrant(db, { source, reason, mode: "fromNow" \| "retroactive" })` |
| `spend(db, id, owner, kind, amount, then?)` | Positional strings, ignored Boolean, hidden transaction callback | `consumeCredits(tx, { requestId, owner, kind, amount })` |
| `giveBack(db, id, amount)` | Repeating a partial adjustment changes the result | `refundCredits(tx, { consumptionId, refundId, amount })` |
| `hold(db, holder, needs, period)` | Resource capacity, holder identity and period are conflated | `replaceClaims(tx, { holder, requests, startsAt, endsAt, expiresAt })` |
| `book(db, name, guest, more)` | Customer request ID becomes internal booking identity | `createBooking(db, { requestId, offer, guest, startsAt, locale })` |
| `decide(db, staffId, to)` | Cannot verify what the staff member actually saw | `decideBooking(db, actor, { bookingId, expectedVersion, action })` |
| `buy(db, buyer, wanted)` | Retry and checkout identity are implicit | `beginCheckout(db, actor, { requestId, product, price, promotion })` |
| `look(db, number)` | Meaning is difficult to discover | `refreshPurchase(db, { purchaseId })` |
| `once(db, id, work)` | Namespace and retention are implicit | `receiveEvent(db, { provider, account, eventId }, work)` |
| `allow(db, key, options)` | A predicate-looking function performs a write | `takeAttempt(db, { scope, subject, maximum, windowSeconds })` |
| `answerProjects(request, db)` | Reverses the convention used elsewhere | `answerProjects(request, { db, authenticate })` |

The original implementations are at `R/access:167,210,267–305`, `R/holds:135`, `R/booking:320,461`, `R/selling:590,672`, `R/webhooks:47`, `R/limits:59`, `R/public-api:113`.

The proposed signatures are illustrative. I would begin by changing the risky ones and leave short, well-understood local names alone.

### Errors

There are currently several conventions.

- `Expected("credits")` for unavailable credits.
- `false` for an already spent ID.
- `null` for a refused team operation.
- `false` for a project that cannot be renamed.
- `Expected("failed")` for unauthorized booking decisions.
- English error strings in the public API.
- HTTP status and problem codes in the AI recipe.

See `R/access:265–285`, `R/teams:127–158`, `R/booking:461–468`, `R/public-api:109–128`, `R/ai:62–87`.

I would use one convention at each boundary.

| Boundary | Convention |
|---|---|
| Query | `undefined` for no visible resource |
| Boolean question | `boolean`, without mutations |
| Mutation | A successful value or a typed business error |
| Repeatable mutation | A value plus whether it was replayed |
| HTTP | Stable machine-readable code and appropriate status |
| Unexpected failure | Generic public error, internal diagnostic reference |

```ts
type Problem =
  | { code: "not_found" }
  | { code: "forbidden" }
  | { code: "conflict", currentVersion: number }
  | { code: "credits_exhausted", kind: string }
  | { code: "rate_limited", retryAfterSeconds: number }
```

Keep exceptions inside transactions when failure must roll back writes. A returned error object is dangerous if the transaction wrapper interprets a normal return as success.

I would also narrow `forVisitors`. It currently returns every non-`Error` value unchanged. `S/src/lib/expected.ts:10–12`. Recognize the framework redirect and expected business failures explicitly. Unexpected thrown objects should remain private.

### Typed durable data

This is one of the highest return-on-effort changes in the entire repository.

`later` constrains the job name but takes `data: unknown`. Several handlers recover a type through a cast. `R/jobs:84–101,185–194`, `R/selling:967–976`.

Give the job and its reader the same schema.

```ts
export const bookingReminder = {
  version: 1,
  data: z.object({
    id: z.uuid(),
    version: z.int(),
  }),

  async run(job: BookingReminderJob, db: Db) {
    // ...
  },
}
```

Derive the enqueue parameter from the registered schema. Validate again when reading durable data, because it may have been written by an older deployment.

When a payload changes incompatibly, keep the old reader until its work has drained.

### Monetary amounts, time and keys

The AI ledger's use of integer billionths of a dollar is a good precedent. `I/usage/tables.server.ts:5–6,29–34`.

Retain it with checked safe-integer bounds and explicit conversion at entry points.

Use consistent terminology across the repository.

- `requestId` for a caller's retry identity.
- `id` for a stored object's identifier.
- `source` for the origin of a grant.
- `actor` for the authenticated principal.
- `owner` for who owns something.
- `startsAt`, `endsAt`, `expiresAt`, `retryAt` and `leaseUntil` for distinct times.

The same word `until` currently carries several different meanings across `R/access:136–143`, `R/holds:89–90`, `R/booking:196–197`, `R/jobs:94–101` and `I/usage/tables.server.ts:73–75`.

---

## 4. How should installation, migrations and upgrades work?

### The Markdown format

I would keep Markdown.

Reading the reasons, the limitations, the extension instructions, the implementation and the tests together is particularly valuable for a developer working with an agent.

The fragile part is using loose text inference as the authoritative description of a software module.

The parser recognizes fences carrying `title`, `into` or `migration`, filters variants using paths and marked comments, and discovers dependencies from a regular expression over imports. `S/scripts/add.ts:34–50,79–81,106–129`.

The catalog separately derives names, routes, tables, functions and tests with additional regular expressions. `scripts/blocks.ts:23–43`.

There are several consequences.

- A valid import using single quotes can be invisible to the dependency parser.
- Dependencies established through registration or behavior need not appear as imports.
- A file that exists at a required path is treated as satisfying a dependency, regardless of its public API.
- The catalog uses TanStack routes to infer pages.
- A useful exported function in `profile.server.ts` does not match the catalog's preferred filenames.
- A missing insertion anchor can still be discovered after other changes have been prepared for writing.
- JSON merge preserves an existing incompatible scalar silently.

See `S/scripts/add.ts:55–81,121–127,135–177` and `scripts/blocks.ts:33–42`.

### A small format change

Give the document a small typed manifest.

```yaml
id: booking
revision: 4
targets:
  - tanstack
  - next
  - chat
  - agents
requires:
  - holds
  - jobs
  - limits
  - staff
owns:
  tables:
    - bookings
    - booking_closures
public:
  commands:
    - createBooking
    - changeBooking
    - decideBooking
  queries:
    - availableTimes
```

Do not require authors to repeat every file path or every test in this manifest. Keep deriving facts that can safely be derived.

Declare semantic dependencies and important boundaries. Compare them against executable imports and generated output.

For large recipes, seriously consider storing the implementation as ordinary typed files next to the recipe and generating its code sections for distribution. The current reverse extraction script already shows the cost of making Markdown the editing format for substantial code. `scripts/recipes.ts:16–32`.

That change becomes worthwhile when an author repeatedly has to install, format and copy a large implementation back into Markdown.

### Conflict behavior

The planning command should report these separately.

- Create a file.
- Reuse an identical file.
- Insert into an owned extension point.
- Add a compatible dependency.
- Reject an incompatible dependency.
- Generate a migration.
- Require a human decision.
- Record an installed revision.

Use explicit insertion markers for the small number of central extension points.

```ts
// blocks:auth-plugins:start
// blocks:auth-plugins:end
```

A marker is justified when several features repeatedly edit the same list. It is unnecessary in an ordinary customer-owned source file.

### Migrations

The current migration runner serializes deployment migrations with an advisory transaction lock. Keep that. `S/scripts/migrate.ts:11–18`.

The missing distinctions are significant.

**Migration identity.** Custom SQL is considered installed when any migration filename ends with the expected suffix. `S/scripts/add.ts:192–194`. The test deliberately accepts an empty file with that suffix. `scripts/add.test.ts:41–47`.

This is a check for a name, not a check for a database invariant.

The `one_at_a_time` exclusion constraint is one of the most important parts of booking. It cannot be represented in the existing Drizzle schema declaration. `R/holds:73–102`.

Verify it against the migrated database's system catalog and attempt an invalid insertion.

**Upgrade compatibility.** The current schema drift test compares today's Drizzle declarations with the newest snapshot. `S/src/server/migrations.test.ts:6–15`.

Add a second test.

1. Create a database from the previous release.
2. Insert representative user, payment, job and booking data.
3. Apply the new migrations.
4. Execute the old and new application readers during the supported overlap.
5. Verify the business properties and actual constraints.

**Locking.** The PostgreSQL runner wraps migrations in a transaction without setting a lock timeout. PostgreSQL generally requires an exclusive lock for adding table constraints. That is inexpensive on a fresh table and potentially disruptive on populated tables. See [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html).

Set an explicit deployment lock timeout and mark migrations requiring a maintenance window. Use expand, backfill, switch readers, then remove old structures. Ordinary concurrent index creation needs a path outside the transaction wrapper where appropriate. [PostgreSQL CREATE INDEX](https://www.postgresql.org/docs/17/sql-createindex.html).

### Removing a block

Before production, reverting the isolated installation commit is a reasonable answer. The current recipe skill recommends this. `S/recipes/SKILL.md:40–46`.

After production, removal should produce a plan showing:

1. Dependent features.
2. Active jobs, subscriptions, grants and external resources.
3. Which routes and registrations disappear.
4. Data that must be exported, retained, anonymized or deleted.
5. The later migration that removes the unused tables.

Do not provide an automatic command that silently drops data.

A read-only `blocks remove booking --plan` would already prevent mistakes.

### Comparison with shadcn, Rails and Django

The shadcn snapshot has a typed registry structure for source files, dependencies, target paths, style information and related components. Its CLI includes a useful diff-oriented installation path. `F/shadcn-ui-ui/packages/registry/src/registry/schema.ts:120–131,184–212`, `F/shadcn-ui-ui/packages/shadcn/src/commands/add.ts:65–87,305–321`.

Its file updater also makes overwrite decisions. `F/shadcn-ui-ui/packages/registry/src/updaters/update-files.ts:226–245`.

I would borrow the structured description, preview and explicit conflict decisions. Your installation requires additional concepts for database history, background registrations and deployment.

Two older ecosystems provide better migration precedents.

- [Rails engines](https://guides.rubyonrails.org/engines.html#running-migrations) distinguish migration distribution from application-owned migration history.
- [Django migrations](https://docs.djangoproject.com/en/stable/topics/migrations/) establish dependencies between migrations belonging to different applications.

Neither requires you to adopt their runtime model. The useful lesson is that an installed database change has its own identity and history.

---

## 5. Which primitives are actually missing?

The most important missing capability is **the lifecycle of a feature after its first successful use**.

You already have primitives that create accounts, teams, grants, tasks, bookings, jobs and purchases.

The incomplete side includes changing ownership, revoking access, repairing uncertain work, deleting an account safely, reconciling external state and bringing a correction into an old copy.

I would prioritize those before expanding the product catalog.

Three existing examples show why.

- Teams have creation and joining, but no complete owner-transfer or departure workflow. `R/teams:20–31`.
- Uploads have signing, with ownership persistence and deletion left to the adopter. `R/uploads:20–31`.
- Jobs can be attempted again, but the privileged repair cannot distinguish an uncertain valuable operation from an ordinary failed notification. `R/ops:68–89`.

The ranked list with boundaries, tables and proposed functions is below the fault register.

---

## 6. What is missing on the interface side?

### The current foundation

The shared design system has semantic light and dark colors, accent colors, state colors, focus, typography and layout values. `shared/DESIGN.md:4–93`.

The shared CSS supplies common presentation and controls. `shared/kit.css:38,68–109,141`.

`Field` connects labels, controls and errors using generated IDs, `aria-invalid` and `aria-describedby`. `S/src/lib/Field.tsx:9–21`.

These are useful constraints to retain.

The generated catalog, however, lists just three blocks with installed pages. Booking, forms and selling. `docs/blocks.md:78–109`.

Several other recipes contain enough business logic to require a carefully designed interface, while leaving its entirety to the next developer.

### What shadcn makes easy that this collection does not yet make easy

A component registry makes a visible result available quickly and exposes its code in a predictable place.

Your equivalent should allow a developer to say:

```sh
bun run add teams --with-pages
bun run add staff --with-pages
bun run add notices --with-bell
```

Adding the interface should include the useful states, localized words, accessibility wiring and appropriate browser tests.

I would organize this in three sizes.

#### A. Small reusable interaction components

| Component | Behavior it should own |
|---|---|
| `SubmitButton` | Pending state, repeated clicks, keyboard activation, disabled explanation |
| `FormProblems` | Error summary, focus to the first invalid field, server errors |
| `ConfirmAction` | Explicit subject, consequence, cancel, busy state, failure recovery |
| `EmptyState` | Difference between no data, no matches and insufficient access |
| `Status` | Consistent announcement of success, failure and pending work |
| `CopyValue` | One-time secret display, copy confirmation and fallback |
| `Pager` | Cursor navigation, focus restoration, older and newer results |
| `Money` | Currency, minor units, locale and unknown price |
| `DateTime` | Exact time, local zone, source zone and accessible representation |
| `FilePicker` | Validation, progress, cancellation and retry |
| `JobStatus` | Queued, running, delayed, failed and uncertain states |

Start by extracting a component when two current features are implementing the same behavior.

Continue using native controls where possible. Avoid a dependency on React for templates 0–2.

#### B. Complete feature fragments

The most useful additions would be:

- Team switcher and invitation acceptance.
- Member list, removal and ownership transfer.
- Account profile and verified email change.
- Staff lookup, suspension and restoration.
- API key management with one-time secret display.
- Credits remaining and a grant explanation.
- History timeline.
- Notice bell and read-state management.
- Approval cards which show the precise action.
- File list with pending and failed uploads.

These should be removable, visible source files with a small server connection for each supported framework.

#### C. Page-level state contracts

A feature must specify how its interface behaves when reality changes between page load and submission.

For an invitation, the necessary states include:

```text
Loading
Valid
Expired
Already joined
Wrong signed-in account
Email unverified
Invitation revoked
Team deleted
Submitting
Accepted
Network result unknown
```

For booking:

```text
Selecting
Time no longer available
Request received
Waiting for approval
Approval expired
Moved since this page was opened
Cancelled
Submitted but response lost
```

The current booking interface illustrates why this matters. Changing the visible day does not clear a radio button selected on a previously visible day. `R/booking:763–810,1149–1159`.

A collection of attractive inputs would not fix that. An interaction test would.

### Design tokens to add

Avoid expanding the token list in advance of a need.

I would add only the values required repeatedly by the new components.

- Foreground and surface pairs for informative, warning, success and destructive messages.
- Focus ring width, separation and color.
- Disabled-control colors that preserve legibility.
- Control and row density.
- Overlay and dialog layers, if dialogs are introduced.
- Motion durations for controls and a reduced-motion equivalent.
- A consistent width for reading forms and transactional content.

The existing token generation and contrast checks should enforce these additions. `shared/scripts/tokens.ts:1–27`, `scripts/sync.ts:12–21`.

### Interface proof

Provide an internal state gallery generated from the same fixtures as the browser tests.

For each feature, developers and agents should be able to open the active, empty, expired, refused, offline and pending states without creating accounts at a provider.

Test at minimum:

- English and Hungarian.
- Light and dark themes.
- A narrow mobile viewport.
- Keyboard-only navigation.
- Long translated strings.
- Slow or missing JavaScript.
- Repeated submissions.
- Permission removal while the page is open.

Booking already contains a useful browser and accessibility testing foundation. `R/booking:2242–2359`.

I would make this **the next visible product investment** after correcting the high-risk backend issues.

---

## 7. Would I choose the same stack today?

Mostly, yes.

I would distinguish between a stack worth keeping and a particular version worth reviewing.

### The ten templates

| Template | Decision | Reason and cost of change |
|---|---|---|
| `0-single-html` | **Keep** | A real single-file artifact is useful for reports, prototypes and independent tools. Keep escaping and input normalization. `H/public/index.html:652–663,778–783`, `H/README.md:22–27`. Introducing a runtime would remove its defining advantage. |
| `1-vite-vanilla` | **Keep** | The four-line, presence-based custom element loader is a good boundary for a small website. `V/src/main.ts:1–4`. The maintenance cost of a new abstraction is greater than its benefit here. |
| `2-astro-vanilla` | **Keep, simplify adoption** | A separate content model, generated output, failure fixtures and byte budgets justify the larger build system. `W/scripts/budget.ts:1–40`, `W/scripts/fixtures.ts:1–14`, `docs/architecture-final.md:109–118`. Its main cost is learning and maintaining the extensive tooling. |
| `3-astro-react-islands` | **Keep** | The local shared store and selective hydration solve a real intermediate problem without requiring an entire application runtime. `L/src/features/plan/plan-store.ts:1–27`, `L/src/features/catalogue/ToolCard.astro:24`, `L/src/pages/tools/[id].astro:46`. |
| `4-react-spa` | **Keep** | An existing API is a valid reason for a separate client. Schema validation, timeouts and cancellation belong here. `P/src/lib/http.ts:41–76`, `P/src/lib/contract.test.ts:12–28`. Require a real provider contract test before an actual release. |
| `5-tanstack-start-fullstack` | **Keep as the primary full-stack choice** | It fits database-first functions and thin route adapters. `T/src/start.ts:13–51`, `T/src/server/db.server.ts:11–29`. The cost is greater responsibility for the integration with the build and deployment runtime. |
| `5-nextjs-fullstack` | **Keep as a supported alternative** | Next.js is justified by existing teams and hosts. Its nonce, cache and server action behavior require separate tests. `N/src/proxy.ts:8–46`, `N/src/features/account/change.server.ts:14–31`. Do not multiply this maintenance cost by adding a third full-stack framework. |
| `6-ai-chat` | **Keep separate** | Saved conversations, file search, sources and usage accounting justify a separate application. `C/src/features/chat/talk.server.ts:32–75`, `C/src/features/chat/answer.server.ts:17–22`. Keep the request-scoped recovery limit explicit. |
| `7-ai-agents` | **Keep, reduce the default surface** | Persistent approvals and work across requests justify the step. The factory, computer, memory, schedules and teams should be clearly optional profiles. `A/AGENTS.md:122–149,158–185`. |
| `8-agent-service` | **Keep as a separate application** | Independent deployment, caller identity, worker lifecycle and programmatic clients justify a service. `D/src/app.ts:93–154`, `D.f/runs/start.server.ts:22–124`. Restrict trust boundaries and make execution compatibility enforceable. |

### The ladder is becoming a decision tree

The current ordering is slightly misleading.

A website with an established backend can reach the SPA from any earlier choice. An existing site may add an agent service without adopting either AI application. Next.js and TanStack Start are alternatives at the same level.

The decision rules already recognize some of this. `skills/web-templates/SKILL.md:16–33`, `docs/ai-in-existing-projects.md:30–37`.

There is also an inconsistency. The main README says to take the first matching answer and presents saved chat before tool-using agents. The selection skill puts tool-using agents first. `README.md:15–23`, `skills/web-templates/SKILL.md:12–20`.

A product requiring both qualifies for both.

I would publish this decision structure.

```text
Does it need a build?
  No → 0
  Yes
    Few pages → 1
    Content-driven pages → 2
      Interactive React regions → 3

Does it need an application?
  Existing backend → 4
  Own backend → 5
    Default → TanStack Start
    Existing Next.js requirement → Next.js

Is AI the product?
  One answer → AI block
  Saved conversation → 6
  Durable actions → 7

Does AI need its own deployment or serve another app?
  Yes → 8, beside the existing application
```

Climbing should also have documented costs. A migration from 2 to 3 is materially different from replacing a SPA with a server-rendered application or adding a durable execution engine.

### Runtime and library decisions

| Choice | My decision | Why |
|---|---|---|
| Bun | Keep pinned for the templates using it | The integrated tooling reduces moving parts. Test production targets separately where they use Node. `T/package.json:5,22–27`, `D/package.json:5,32–36`. |
| Node 24 and pnpm for template 2 | Keep for now | The templates must stand alone. Uniformity alone is insufficient reason to rewrite its tooling. `W/package.json:8–10`. |
| TypeScript and Zod | Keep | Clear validation boundaries are valuable, particularly when models or remote clients supply data. Extend that practice to durable jobs and state readers. `P/src/lib/http.ts:41–76`, `D/src/app.ts:53–88`. |
| React | Keep from the point where its interaction model earns its cost | The lower templates demonstrate viable alternatives. `L/src/features/plan/plan-store.ts:1–23`, `V/src/main.ts:1–4`. |
| PostgreSQL | Strong keep | Constraints, transactions, locks, timestamps, text search and vector search support multiple existing needs. `R/holds:96–102`, `I/files/store.server.ts:119–155`. |
| PGlite | Keep for fast tests and local onboarding | It should complement multi-connection PostgreSQL tests. The distinction is acknowledged by the race tests themselves. `R/selling:3032–3035`, `scripts/images.ts:1–3`. |
| Drizzle plus explicit SQL | Keep | It supports a transparent schema and an escape hatch for important database features. Add real-schema verification for custom SQL. `R/holds:73–102`, `S/src/server/migrations.test.ts:6–15`. |
| Better Auth | Keep | Authentication is sufficiently specialized to justify a maintained dependency. Keep the adapter, restrictions and explicit account lifecycle tests. `S/src/server/auth-options.server.ts:48–74,95–124`. |
| Stripe Checkout and portal | Keep as the first commerce implementation | Hosted payment handling is a sensible scope cut. The provider-specific logic should remain identifiable and tested. `R/selling:58–73,255–319,731–736`. |
| Resend plus SMTP | Keep | There is a real self-hosting benefit and a small adapter boundary. Document differing delivery semantics. `R/smtp:5–8,19–28`. |
| Postgres-backed jobs | Keep for short independent work | Do not expand your queue into a full scheduling product. `R/jobs:34–46`. |
| AI SDK | Keep for model communication | Provider compatibility has value. The application should retain ownership of accounting, approvals and durable actions. `I/chat/call.server.ts:60–75`. |
| Docker Compose and Caddy | Keep as the primary self-hosted path | One machine with a conventional database and backup is appropriate for the intended audience. Improve role separation and recovery proof. `S/deploy/compose.yml:9–21,64–99,110–129`. |
| GSAP, Lenis and Three.js | Keep optional | Treat motion and WebGL as capability additions with explicit budgets and fallback behavior. `docs/architecture-final.md:109–118,563–585,621–639`. |

### Version checks as of 31 December 2026

These are targeted checks against the supplied manifests and public documentation. They are not a complete dependency audit.

| Component | Supplied version | Current evidence and recommendation |
|---|---|---|
| Bun | 1.5.0 | The official [Bun release page](https://bun.com/blog) lists Bun 1.5 on December 18. Retain the pin. |
| Node | 24 in template 2 | Both Node 24 and 26 appear as LTS on the [Node release schedule](https://nodejs.org/en/about/previous-releases). There is no urgent reason to migrate template 2. |
| Vite | 8.4.4 in `V/package.json:76`, `P/package.json:85` | The [registry](https://registry.npmjs.org/vite/latest) returned 8.4.6. Test the patch through the normal gate. |
| Astro | 7.5.2 in `W/package.json:48`, `L/package.json:78` | The [official release](https://github.com/withastro/astro/releases/tag/astro%407.5.5) reports 7.5.5. Review and test that patch. |
| Next.js | 16.5.3 in `N/package.json:77` | The [registry](https://registry.npmjs.org/next/latest) returned 16.5.3. |
| Better Auth | 1.7.31 in `T/package.json:79`, `N/package.json:75` | [1.7.32 is published](https://github.com/better-auth/better-auth/releases/tag/v1.7.32). Review its changes and retest custom hooks before updating. |
| Nitro | 3.0.261211-rc in `T/package.json:96` | The [release history](https://github.com/nitrojs/nitro/releases) includes subsequent versions. I would prioritize evaluating a supported successor to the release candidate with deployment tests. |
| PostgreSQL | 17 in the deployment and race scripts | PostgreSQL 17 remains supported under the [official support policy](https://www.postgresql.org/support/versioning/). Keep the major version and maintain patch updates. |
| Stripe API | `2026-12-16.endive` in `R/selling:259` | The [Stripe changelog](https://docs.stripe.com/changelog) confirms the version family. Continue pinning the API independently of the application release. |

A newer version is not evidence that the old one is defective. I would maintain a regular dependency review and a separate emergency correction path.

### Performance

The strongest performance discipline in the collection is measuring output and failing the build. Template 2 measures compressed initial and deferred assets separately. `W/scripts/budget.ts:1–40`. The TanStack template has explicit HTML, CSS and JavaScript budgets in its CI configuration. `T/package.json:50–74`.

Extend that discipline to server work.

The agent-engine decision record reports 63 short queries and approximately 17 ms for a saved step with a nearby database, with a much greater cost as network latency increases. `wiki/decisions.md:140–146`.

I would measure:

- Queries and round trips for each important command.
- Empty-worker queries per hour.
- Database connection occupancy.
- p95 and p99 command latency.
- Retention cleanup time and rows affected.
- Database bytes accumulated per thousand calls.
- Actual versus reserved AI expenditure.
- Time to work recovery after an interrupted deployment.

The greatest performance risk is multiplying small, reasonable queries across many installed features and many application instances.

### Hosting and lock-in

The code is portable in significant ways. The operational behavior is less uniform.

The TanStack guide acknowledges that Cloudflare database connection handling still requires work. `T/AGENTS.md:85–88`.

The Astro architecture document identifies outstanding live host tests. `docs/architecture-final.md:1396–1399`.

The agent service identifies unproven Vercel and sandbox conditions. `docs/agent-architecture.md:305–321`.

Publish a capability table for each host with three possible levels of evidence.

- Builds.
- Passes the relevant integration tests.
- Has been deployed and exercised under production conditions.

That tells the adopter considerably more than a generic supported-platform list.

---

## 8. Are the AI harness, service, limits, sandbox and flows the right primitives?

### The main separation is correct

There are four materially different needs.

| Need | Appropriate implementation |
|---|---|
| A single text transformation | `R/ai` |
| Saved conversation with an answer produced during a request | Template 6 |
| Work that must survive a request or wait for approval | Template 7 |
| Independent execution for several programs or an existing application | Template 8 |

This is the best part of the AI architecture. It avoids bringing durable infrastructure into every simple use of a model. `docs/ai-in-existing-projects.md:30–37`, `wiki/decisions.md:131–138`.

### What I would protect in the harness

#### Recorded intention before executing a tool

`E/runs/operate.server.ts:69–120` persists the call and its initial decision. That is the right place to start recovery.

#### Conditional writes by the current lease holder

The worker claims a run and increases its lease number. Writes check that number. `E/runs/store.server.ts:33–54,72–85`.

Keep this even if queue selection or scheduling later moves to another library.

#### Charging even when a model response arrives too late

The engine records the call's cost before deciding whether the worker still owns the right to publish the answer. `E/runs/work.server.ts:291–302`.

That is an important distinction. A discarded answer can still cost money.

#### Ownership in retrieval

The file search checks the person in the text query and the semantic query, then again when retrieving the selected passages. `I/files/store.server.ts:119–155`.

Preserve the ownership predicate if search later moves outside PostgreSQL.

#### Explicit exposure to untrusted and private material

The policy tracks whether a conversation has encountered outside words and private information. A tool capable of sending information externally then requires stronger scrutiny. `E/runs/policy.ts:20–40`.

This is a useful additional safeguard. Treat it as one defense among several. It depends on accurately declared tool behavior, the classification of every input, and the successful propagation of that classification.

### Where the harness needs correction

#### A. The claim that versions are pinned is too strong

`docs/ai-architecture.md:70–76` and `docs/agent-architecture.md:51–55` promise that running work keeps its original tools and instructions.

A service task stores the version, tool names, step count and instructions-related state. `D.f/tasks/store.server.ts:47–75`.

The worker retrieves the currently installed flow and constructs tools from the currently installed implementations under the stored names. `D.f/runs/start.server.ts:30–57`.

The loader hashes the flow file, or the agent description, local tools and skills. It does not preserve the executable dependency tree for each existing task. `D.f/agents/read.server.ts:90–114,139–171`.

Consequently, a stored version is useful provenance. It does not pin execution.

There are three honest options.

1. Refuse to resume incompatible work and explain why.
2. Maintain explicit backward-compatible implementations for the supported active revisions.
3. Route old tasks to the previous worker image until they finish.

Start with option one.

```ts
if (task.executionRevision !== agent.executionRevision) {
  return interrupt(task.id, "execution_changed")
}
```

Give executable revision a meaning independent of descriptive changes. When compatible changes are needed, permit them deliberately.

#### B. Authorization must be checked at execution time

The guide says policy runs immediately before the tool executes. `docs/ai-architecture.md:128–142`.

The actual policy decision is made for fresh calls. On resumption an existing ready call can go straight to `perform`, where the expiry is checked and the tool input is validated, but the current policy is not evaluated again. `E/runs/operate.server.ts:81–120,124–140`, `E/chat/tool.server.ts:61–87`.

This matters when an operation waits overnight, permissions change or a deployment changes the meaning of a tool.

Record the original authorization details and recheck the current operation.

```ts
type Approval = {
  actor: string
  tool: string
  toolRevision: string
  inputDigest: string
  expiresAt: Date
}
```

Execution should require all applicable conditions.

- Correct owner.
- Exact approved input.
- Valid approval time.
- Compatible tool implementation.
- Current access to the resource.
- Current policy permits the operation.
- Current execution lease remains valid.

A rule to always allow a tool by name particularly needs a revision or a bounded scope. `E/runs/store.server.ts:391–415`.

#### C. Separate permission to run a task from permission to access a resource

The service's `read`, `work`, `answer` and `for` permissions are a sensible small starting set. `D.f/callers/tables.server.ts:4–16`.

They are insufficient where installed agents have materially different powers.

The incident agent, ordinary guide, code builder and tools that access trusted applications should have distinct caller permissions. The same applies to the host or account each integration may use.

For unrelated clients, separate deployments will often remain the cheapest dependable answer.

#### D. Stop calling every budget a hard spending limit

There are three different mechanisms in the repository.

| Mechanism | What it controls | Evidence |
|---|---|---|
| Request limits | Number of attempts in a window | `R/limits:59–81` |
| Entitlements and credits | What the product has sold or granted | `R/access:167–205,254–301` |
| AI usage ledger | Estimated and reported cost of work | `I/usage/store.server.ts:31–118,167–186` |

All three are useful.

The current call reservation calculates an upper amount using estimated prompt size, configured model prices and limits on output. `I/usage/cost.ts:20–55`, `I/chat/bill.server.ts:40–55`.

However:

- A failed call with no received output can be counted as free.
- An exception from a paid operation is settled at zero.
- Missing provider token counts can default to zero.
- A new message in yesterday's service conversation still uses yesterday's task group.
- A custom paid tool can omit the optional purse.

See `I/chat/call.server.ts:102–134`, `I/chat/bill.server.ts:57–79`, `I/usage/pay.server.ts:41–60`, `D/src/front.ts:78–95`, `D.f/tasks/store.server.ts:308–324`, `E/chat/tool.server.ts:9–17`.

The database can enforce the reservation policy perfectly while the estimate is wrong.

I would expose three financial figures.

```text
Confirmed cost
Estimated cost awaiting settlement
Remaining authorized spending
```

On an ambiguous failure, reserve conservatively. Correct later when trustworthy usage becomes available. Maintain a provider-side spending limit as a separate operational safeguard where supported.

Avoid promising that an application can guarantee a remote provider's final invoice.

#### E. The example commerce integration is incomplete

The selling catalog and customer-facing words offer 500 answers. `R/selling:90–93,2101–2104`.

The single-question AI recipe actually consumes answer credits. `R/ai:62–87`.

The saved chat and agent templates use dollar limits. Installing access adds a Pro lookup that raises those limits. `R/access:630–640`, `C/src/features/chat/talk.server.ts:32–55`, `A/src/features/runs/start.server.ts:43–58`.

The selling specification acknowledges that extra answer credits for these applications remain an extension. `docs/selling.md:335`.

It is therefore possible to install the sample selling feature in an AI application, sell an answer pack and give the buyer credits that its normal chat path does not consume.

The smallest correction is to hide products whose fulfillment has no installed implementation.

Then choose explicitly between:

- A subscription raises the spending allowance.
- One paid credit permits one completed answer, subject to a separate cost ceiling.
- A purchased balance funds actual expenditure using a documented exchange rule.

I would implement the first two separately, with the first as the initial example.

### Flows

The four operations in `D.f/flows/flow.ts:5–36` are a very good starting vocabulary.

```ts
ask()
approve()
once()
sleep()
```

They are understandable, testable and sufficient for many workflows.

I would add only two concepts.

1. An explicit way to record and reconcile an uncertain external result.
2. A versioned step identity that detects incompatible changes.

The current design re-enters the program and finds previous work by name. `D.f/flows/run.server.ts:123–168,385–407`, `D/AGENTS.md:79–83`.

Changing a step's input or implementation without changing its name can therefore apply an old result to a new computation.

DBOS explicitly checks for a mismatch between the previously recorded function name and the function encountered during replay. `F/dbos-inc-dbos-transact-ts/src/dbos.ts:663–680`.

The Workflow snapshot contains a dedicated replay divergence error. `F/vercel-workflow/packages/core/src/replay-divergence.ts:7–13`.

Borrow those checks before adding another flow operation.

### Helpers and agent teams

I would keep cooperative agents optional.

The parent budget, helper accounting, named membership and propagation of what the parent has seen are useful mechanisms. `D.f/team/store.server.ts:21–51`, `D.f/usage/limits.ts:32–44`, `A/AGENTS.md:122–126`.

A helper count based on a separate check before insertion deserves a deterministic concurrency test. `D.f/team/ask.server.ts:22–30`, `D.f/team/store.server.ts:66–86`.

The author's experiments also give the correct reason for restraint. The agent architecture report records that the single agent passed every hidden test in a particular comparison. `docs/agent-architecture.md:171–195`.

Make the first question about parallelism whether it buys a measurable improvement for the customer's workload.

### Sandbox

The current design separates the application from the runner and refuses to execute locally when no sandbox is configured. `shared/engine/src/server/sandbox.server.ts:44–55`.

The self-hosted runner creates an internal network for each box, a read-only root, dropped capabilities, process and resource limits, and a separate volume. `shared/engine/deploy/sandbox/runner.ts:105–131`.

These are worth retaining.

The production claim requires more evidence.

- The runner controls the Docker daemon through its socket. `shared/engine/deploy/sandbox/runner.ts:33–38`.
- Docker runtime selection is configurable and startup checks that the configured runtime exists. `shared/engine/deploy/sandbox/runner.ts:15–21,500–503`.
- The normal image test deliberately uses `runc`. `scripts/images.ts:66–79`.
- The architecture document acknowledges that the integrated gVisor configuration still needs proof. `docs/agent-architecture.md:305–318`.

The runner is a highly trusted machine. The [Docker security documentation](https://docs.docker.com/engine/security/) explains the significance of daemon access.

My recommendation is a production mode that refuses ordinary runtimes unless explicitly enabled for a trusted development installation, with a separate runner host for untrusted customer code.

Network permission should also have an independent expiry. The Vercel implementation closes registry access during subsequent inspection or termination of a command. `shared/engine/src/server/sandbox.server.ts:145–198`. Verify what happens when the orchestrator disappears during that period.

Do not claim isolation beyond the combinations that have actually been tested.

### Should you adopt an existing durable runtime?

I would keep your current engine for the time being.

I would reassess that decision after implementing the missing compatibility and recovery tests.

The assertion in `docs/ai-architecture.md:57` that self-hosted Workflow holds a killed step for four hours needs updating. The supplied Workflow snapshot implements a default 300-second threshold for eligible renewing run-lease jobs, with other cases having different behavior. `F/vercel-workflow/packages/world-postgres/src/job-lease.ts:5–38`.

That does not invalidate your overall choice. It does mean one of the arguments for it has changed.

Define the replacement trigger in terms of actual maintenance cost. If each new class of worker, compensation, replay migration and operational incident requires another substantial engine subsystem, run a comparative implementation of one real workflow on DBOS or Workflow.

---

## 9. Security, data and operations

### The important security principle

A feature combination is secure only when every path to the same resource enforces compatible authority.

This includes HTTP routes, normal pages, staff operations, API keys, signed guest links, background jobs, agent tools and recovery paths.

There are strong localized examples already.

- Reservation cancellation includes the current user in the mutation. `S/src/features/reservations/store.server.ts:48–56`.
- Team project renaming includes membership in the update. `R/teams:134–146`.
- AI retrieval uses ownership conditions in the database. `I/files/store.server.ts:65–76,89–102,119–155`.
- The agent service obtains identity from a verified caller and a restricted delegation header. `D.f/callers/store.server.ts:17–32`.

Make these the pattern for everything sensitive.

The [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) supports checking permissions on every relevant request and denying access by default.

### Payments

The strongest existing commerce decision is treating a webhook as a notification that prompts an authoritative provider lookup. `R/selling:671–705,876–892`.

Stripe does not guarantee event delivery order, which makes this necessary. [Stripe webhooks](https://docs.stripe.com/webhooks).

Retain the provider lookup and the attempt counter. Strengthen these areas.

1. Separate the identity that paid from the identity that receives an entitlement.
2. Enforce the single-active-purchase rule in the database.
3. Record refund and withdrawal requests as durable objects.
4. Reconcile one-off purchases after prolonged outages.
5. Treat the provider's subscription state, payment status and entitlement policy as distinct facts.
6. Persist enough information to explain historical decisions.

The existing implementation already has a meaningful `Facts` type. `R/selling:374–390`. Build on that boundary.

For a first version, I would sell a course or subscription to signed-in customers, then make guest checkout and transferable claims a separately enabled capability. They materially increase the number of financial authorities that have to be distinguished.

### Data retention

Retention needs to be a feature responsibility with a verifiable implementation.

Today the generic cleanup mechanism takes a column and a number of days, then deletes rows older than that threshold. `R/jobs:211–222`.

That cannot express all relevant obligations.

| Data | Necessary distinction |
|---|---|
| Payment history | A durable financial record can be separate from a removed account profile. |
| Credit allocations | Some must remain until the right can no longer be returned, transferred or reconciled. |
| Support history | Anonymous operational facts can remain longer than personal content. |
| Invitations | An expired authorization can no longer be used, while its recipient address may still be stored. |
| AI conversations | Deleting a conversation, a stored document and a generated summary may have different consequences. |
| Provider logs | Deleting the local row does not establish deletion from a remote service. |
| Backups | A restore can bring previously deleted data back into operation. |

The current usage ledger deliberately retains rows when a user is deleted. This is sensible for cost accounting, but labels and hold lines can still contain identifying strings. `I/usage/tables.server.ts:10–34,62–76`.

Introduce a data inventory for each block giving its tables, personal fields, purpose, retention condition, owner-deletion behavior and external copies.

A plain typed declaration per feature is sufficient. There is no need for a compliance framework.

### Deployment and backups

The shared Compose deployment provides a rotating local backup and includes a restore script. `S/deploy/compose.yml:73–99,110–121`.

I would turn the recovery instructions into repeatable proof.

- Copy a backup to separate storage.
- Restore into a clean temporary database.
- Apply current migrations.
- Verify representative purchases, rights, jobs and user queries.
- Confirm that a restored installation does not replay externally completed actions blindly.
- Record the restore duration and the age of the recovered data.

A backup on the same host is useful against a bad deployment. It cannot establish recovery after loss of that host.

The database application role also owns the application database. `S/deploy/compose.yml:122–129`. Separate the migrating owner from the lower-privileged runtime role for deployments containing valuable or sensitive data. This costs a second credential and a short privileges script.

### Clock and monitoring

There is a significant difference between the server clock and the hosted scheduler.

The local process checks every five seconds. The supplied hosted schedule is hourly. `R/jobs:14–19,251–271,406–411`.

The current [Vercel Schedules limits](https://vercel.com/docs/schedules/limits) confirm that Hobby permits a shortest interval of 15 minutes, has a 15-minute jitter window and permits 5,000 runs per billing period per team.

Your hourly expression is valid. It cannot guarantee that somebody hears about a job 15 minutes after it became late.

The operations recipe's one-minute polling and 10- or 30-minute escalation expectations likewise depend on the clock actually being invoked frequently enough. `R/ops:5–6,235–258`.

Publish the expected worst-case delay for each supported deployment. Require an independent clock or external monitoring when the promised recovery time is shorter.

### Additional performance considerations

I would instrument the following before optimizing the hot paths.

- Transaction duration while a notification channel is unavailable. `R/jobs:170–182,294–323`.
- Number of expired rows deleted in one cleanup operation. `R/jobs:219–222`.
- Contention on the shared AI spending row. `I/usage/store.server.ts:49–89`.
- Latency of selecting available agent runs using the window function. `E/runs/store.server.ts:57–70`.
- Booking lookup performance as capacity and historical claims grow. `R/holds:181–202`.
- Database activity generated by idle workers. `D.f/runs/start.server.ts:67–107`.

These are measurements to make. I have not established that they are already bottlenecks.

---

## 10. How does a coding agent work with it?

The current approach gives agents useful local orientation.

The entry points, repeated filenames, generated catalog, common guides and explicit extension boundaries are all worth preserving. `AGENTS.md:1–37`, `docs/blocks.md:35–42,57–70`, `scripts/blocks.ts:59–79`.

The weak point is that the agent can read an accurate-looking instruction which is no longer operationally true.

Examples include:

- The duplicate-credit example. `docs/blocks.md:46–55`.
- Installation conflict behavior. `S/recipes/SKILL.md:40`, `S/scripts/add.ts:135–143,206–230`.
- Every recipe on every advertised template. `docs/building-blocks.md:97–105`, `scripts/gate.ts:65–68`.
- Pinned tools during execution. `docs/agent-architecture.md:54`, `D.f/runs/start.server.ts:30–57`.
- The old retry count for form mail. `docs/forms-and-media.md:60`, `R/jobs:94–101,123–133`.
- The statement that the page after payment starts the same job. The page actually calls the lookup directly. `docs/selling.md:184`, `R/selling:1103–1111`.

There is a straightforward improvement.

### Give the agent a queryable map of the installed project

```sh
bun run blocks list --json
bun run blocks show booking
bun run blocks impact access
bun run blocks check booking
bun run blocks diff selling
```

A useful answer to `blocks show booking` would contain:

```json
{
  "name": "booking",
  "installedRevision": 4,
  "owners": ["bookings", "booking_closures"],
  "requires": ["holds", "jobs", "limits", "staff"],
  "commands": [
    "createBooking",
    "changeBooking",
    "decideBooking"
  ],
  "promises": [
    {
      "name": "pending-expires",
      "test": "booking/expiry.test.ts",
      "requires": "postgres"
    }
  ],
  "extends": [
    "offers.ts",
    "booking-mails.ts"
  ]
}
```

The map should point to the source files in the customer's copy and report when the copy differs from its original revision.

### Make examples executable

This matters more than adding another guide.

A code example in the architectural documentation should be either:

- Extracted from a passing example test.
- Compiled as a documentation fixture.
- Explicitly labeled as illustrative pseudocode.

The spending example would have been caught immediately by executing it twice.

### Give the agent a short extension protocol

I would place this in every copied project's guidance.

1. Identify the feature that owns the affected data.
2. Read its public operations and promises.
3. Find the affected callers and durable payloads.
4. Add a failing behavioral test.
5. Change the narrowest responsible implementation.
6. Run its promise tests and the affected integrations.
7. Check whether a migration or compatibility period is required.
8. Update the local project instructions for intentional divergence.

You already express much of this in `docs/blocks.md:57–70`.

What is missing is a dependable command for steps 2, 3 and 6.

### Avoid adding more agent-specific machinery until this works

An ordinary developer and an agent should both benefit from the same source map, test names, error messages and installation plan.

A separate knowledge system that must constantly reinterpret the source would be another source of drift.

---

# What the reference projects teach

The following comparisons concern the supplied shallow copies. They explain the design decisions above. I have distinguished the installed snapshots from claims about the latest public release.

## Components and application modules

| Reference | What its code establishes | What I would take |
|---|---|---|
| **shadcn/ui** | The registry schema describes files, dependencies and styles. The CLI has preview and conflict behavior. The supplied CLI identifies itself as 4.24.1. `F/shadcn-ui-ui/packages/registry/src/registry/schema.ts:120–131,184–212`, `packages/registry/src/updaters/update-files.ts:226–245`, `packages/shadcn/src/commands/add.ts:65–87,305–321`, `packages/shadcn/src/commands/add.test.ts:309–327`, `packages/shadcn/package.json:3`. | Structured inventory and readable diffs. Extend it for database state, durable data and deployment. |
| **Better Auth** | The plugin interface explicitly describes identity, versions, endpoints, hooks, schema and migration capabilities. The organization plugin combines them and has hook tests. Unsafe schema changes have dedicated tests. `F/better-auth-better-auth/packages/core/src/types/plugin.ts:40–138`, `packages/better-auth/src/plugins/organization/organization.ts:1125–1163,1246–1252`, `organization-hook.test.ts:6,95`, `packages/better-auth/src/db/get-migration-unsafe-change.test.ts:93,135`. | Explicit extension points, lifecycle composition and migration safety checks. Avoid requiring every simple feature to become a runtime plugin. |
| **Medusa** | The product module exports its service. Links and workflows are separate, with explicit compensation and integration tests. `F/medusajs-medusa/packages/modules/product/src/index.ts:1–6`, `packages/core/core-flows/src/product/steps/create-variant-pricing-link.ts:37–69`, `packages/modules/link-modules/integration-tests/__tests__/rename-migration.spec.ts`, `integration-tests/workflow-engine/__tests__/compensation.spec.ts:6–24`. | Clear ownership of relationships and compensating actions at real boundaries. Its overall machinery is excessive for a small application. |
| **Payload** | Plugins transform configuration, can add collections and have a defined execution order before configuration sanitization. `F/payloadcms-payload/packages/payload/src/config/definePlugin.ts:15–50`, `build.ts:12–51`, `build.spec.ts:20–52`, `packages/plugin-form-builder/src/index.ts:15–38,66–71`, `VERSIONING.md`. | Declare which configuration a feature contributes and how conflicts are checked. Keep application code inspectable. |
| **Convex** | Components are mounted by name and can own schema and functions. The rate-limiter includes its own schema and test registration. Table namespaces are reflected in the backend implementation. `F/get-convex-convex-backend/npm-packages/convex/src/server/components/index.ts:106–146`, `npm-packages/components/ratelimiter/src/component/schema.ts:4–10`, `src/test.ts:12–18`, `crates/value/src/table_mapping.rs:17–25`. | A precise distinction between a component's storage and its public surface. Emulate it through SQL ownership conventions and tests without introducing its runtime. |
| **Open SaaS / Wasp** | Application configuration connects features, routes, operations and entities. The scaffold shares a Prisma schema, with pricing browser tests and a copied-template test environment. `F/wasp-lang-open-saas/template/app/main.wasp.ts:12–27`, `template/app/src/payment/payment.wasp.ts:15–29`, `template/app/schema.prisma:10–40`, `template/e2e-tests/tests/pricingPageTests.spec.ts:14–25`, `template-test/README.md:3–14`. | Test the generated customer application as a product. Keep your shallower adoption path for features that need fewer decisions. |

## Durable work, accounting and communication

| Reference | What its code establishes | What I would take |
|---|---|---|
| **pg-boss** | Public send/work operations, heartbeat and retry SQL, versioned migrations and tests ensuring a previous attempt cannot settle a newer one. `F/timgit-pg-boss/src/index.ts:481,528`, `src/plans.ts:423–452`, `src/migrationStore.ts:1–8`, `test/attemptFenceTest.ts:10–32`. | Its attempt tests now. Adopt the queue itself when ordering, concurrency controls or operations demand it. |
| **DBOS** | Transactional steps have recorded identity and outputs, with application-version-aware recovery tests. `F/dbos-inc-dbos-transact-ts/src/dbos.ts:663–680`, `src/system_database.ts:1717,2488,2629`, `tests/appversion.test.ts:91–142,424`. | Detect incompatible replay and make recovery across a deployment a named feature. |
| **Vercel Workflow** | The Postgres backend has separate storage and delivery logic, conditional stale-lease recovery and specific divergence tests. `F/vercel-workflow/packages/world-postgres/src/index.ts:142–185`, `job-lease.ts:5–38,70–82`, `job-lease.test.ts:132–144,258–281`, `packages/core/src/replay-divergence.ts:7–13`, `replay-divergence.test.ts`. | Distinguish stale tasks from safely reclaimable tasks. Re-evaluate the project's comparison as versions change. |
| **OpenMeter** | Event deduplication is scoped, entitlements and metered balance calculation are separate, and historical and late-event behavior is tested. `F/openmeterio-openmeter/openmeter/ingest/dedupe.go:12–29`, `entitlement/entitlement.go:83–104`, `entitlement/metered/balance.go:57–104`, `entitlement/metered/lateevents_test.go:72`. | Separate a grant from a recorded consumption and from a reconciliation adjustment. Do not build generalized metering until a customer needs it. |
| **Vercel Chat SDK** | Adapters and state adapters are public concepts. The default deduplication path can mark a message before application handling. `F/vercel-chat/packages/chat/src/types.ts:252,1081`, `chat.ts:3038–3065`, `chat.test.ts:699–714`. | Reuse channel-specific behavior where practical. Preserve your transactional inbox for work whose loss matters. |

Your own channel inbox already claims a message and performs application handling inside one transaction. Its stored tasks and outbound collection add useful safeguards. `D.f/channels/inbox.server.ts:122–140,165–179`, `D.f/channels/outbox.server.ts:71–114,138–150`.

That is a reason to keep the current transactional boundary when considering the Chat SDK.

## Agent systems

| Reference | What its code establishes | What I would take |
|---|---|---|
| **pi** | Durable tool state records replay safety. Recovery requires the stored and current definitions to agree before repeating. Checkpoint migration and recovery have dedicated tests. `F/earendil-works-pi/packages/durable/src/harness/tool.ts:110–124,278–288`, `test/harness-tools-recovery.test.ts:109,136,200`, `test/session-checkpoints-migrations.test.ts`. | This is the closest direct improvement to the current tool recovery policy. |
| **eve** | Agent definition, session harness, requester-scoped approval and checkpoint compatibility are distinct responsibilities. `F/vercel-eve/packages/eve/src/definitions/agent.ts:5–13`, `src/approval/requester-only.ts:11–25`, `src/backcompat/README.md:3–12`, `src/hosts/workflow/session/interrupted-step.integration.test.ts:76,129,314`. | Give old execution formats a supported transition and an explicit retirement policy. |
| **Hermes** | Plugin manifests, provenance, manually copied installations and install drift have separate handling. Installation changes have a transaction journal. `F/NousResearch-hermes-agent/hermes_cli/plugins_manifest.py:1–4`, `plugins_provenance.py:1–15`, `plugins_transaction.py:10–19`, `tests/hermes_cli/test_plugins_provenance.py`. | The clearest precedent for a copy-friendly update system that respects manual changes. |
| **OpenBot** | Harness definitions are shared across clients, public API evolution is documented, migrations have forward-compatibility constraints and harness contracts are tested. `F/CopilotKit-openbot/shared/harnesses.ts:1–16`, `shared/harnesses.test.ts:70,148`, `api/README.md:3–9`, `docs/api-and-migrations.md:117–136`. | State a compatibility period and require expansion before removal, particularly for the service protocol. |
| **nod** | The agent interface distinguishes reported and estimated usage. Approval construction, storage and validation are independently tested. `F/n8n-io-nod/src/ports/agent.ts:18–32`, `src/server/approvals.ts:3–26,878`, `src/server/db.ts:336–340`, `tests/approvals.test.ts:92–128,249–338`. | Preserve the difference between confirmed and estimated cost. Test precisely which fields the approving person saw. |
| **Rakazo** | Persistent attempts have fencing information. Approval contracts, retained nonce information and runtime adapters have distinct representations. `F/elie222-rakazo/packages/db/prisma/schema.prisma:1689–1698,1743,1853–1863`, `packages/contracts/src/integrations/approvals.ts:5–16`, `packages/adapter-kit/src/agent-runtime.ts:8–13`, `apps/api/src/threads/runs.test.ts:197–213`. | Keep minimal replay evidence after deleting sensitive content. Give attempts an explicit identity. |
| **Open Maus Bot** | Workflow commands are scoped by actor and tenant with digests, pending receipts, revisions and result references. Its tests explicitly exercise review and restoration. `F/milind-soni-openmausbot/server/workflows/store.ts:6–12,22–52,60`, `server/workflows/store.test.ts:25,71–114`, `packages/mausbot-sdk/src/index.ts:6–15`. | Use durable receipts and an unresolved outcome that a person can reconcile. This applies equally to financial and agent operations. |

The most valuable ideas in these projects are small enough to adopt individually.

I would take **Hermes' provenance, pi's recovery check, DBOS's execution compatibility, pg-boss's attempt tests, OpenMeter's separation of accounting facts and Open Maus's command receipts** before considering another major dependency.

---

# Fault register

## How to read this table

The following findings are based on inspected code. The reproduction column describes controlled regression tests using a local database, synthetic identities and stand-in providers.

**Confirmed** means the behavior follows directly from the code. **Race** means the specified interleaving is permitted by the inspected implementation and should be demonstrated with independent database connections. **Conditional** means it depends on configuration, provider behavior or an intended policy. None of these are claims that I ran an exploit against a deployed application.

PostgreSQL's default isolation permits different statements in the same transaction to observe different committed states. Relevant race findings use that behavior. [PostgreSQL transaction isolation](https://www.postgresql.org/docs/17/transaction-iso.html).

## High severity

| # | Finding and evidence | What happens | Controlled reproduction | Fix |
|---|---|---|---|---|
| 1 | **Confirmed control flow, hosting impact conditional.** `A/src/features/runs/start.server.ts:73–75,88–95,114–130`, `A/src/features/sandbox/store.server.ts:98–134` | An idle hosted clock invocation schedules another invocation even when there is no work. The next invocation follows the same path. This can consume functions continuously. | Mock the hosted environment and outbound fetch, use an empty database, call `answerClock` with a valid test secret and await the collected background promises. Count requests to the clock itself. | Schedule a successor only when identified work remains. Add a test requiring zero continuation calls on an empty queue. |
| 2 | **Confirmed.** `docs/blocks.md:46–55`, `R/access:265–301`, `R/jobs:94–101` | The central composition example can start work twice for one charge. | Execute the example twice with the same ID and count spent credits, drawing jobs and history entries. | Handle the duplicate result or execute the entire operation through a receipt. |
| 3 | **Race.** `R/access:115–125,277–299` | Spending ID uniqueness depends on which credit rows are locked. The same ID can be accepted twice against disjoint sources. | Seed two credit owners with distinct sources. Pause both transactions after the spending-ID lookup, then allow both inserts. | Unique command header with scoped ID and input digest. Keep individual allocations beneath it. |
| 4 | **Race.** `R/access:210–223,277–299,529–547` | A refund of a parent source can miss access being created from that source in a concurrent credit-spending callback. | Lock its credit in one transaction, begin ending the source in another, then grant the child entitlement before allowing the credit lock to be released. Check the child after both commit. | Serialize source revocation and derivative issuance under the same parent lock, with a documented lock order. |
| 5 | **Confirmed.** `R/access:303–329,356–360,587–601`, `R/jobs:219–222` | The 90-day cleanup can remove the allocation needed to return a seat or a long-lived credit. It also removes replay evidence for long-running campaigns. | Give a non-expiring seat allocation, consume it, age its allocation beyond 90 days, run cleanup, then release the seat. | Retain active allocations until released. Keep command identity independently of allocation cleanup. |
| 6 | **Confirmed.** `R/booking:117–127,320–348,847–875,2069–2075` | A repeated booking ID with different details returns a computed success state without creating the requested booking. | Successfully submit time A, then resend the same ID with time B. Compare the response with stored bookings. | Separate request ID and booking ID. Compare normalized request input and return the original result or a conflict. |
| 7 | **Confirmed with a known holder ID.** `R/booking:117–119,295–297,320–346,413–435,461–468`, `R/holds:135–177,181–187` | A booking ID supplied by the page also becomes a general holder identity. Staff opening a non-booking claim can remove a claim owned by another feature. | In a test database create a closure or loan with a known holder ID. Use that ID in the booking fixture or the staff reopen operation and inspect the unrelated claims. | Server-generated holder IDs, explicit holder kind, and an owned `booking_closures` record. Never infer ownership from the absence of a booking. |
| 8 | **Confirmed.** `R/booking:196–197,295–315,325–346,352–383,472–482`, `docs/booking.md:66–70` | A pending booking's deadline is stored on the booking but is omitted from the underlying claim. Delayed cleanup keeps the slot occupied and staff can accept an overdue request. | Create an asked booking well in the future, move the database clock beyond its response deadline, pause expiry jobs and inspect availability and acceptance. | Pass the expiry to `hold`. Confirm under lock only before expiry and reacquire a permanent claim atomically. |
| 9 | **Race.** `R/holds:135–177,378–397` | Concurrent replacements of the same previously unused holder on different resources can leave the union of both requests. The exclusion constraint does not protect the holder's intended final set. | Use the same holder on two independent connections requesting different resources. Allow both to observe no prior claims and complete their deletion steps before insertion. | Acquire a holder lock before reading old claims, including on release. Then lock the resource keys in sorted order. |
| 10 | **Race.** `R/selling:248–250,532–537,590–631,672–704` | The one-open-checkout constraint does not enforce one active exclusive purchase. A paid checkout can leave the partial index between the second request's check and insert. | Pause buyer B after `hasIt` returns false. Settle buyer A's existing open checkout as paid. Resume B's insert and inspect the two payable purchases. | Protect the exclusive purchase slot across open, waiting, paid and grace states. Mark repeatable credit packs separately. |
| 11 | **Conditional provider failure.** `R/selling:617–631` | An old checkout is marked left before remote expiration is confirmed. An interruption can leave an externally payable session while the local uniqueness slot is released. | Have the stand-in fail expiration after recording the local state change, then start a replacement checkout. | Keep an explicit closing or uncertain state. Reconcile the previous session before issuing the replacement. |
| 12 | **Confirmed authority transfer, policy-dependent severity.** `R/selling:719–736,2753–2765,3200–3218` | A guest claim can transfer the purchase to an account with a different email. For a subscription, that account can then receive billing portal authority. | Use the existing guest purchase scenario and redeem it in a different test account. Inspect `canManage` and the customer used for portal creation. | Separate recipient and payer identities. Require proof of the payer identity for portal access. [Stripe recommends authenticating portal customers](https://docs.stripe.com/customer-management/integrate-customer-portal). |
| 13 | **Confirmed authority policy.** `R/selling:743–772,1047–1057` | A purchase number is enough to trigger automatic withdrawal of an eligible purchase. The submitted email does not establish purchaser identity. | Use a known, eligible number from a test fixture and a different synthetic email. Check whether the automatic refund job and entitlement revocation occur. | Accept public requests, record them, then verify the payer or require a distinct withdrawal capability before automatic execution. |
| 14 | **Confirmed.** `R/staff:91–101,120–139`, `R/public-api:69–74,87–128` | A suspended account retains access through previously issued API keys. | Create a test key, establish team membership, suspend the user, and make the existing API test request with that key. | Check active-account status at key authentication and revoke or disable relevant credentials during suspension. |
| 15 | **Confirmed.** `R/teams:52–62,179–198`, `T/src/server/auth.server.ts:9–15`, `N/src/server/auth.server.ts:10–16` | Installing teams does not automatically prevent the last owner from deleting their account. Membership is cascaded away. | Create a team with one owner, delete the account through the installed account flow, and inspect remaining teams and memberships. | Register an enforced ownership check and a transfer or team-deletion workflow. Serialize the final-owner decision. |
| 16 | **Confirmed.** `R/ops:68–89`, `R/jobs:106–133,145–156` | The repair command can take a job whose second attempt is currently running and make it runnable again immediately. A previous failure's error remains present. | Fail one attempt, start the next handler behind a barrier, invoke `retryJobs`, and start another worker. Count handler starts. | Separate the active lease from the retry time. Restrict repair to inactive attempts and explicitly repeatable job kinds. |
| 17 | **Confirmed for shared service configuration.** `D.f/callers/tables.server.ts:4–16`, `D/src/app.ts:170–178,231–237`, `D/agents/incident/flow.ts:18–27,52–59`, `D.f/apps/app.server.ts:40–65` | A work-authorized application can select another installed agent and request operations against a different configured application. Host allowlisting alone does not bind it to the caller. | Configure two dummy operations endpoints and caller A. Request the incident flow for dummy B. Its recorded request proves the missing binding without performing a repair. | Restrict agents and operations resources per caller or isolate deployments by trust domain. |
| 18 | **Confirmed.** `E/runs/operate.server.ts:81–120,124–140`, `E/chat/tool.server.ts:61–87`, `D.f/runs/start.server.ts:46–57` | A previously prepared operation can run under a changed tool implementation without re-evaluating the current policy. | Pause a harmless fake tool for approval. Replace its runtime definition under the same name with a denied or incompatible version. Approve and resume the stored call. | Recheck policy and implementation revision before execution. Refuse incompatible operations. |
| 19 | **Confirmed code path, external duplication conditional.** `D.f/flows/run.server.ts:250–275,359–363,385–407` | A non-repeatable step that successfully changes a remote system and then throws can be recorded as failed and run again on continuation. | Fake a provider that records a change then throws. Resubmit the same flow input after the interrupted result and count provider effects. | Persist an unknown outcome after ambiguous failure, reconcile or require explicit review before replay. |
| 20 | **Confirmed.** `D.f/flows/run.server.ts:65,269–275,325–330`, `D.f/flows/flow.ts:59–68` | An internal exception message can be returned through the public flow result despite the comment saying the reason remains in the log. | Throw an error containing a harmless unique diagnostic marker in `once`. Read the completed or interrupted task. | Return stable public failure codes with a diagnostic ID. Keep the underlying exception in protected diagnostics. |

## Medium severity and operational faults

| # | Finding and evidence | What happens | Controlled reproduction | Fix |
|---|---|---|---|---|
| 21 | **Confirmed.** `R/access:303–329,516–526` | Partial returns are cumulative. A retried adjustment can return more than intended. | Spend eight credits and call `giveBack(id, 5)` twice. Eight will be returned. | Give adjustments their own idempotency ID, or set final consumed quantity once. |
| 22 | **Confirmed.** `R/access:136–143,167–205,254–262` | The grant's `starts` field applies to rights but not credit balances. Credits in a future-dated mixed grant can be used immediately. | Create rights and credits with a start tomorrow. Compare `has` and a credit spend today. | Support credit start dates or prevent this combination in the input type. |
| 23 | **Confirmed.** `R/holds:147–171`, `R/booking:405–409` | Request data can redefine resource capacity, and a zero requested count can clear existing claims. Inconsistent offers can disagree about a resource. | Use the same resource with different capacities, then call replacement with a zero count. | Define capacity once, validate positive integer counts and make capacity changes explicit. |
| 24 | **Confirmed.** `R/booking:140–143,352–383,1054–1056` | Staff can approve a different time from the one they reviewed. | Load an asked booking in the staff page, move it as guest, then accept the old staff view. | Include and check the displayed version in all decisions. |
| 25 | **Confirmed.** `R/booking:763–810,1149–1159` | A selected time on a hidden day remains selected when another day is displayed. | Select Monday, switch to Tuesday, submit without choosing a Tuesday slot, inspect submitted `starts`. | Control the radio group and clear or disable the previous selection when the day changes. |
| 26 | **Confirmed.** `R/booking:8,324–346,2090–2095` | Suspected spam still takes actual capacity while awaiting approval. The flood handling can remove availability from genuine customers. | Send a trap-filled test request and inspect the corresponding free time and claim. | Separate suspected submissions from accepted pending holds, or impose a small explicit capacity and expiry for suspicious requests. |
| 27 | **Confirmed.** `R/selling:182–194,637–645,665–668`, `docs/selling.md:205` | A yearly subscription's monthly credits expire before the next scheduled lookup, which is set at least an hour later. | Advance the annual subscription stand-in to a monthly boundary without an intervening event. Check remaining credits during the following hour. | Prepare the next interval in advance with a valid start, or issue it transactionally when the current paid period is checked. |
| 28 | **Confirmed.** `R/selling:481–492,780–785` | The refund helper reads at most ten invoices and only the first page of payments. Its promise to retrieve every payment is too strong. | Return eleven paid invoices or multiple pages of invoice payments from the stand-in. Compare refunded payment IDs. | Follow pagination and account for partial provider refunds explicitly. [Stripe pagination](https://docs.stripe.com/api/pagination). |
| 29 | **Conditional on provider configuration.** `R/selling:392–405,421–437` | Subscription state can grant paid access without separately establishing that the invoice relevant to that entitlement was paid. | Configure a synthetic active subscription with a still-unpaid invoice, or a supported deferred collection policy, then call `ask`. | Define accepted collection modes and verify relevant payment facts. [Stripe subscription states](https://docs.stripe.com/billing/subscriptions/webhooks). |
| 30 | **Confirmed coverage gap.** `R/selling:665–668,899–918,944–964` | A one-time paid purchase has no scheduled next lookup. A missed refund or dispute beyond the 72-hour catch-up window can leave stale access. | Pay once, omit the subsequent provider event, advance the clock four days, and run the clock. | Maintain an event checkpoint and reconcile beyond the last successful checkpoint. Stripe exposes [events for up to 30 days](https://docs.stripe.com/api/events/list). |
| 31 | **Confirmed.** `R/selling:983–988`, `R/jobs:219–222`, `R/webhooks:38–51` | Installing selling changes the retention of every provider's webhook identity because cleanup operates on the whole table. | Store a non-Stripe event ID older than 40 days and run retention with selling installed. | Namespace event IDs structurally and scope cleanup by provider or declare one application-wide retention rule. |
| 32 | **Confirmed.** `R/selling:990–1022` | The paid-without-access watch treats an expired or unrelated historical credit row as sufficient. The reverse watch does not check credits. | Give a paid purchase expired credits only, or an over purchase current credits only. Run both watches. | Ask the access block whether the advertised entitlement is currently fulfilled, including credit validity and the relevant owner. |
| 33 | **Confirmed.** `R/selling:758–771,2274–2282` | An arbitrary submitted name can be reflected in the withdrawal email. A manual request without `SELLING_TO` has no durable request row containing the submitted contact information. | Send a withdrawal requiring review with a synthetic name, omit the staff destination, then examine the queued notifications and purchases. | Persist withdrawal requests with an explicit review state. Send a fixed public acknowledgement. |
| 34 | **Confirmed.** `R/teams:65–71,152–177` | Multiple active invitations for the same team and address are allowed despite the schema comment. Expired invitation emails remain stored. | Invite the same normalized address twice and let both expire. | Add a uniqueness rule or replace prior invitations atomically. Delete expired invitation data on schedule. |
| 35 | **Race, conditional on membership changes.** `R/teams:127–131,152–158` | Membership or ownership can be removed between validation and project creation or invitation. | Pause after `roleIn`, remove membership in another transaction, then resume insertion. | Check authority in the insert or serialize membership changes with the associated operation. |
| 36 | **Conditional integration weakness.** `R/teams:8,162–176`, `S/src/server/auth-options.server.ts:34–56` | Joining uses the supplied person's email without independently requiring its verification. In the mail-disabled configuration, account email is not proof of control. | Supply a test account with a matching unverified email to `join` and a valid invitation fixture. | Require verified email from the trusted identity record and keep the invitation secret. |
| 37 | **Confirmed.** `R/lists:43–46,59–69` | The cursor validator accepts some strings that PostgreSQL rejects as UUIDs, turning malformed pagination into a database error. | Pass a cursor with a valid numeric timestamp and a 36-character string of hyphens. | Parse the suffix as a UUID and validate the timestamp before constructing SQL. |
| 38 | **Confirmed.** `R/ai:71–87,142–146` | An exception while constructing the iterator occurs after spending and before the refund handler begins. | Supply a fake `ask` function that throws immediately, then inspect the remaining credit. | Place iterator creation inside the protected operation and test both synchronous and asynchronous failure. |
| 39 | **Confirmed.** `R/webhooks:38–51,62–86` | Different providers using the same event ID share one receipt. The generic verifier also does not reject an empty configured secret before decoding it. | Deliver two valid synthetic events with the same ID under two provider configurations. Separately test missing configuration validation. | Use `(provider, account, eventId)` identity, reject invalid secrets at startup and bound the incoming body. |
| 40 | **Confirmed.** `R/watch:97–128` | Recent checks are counted across all names, so renaming or replacing a watch can temporarily suppress a new one. An older long-running result can overwrite a later result. | Replace an existing recent watch with a new name. Separately delay a check across the next interval and return the older result last. | Filter on registered names and condition completion on the claimed check revision. |
| 41 | **Confirmed.** `R/watch:115–128`, `R/jobs:240–247` | An alarm delivery failure can stop remaining watches in that round. A failed round is logged without necessarily making the clock unhealthy. | Use two failing watches and a rejecting notification callback. Inspect which checks ran and the HTTP status. | Isolate each check, record notification work transactionally and expose failed or stale rounds separately. |
| 42 | **Confirmed.** `R/jobs:145–156,538–549` | A worker increments `done` even if a newer attempt owns the job and its conditional delete changed nothing. The test currently accepts this. | Run the existing stale attempt test and compare the reported completed count with the remaining job. | Use `DELETE ... RETURNING` and count only successful settlements, or name the metric attempted handlers. |
| 43 | **Confirmed limitation.** `R/jobs:7–10,94–101,190–191`, `R/smtp:5–8` | Mail can be delivered twice after an uncertain response beyond the provider's deduplication period. | Simulate successful delivery, lose the acknowledgement, then retry after the provider's retention window. | Document at-least-once delivery, constrain ambiguous retries or reconcile provider delivery for valuable messages. |
| 44 | **Confirmed.** `R/faults:74–105,201–215`, `R/ops:124–145`, `S/src/lib/log.server.ts:1–23` | Regex cleanup cannot guarantee removal of personal information. Unquoted names or arbitrary text can reach diagnostics, notifications and a model. | Pass a synthetic error containing an unquoted fictional name and an ordinary stack. Check the fault record, alert text and operations report. | Export allowlisted error codes and safe fields. Keep unrestricted messages in protected logs. [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). |
| 45 | **Confirmed.** `D/src/front.ts:78–95`, `D.f/tasks/store.server.ts:47–64,308–324`, `D.f/usage/limits.ts:37–44` | A conversation started yesterday can spend unused money from yesterday's group after today's per-person group has reached its limit. Caller-wide limits still apply. | Start a task before UTC midnight, consume today's personal allowance in another task, then continue yesterday's task. | Add a per-person daily window when reserving each paid call, independent of the task's permanent group. |
| 46 | **Confirmed.** `D.f/callers/store.server.ts:15–37`, `D/src/app.ts:38–60`, `D.f/usage/limits.ts:7–19,37–44` | Budget keys can collide. A caller named `everybody` shares the global key. Colons allowed in names can produce identical composite group keys for distinct owner/group pairs. | Construct pairs `client/a:b` with `c` and `client/a` with `b:c`. Compare their generated group keys. | Use structured key columns or unambiguous tuple serialization and reserve system namespaces. |
| 47 | **Confirmed, rights contract ambiguous.** `D/src/app.ts:116–142,170–183`, `D.f/tasks/store.server.ts:182–191,244–247`, `D.f/callers/tables.server.ts:4–5` | Work-only and answer-only endpoints can return task details and completed results despite read being a separate permission. | Create a completed test task, give its caller only `work`, and call the stop endpoint. Compare its body with the denied read request. | Return a narrow acknowledgement for callers without read permission, or explicitly define the implied visibility needed for operations polling. |
| 48 | **Race.** `D.f/tasks/store.server.ts:250–284`, `D.f/chat/store.server.ts:81–83` | Cleanup identifies inactive tasks, then removes them without rechecking inactivity. A new message committed in between can be deleted. | Select an old completed task for cleanup, append a new message, then continue removal. | Lock and revalidate the inactivity and run-state predicate in the deletion transaction. |
| 49 | **Confirmed accounting assumption, provider cost conditional.** `I/usage/pay.server.ts:41–60`, `I/chat/call.server.ts:102–134`, `I/chat/bill.server.ts:57–79` | An accepted but unanswered remote call can be recorded as free. Missing token fields can produce zero recorded usage. | Fake a provider charging before throwing, and a successful provider omitting token counts. Compare provider receipts with ledger entries. | Record estimated and unresolved amounts, then correct them using provider facts. |
| 50 | **Confirmed configuration hazard.** `R/uploads:53–56,92–104,127–137` | The signer accepts a TypeScript-inferred input without runtime validation inside the public signing function. A caller can omit the separate parsing operation. | Call the signer from a JavaScript fixture using an out-of-range declared size. Check whether it creates a signed request. | Parse untrusted input inside the public command or expose a separately validated input type with a single safe entry point. |

## Installation, migration and verification faults

| # | Finding and evidence | What happens | Controlled reproduction | Fix |
|---|---|---|---|---|
| 51 | **High, confirmed.** `S/scripts/add.ts:135–143,196–230` | Installation can modify the project and then fail because an insertion needs manual work. | Rename a required insertion anchor in a disposable copy, run the real installer, and compare the file tree before and after. | Include unresolved anchors in preflight failure. Stage post-processing before applying changes. |
| 52 | **High, confirmed.** `S/scripts/add.ts:192–194`, `scripts/add.test.ts:41–47`, `R/holds:96–102` | An empty or unrelated SQL file with the expected suffix suppresses generation of the database exclusion constraint. | Use the existing empty migration fixture, then inspect the migrated schema for `one_at_a_time`. | Verify migration identity, content and actual database constraint. |
| 53 | **Medium, confirmed.** `S/scripts/add.ts:206–223` | A subprocess failure leaves files in place. A later installation can omit migration generation because no table file is considered newly written. | Force `db:generate` to fail in a disposable project after writing its files. Repeat installation and inspect the migration plan. | Keep an incomplete-install journal and independently verify required migrations. |
| 54 | **Medium, confirmed.** `S/scripts/add.ts:70–81,114–129` | Existing incompatible dependency versions are preserved silently, and some valid import spellings are undiscovered. | Supply an incompatible package version and a synthetic single-quoted relative import. Inspect the plan. | Validate incompatible settings and use a syntax-aware import scan or explicit dependency metadata. |
| 55 | **Medium, confirmed.** `R/uploads:41–45,107–110`, `I/files/store.server.ts:1–15`, `S/scripts/add.ts:145–150` | Upload installation encounters an existing incompatible file in both AI applications. | Compare the generated uploads target with the existing file or run a dry plan in disposable copies of C and A. | Give upload signing its own path, such as `features/uploads`, and add an integration fixture for existing AI files. |
| 56 | **Medium, confirmed.** `scripts/add.test.ts:24–28`, `scripts/gate.ts:55–68`, `templates.json:226–238,273–284,307–319,342–355` | The recipe branch of the regular gate omits the two AI application templates. | Enumerate the templates selected by `shared.includes("fullstack")` and compare against `docs/blocks.md:74`. | Select explicit supported recipe targets independently of which shared file groups they receive. |
| 57 | **Medium, confirmed.** `scripts/images.ts:42–57`, `scripts/recipes.ts:10–14`, `R/access:683–713`, `R/holds:359–366`, `R/selling:3048–3055` | The real PostgreSQL image runner scans original template source trees, leaving installed recipe race tests outside that run. | Print the discovered test list from an equivalent read-only scan and compare with the generated block files. | Run the real-database group against temporary installed projects and fail if expected race tests are skipped. |
| 58 | **Medium, conditional.** `S/scripts/migrate.ts:11–18`, `R/holds:96–102` | Adding a constraint to an existing populated table can block deployment and application traffic without a bounded lock wait. | In a disposable PostgreSQL database hold a transaction on a populated claims table and run the migration on another connection. | Set lock and statement timeouts, classify high-impact migrations, and test upgrades with realistic data. |
| 59 | **Medium, confirmed.** `S/scripts/add.ts:179–194,202–223`, `R/history:9,85–88`, `R/limits:84–87` | A block can declare retention while the executable retention registry or clock is absent. The preview also cannot show all generated side effects. | Install history alone in a blank project and inspect whether anything will call its cleanup. Compare the dry plan with generated migration, metadata and lockfile changes. | Report retention as inactive until scheduled. Include generated consequences in the plan. |
| 60 | **Medium, confirmed.** `scripts/lib.ts:44–47`, `scripts/gate.ts:13–30,84–93` | Changing a source generator alone can leave the template test selection empty, although generated customer projects may change. | Pass a change list containing only `scripts/new.ts` to `affected` and inspect the selected templates. | Map generator and shared control-file changes to affected generated-project tests. |

### Additional issues I suspect and would investigate

These have weaker evidence or depend on deployment details. I would not publish them as confirmed vulnerabilities.

| Concern | Evidence | Test needed |
|---|---|---|
| Concurrent helper creation can exceed the intended maximum. | `D.f/team/ask.server.ts:22–30`, `D.f/team/store.server.ts:67–86` | Start sibling workers near the shared limit and synchronize their checks before creation. |
| Sandbox registry network access may remain available longer than intended after an orchestrator crash. | `shared/engine/src/server/sandbox.server.ts:145–198` | Interrupt the controller after enabling the registry policy and inspect the resulting network policy through an independent test controller. |
| A generic webhook endpoint can consume excessive memory before validating a request. | `R/webhooks:82–85`, `R/selling:887–892`, `D/src/app.ts:80–87` | Verify actual request limits on each supported host, including streamed requests. The shared Caddy deployment has its own bound in `S/deploy/Caddyfile:9–15`. |
| Shared account and model limits may become hot rows under load. | `I/usage/store.server.ts:49–89`, `R/limits:59–73` | Measure separate client connections at increasing concurrency and record lock wait time. |
| API response filtering can expose unusual thrown non-Error values. | `S/src/lib/expected.ts:10–12`, `T/src/start.ts:38–46` | Exercise non-Error exceptions through the actual production framework serializer, including redirects. |
| A stale task's charge from yesterday may interact incorrectly with expiry and cleanup of its accounting groups. | `D.f/tasks/store.server.ts:274–300`, `I/usage/store.server.ts:167–182` | Exercise a delayed provider result across cleanup, window rollover and a restarted worker. |

The immediate priority is findings 1, 2, 7–8, 10–20 and 51–52. Several can be corrected without adopting any of the broader architecture proposals.

---

# Missing primitives

The ranking below is an engineering estimate for small commercial applications, client websites with accounts, subscriptions and AI features. It is not a measured survey of product frequency.

I ranked the combination of how often the need arises and how costly or easy it is to get wrong.

Some belong inside an existing block. A new installation command is a separate decision.

| Rank | Primitive | Frequency / error risk | Smallest useful boundary, tables and functions | Builds on | Leave to the developer |
|---|---|---|---|---|---|
| 1 | **Repeatable commands** | Very high / very high | `commands(actor, operation, request_id, digest, result_ref, created_at)`. `executeOnce`, `previousResult`, `rejectConflict`. | Database and existing transaction pattern | Which operations need receipts, response retention and business meaning |
| 2 | **Account lifecycle** | Very high / very high | Registered deletion checks, `account_actions` when durable work is necessary. `canDelete`, `requestDeletion`, `exportAccount`, `finishDeletion`. | Accounts, jobs, history | Legal obligations, billing settlement, customer-specific retention |
| 3 | **Authorized identity and resource access** | Very high / very high | Trusted `Actor`, `ownerOfUser`, `ownersFor`, `requireActive`, `requireMember`. Usually no new table. | Accounts, teams, staff, public API | Business permissions and exceptional delegation |
| 4 | **Team lifecycle** | High / very high | Extend existing members and invitations. `transferOwnership`, `leaveTeam`, `removeMember`, `revokeInvite`, `expireInvites`. | Teams, history, access | Custom roles, organization hierarchy, enterprise identity |
| 5 | **Owned files** | Very high / high | `files(id, owner, key, state, size, type, created_at)`. `beginUpload`, `confirmUpload`, `download`, `remove`, `removeAbandoned`. | Uploads, jobs, limits, history | Media processing rules, scanning provider, collaboration permissions |
| 6 | **Reliable external effects** | High / very high | Optional `effects(id, owner, kind, state, provider_ref, attempted_at)`. `beginEffect`, `confirmEffect`, `markUnknown`, `reconcile`. | Jobs, webhooks, history | Provider-specific reconciliation and human decision rules |
| 7 | **Notification preferences and delivery** | High / high | `preferences`, `deliveries`, optional `suppression`. `maySend`, `notify`, `recordDelivery`, `suppressAddress`. | Notices, agreed, jobs, SMTP, webhooks | Marketing strategy, campaigns and content |
| 8 | **Optimistic concurrency** | Very high / high | A version column and conditional mutation pattern. `updateIfVersion`, typed conflict response, refresh-and-retry UI. | Existing tables and HTTP pattern | How two conflicting edits are merged |
| 9 | **Retention and data inventory** | High / very high | Per-feature declarations, bounded cleanup queries, optional `cleanup_runs`. `sweep`, `explainRetention`, `reportOverdue`. | Jobs, history, watch | Retention duration, exceptions and jurisdiction-specific policy |
| 10 | **Background-work administration** | High / high | Read-only queue view, `attempts` when history is needed, `inspect`, `retrySafe`, `resolveUnknown`, `cancel`. | Jobs, staff, history, watch | Queue priorities and bespoke operational procedures |
| 11 | **Scoped API credentials** | High / high | Extend `api_keys` with scopes, expiry, last use, rotation and revocation. `issue`, `authenticate`, `rotate`, `revoke`. | Public API, limits, staff, history | OAuth integrations and enterprise authorization |
| 12 | **Entitlement explanation** | High in paid products / high | Read-only views over grants and allocations. `explainAccess`, `explainBalance`, `sourcesFor`, `statement`. | Access, selling, history | Pricing, goodwill policies, plan names |
| 13 | **Billing reconciliation and requests** | High in paid products / very high | `withdrawals`, `refunds`, `provider_checkpoints`. `requestRefund`, `reconcilePurchase`, `resumeEvents`, `reviewRequest`. | Selling, jobs, webhooks, watch | Accounting integration, manual review policy and taxes |
| 14 | **Import and export lifecycle** | Medium-high / high | `imports`, `import_failures`, optionally temporary staged records. `preview`, `validate`, `apply`, `export`, `resume`. | Lists, jobs, owned files | Mapping customer records and resolving domain-specific duplicates |
| 15 | **Saved progress and drafts** | High / medium | `drafts(owner, subject, version, data, updated_at)`. `saveDraft`, `restore`, `discard`, `publish`. | Accounts, optimistic concurrency | Domain validation and conflict resolution |
| 16 | **Expiring delegated links** | High / high | `links(id, token_hash, purpose, subject, recipient, expires_at, used_at)`. `issueLink`, `inspect`, `redeem`, `revoke`. | Accounts, access, jobs, limits | Which powers may be delegated and whether a link is transferable |
| 17 | **Provider health and reconciliation status** | Medium-high / high | `provider_checks`, checkpoint age, last successful event and oldest unresolved effect. `recordCheck`, `health`, `alertIfStale`. | Watch, jobs, faults | Provider-specific thresholds and escalation |
| 18 | **Per-customer operating limits** | Medium / high | `usage_windows` keyed by a structured subject and operation. `reserve`, `settle`, `release`, `remaining`. | Limits, access, AI usage patterns | Which resources are chargeable and how the product prices them |

### The owned-file block deserves special attention

This would be my first genuinely new customer-facing block.

The existing uploads recipe is honest about stopping at signing. `R/uploads:20–25`. It already supplies useful signing code and tests. `R/uploads:66–104,107–137`.

What almost every adopter will independently need is the surrounding lifecycle.

```ts
const pending = await beginUpload(db, actor, {
  name,
  type,
  size,
})

await uploadToStore(pending.uploadUrl, file)

const saved = await confirmUpload(db, actor, {
  fileId: pending.id,
})

const url = await downloadFile(db, actor, {
  fileId: saved.id,
})
```

The server should establish the storage name, permitted size, owner, expiry and state. Confirmation checks the actual object through the storage service. A completed file should have a stable protected identity.

Presigned S3 URLs can be reused during their validity period and an upload to an existing key can replace that object. The [AWS documentation](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) makes this explicit.

For that reason, a durable file record should avoid treating an upload URL's temporary key as immutable proof of the accepted object. Use versioned identity, a conditional finalization operation, or an immutable destination.

The developer should decide whether the file needs transformations, malware inspection, legal review or publication.

### Which missing primitives should remain patterns?

These do not yet justify independent installations.

- Optimistic concurrency.
- Resource authorization predicates.
- Cursor validation.
- Monetary and timestamp types.
- Diagnostic redaction.
- Mutation result conventions.
- Form pending and error behavior.
- Migration lock timeouts.

Supply them as tiny functions, conventions or worked examples with tests.

### What I would not build

1. **A runtime plugin framework.** The independence of copied code is a core advantage.
2. **A universal event bus.** A local transaction and a job solve most current needs.
3. **A provider abstraction for hypothetical interchangeable billing providers.** Keep provider facts narrow. Build a second implementation only for a named need.
4. **A general-purpose authorization language.** Begin with SQL predicates and explicit actor authority.
5. **A new ORM or migration engine.** Add checks and upgrade fixtures around the existing tools.
6. **A universal payment, wallet or accounting ledger.** Credits, provider charges and money held for other people carry different obligations.
7. **A comprehensive workflow engine as a separate product.** Apply a replacement test against existing engines before extending the current one that far.
8. **A complete email marketing system.** Delivery preferences, consent and suppression are sufficient initial boundaries.
9. **A full calendar synchronization engine.** Start with a specific read-only busy-time integration when a customer requires it.
10. **A course platform, marketplace, hotel system or rental platform.** Those are products assembled from primitives, each with substantial policy decisions.
11. **A competing general component library.** Invest in reusable behavior specific to your own feature interfaces.
12. **More full-stack frameworks.** The existing compatibility claims already exceed the current automated proof.
13. **An automatic updater that overwrites customer code.** Produce reliable comparison and verification first.
14. **A large centralized control plane for all deployed customer applications.** This would introduce a new trust, privacy and availability dependency.

---

# Road map

Each step below should be independently useful and independently releasable. The sequence is deliberate.

## Phase 1 — Correct the promises that can cost somebody money or authority

| Step | Deliverable | Proof required |
|---|---|---|
| 1 | Stop idle hosted agent continuations. | Empty clock invocation schedules no new function. Pending work still resumes. |
| 2 | Correct the spending example and make it executable. | Two submissions produce one credit movement, job and history line. |
| 3 | Fix the booking deadline, staff version check, holder identity and hidden selection. | Delayed clock, changed time, unrelated holder and mobile day-switch fixtures all pass. |
| 4 | Fix suspension across API keys and final-owner account deletion. | Authorization suite passes before and after suspension, restoration and attempted deletion. |
| 5 | Restrict the incident agent to authorized callers and applications. | Two independent dummy apps cannot invoke each other's operations. |
| 6 | Enforce current tool policy and execution compatibility on resumed work. | A previously approved fake tool cannot run after an incompatible or denied change. |
| 7 | Correct checkout exclusivity and uncertain checkout replacement. | Transaction-barrier tests show at most one payable exclusive purchase. |
| 8 | Separate payer authority, recipient access and withdrawal requests. | Guest, gift and signed-in purchase fixtures establish the intended rights independently. |
| 9 | Correct monthly credit boundaries, refund pagination and outage recovery. | Annual plan and large invoice-history tests pass, including a four-day missed-event fixture. |
| 10 | Suppress example products without fulfillment and fix ambiguous failure handling. | Every visible purchasable product changes a real capability and each uncertain external action has a visible resolution. |

I would issue correction notices for affected copies with these releases.

## Phase 2 — Make the proof match the supported product

| Step | Deliverable | Proof required |
|---|---|---|
| 11 | Explicit target compatibility per recipe. | An automated report contains all 23 blocks and all four advertised application targets, including explicit unsupported cases. |
| 12 | Resolve uploads and AI files naming conflict. | All four variants install successfully in isolated generated copies. |
| 13 | Real PostgreSQL race tests for installed recipes. | The gate reports the expected test names and connection mode. A removed exclusion constraint causes failure. |
| 14 | Cross-feature fixtures. | Teams plus staff plus public API, access plus selling plus jobs, and agents plus operations are exercised together. |
| 15 | Previous-release database upgrade fixture. | Old data, existing jobs and active purchases survive a migration and continue to satisfy their promises. |
| 16 | Hosted capability matrix. | Each advertised target has dated evidence for build, smoke test, background work and relevant recovery. |

## Phase 3 — Make ownership of copied code sustainable

| Step | Deliverable | Proof required |
|---|---|---|
| 17 | Installer preflight rejects all unresolved edits before writing. | Missing anchors, incompatible files and incompatible settings leave an identical file tree. |
| 18 | Migration identity and actual constraint verification. | An empty file with the correct suffix fails installation checks. |
| 19 | Installation provenance and resumable post-processing. | Interrupt and resume every installation phase without losing local edits or required migrations. |
| 20 | `blocks status` and `blocks diff`. | Reproduce an earlier payment correction against an independently customized application. |
| 21 | Machine-readable promise and impact inventory. | Asking which callers depend on credit behavior returns the affected tests, integrations and durable payloads. |
| 22 | Structured release advisories. | An older copy can determine whether a correction applies and run its corresponding regression test. |

## Phase 4 — Complete the frequently needed lifecycle

| Step | Deliverable | Proof required |
|---|---|---|
| 23 | Durable command receipts and safe partial credit adjustments. | Concurrent and repeated adjustments preserve balances and exact business outcomes. |
| 24 | Account deletion registration and bounded data cleanup. | An account with teams, purchases, files and queued work is either safely refused or completely processed according to policy. |
| 25 | Complete team management. | Ownership transfer, simultaneous departure, revoked invitations and expired invitations are tested. |
| 26 | Owned-file lifecycle. | A file cannot be confirmed, downloaded or deleted by another owner. Interrupted uploads are removed. |
| 27 | Safe job administration and provider reconciliation. | Operators can distinguish a failed notification from an uncertain financial effect. |
| 28 | Off-host backup and restore exercise. | A clean deployment can be reconstructed from a backup, migrated and checked without repeating completed external actions. |

## Phase 5 — Make a feature as easy to assemble on screen as on the server

| Step | Deliverable | Proof required |
|---|---|---|
| 29 | Shared pending, error, confirmation, status and empty-state components. | Reused by at least two existing features, with keyboard and translated-state tests. |
| 30 | Complete team, profile and API key pages. | A developer can install and use the feature in both frameworks without completing undocumented wiring. |
| 31 | Staff, notices, grant explanation and background-work pages. | A support person can explain and safely resolve representative issues using the interface. |
| 32 | Fixture-driven feature gallery. | Every meaningful state is visible in both languages and themes without a live provider account. |

### A release criterion I would add

Before calling a substantial new block complete, give it to a developer or coding agent unfamiliar with its implementation.

Ask them to do one realistic extension.

For example:

> Add a second person to the booking offer, introduce a required approval for one category and send the guest a different reminder.

Measure:

- Whether they find the correct files.
- Whether the tests reveal an incorrect implementation.
- How many unrelated files they have to edit.
- Whether the extension introduces another source of truth.
- Whether the next upstream correction remains understandable.

This directly tests the purpose of the repository expressed in `wiki/decisions.md:238–248`.

It is a better measure of success than the number of installed blocks.

---

# What I did not read or could not verify

I examined the requested architecture and decision material, the README and agent guidance for all ten templates, the installation and synchronization machinery, and all 23 recipe documents at varying depths.

I read the ten specifically requested recipes through their implementation, SQL and test sections. I inspected primary source files in all ten templates and concentrated on the full-stack and AI systems. I examined the relevant implementation and test paths in all 18 supplied reference projects.

There are limits to the evidence.

- I did not read every source file, every historical research report, every dependency or every line of every reference repository.
- I reviewed the larger specifications and repeated template guides selectively across their relevant sections.
- I did not execute builds, migrations, browser suites, Docker, real PostgreSQL races, the Stripe stand-in or live provider interactions because of the requested read-only boundary.
- The concurrency findings are based on executable code and identified transaction interleavings. They still need deterministic runtime confirmation.
- I did not independently reproduce the repository's published benchmark results.
- I could verify several current versions through official release sources. Some registry endpoints were unavailable, including several framework and AI package queries. I have avoided claiming that every pinned dependency is current.
- I did not verify an actual Vercel deployment, a production gVisor runner, Cloudflare connection handling, external calendar behavior or a live disaster recovery exercise.
- The legal treatment of customer withdrawals, invoices, consent and retention depends on the product and jurisdiction. The recommendations here concern implementation authority, durable records and safe recovery. They do not establish legal compliance.

No project files or log entries were changed.

# Questions I would ask the owner

These would affect the priorities after the immediate corrections.

1. **Who maintains a copied application after its first year?** Is the owner of the collection expected to publish corrections, or also help customers apply them?
2. **What is the smallest production guarantee you want to make?** A tested starting point, a maintained implementation of specific business invariants, or a supported production platform?
3. **How many independent real products have used each block?** I would use this evidence to decide which defaults are genuinely common.
4. **Can two unrelated customers share the same agent service?** This determines whether caller-level resource restrictions are mandatory or whether deployment isolation is sufficient.
5. **Which financial guarantee matters most?** Preventing customers from exceeding purchased usage, preventing the operator from exceeding an AI budget, or explaining every cent of provider expenditure?
6. **How much divergence between two copied projects is expected?** This determines how much investment in three-way comparison and automated migration assistance will pay off.
7. **Which hosts receive a real production commitment?** Supporting five deployment targets at build time and supporting their recovery behavior are different maintenance commitments.
8. **What is the intended maximum amount of business logic in a block?** I would use the first customer's need to replace a policy as a signal to expose that policy more clearly.
9. **Which extension should a competent coding agent be able to complete without asking for help?** Make those tasks acceptance tests for the collection itself.
10. **Would you accept fewer new blocks over the next few releases in exchange for being able to prove that existing ones remain correct together?**

My recommendation is yes.

**Keep the ownership model, the small starting points, the ordinary database functions and the independent deployments. Put the next substantial engineering investment into repeatability, authorization, recovery, upgrade evidence and complete user-facing states.** Those are the parts that will determine whether somebody is still glad they chose this collection a year after copying it.

---

# Our tests

In a project from `5-tanstack-start-fullstack --blank` with `bun run add access jobs history booking staff public-api teams ops`.

```ts title="src/claims.test.ts"
import { beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "./server/db.server.ts";
import { openPglite } from "./server/pglite.server.ts";
import { user, session } from "./features/account/tables.server.ts";
import { give, giveBack, has, left, spend } from "./features/access/store.server.ts";
import { later, runJobs } from "./features/jobs/store.server.ts";
import { jobs } from "./features/jobs/tables.server.ts";
import { hold } from "./features/holds/store.server.ts";
import { claims } from "./features/holds/tables.server.ts";
import { offers, offerOf } from "./features/booking/offers.ts";
import * as B from "./features/booking/store.server.ts";
import { freeTimes } from "./features/booking/times.server.ts";
import { bookings } from "./features/booking/tables.server.ts";
import { staff } from "./features/staff/tables.server.ts";
import { suspend } from "./features/staff/store.server.ts";
import { createKey, personOf } from "./features/api/store.server.ts";
import { createTeam, invite } from "./features/teams/store.server.ts";
import { ListSearch, projectsOf } from "./features/teams/list.server.ts";
import { invitations, members, teams } from "./features/teams/tables.server.ts";
import { retryJobs } from "./features/ops/repairs.server.ts";
let db: Db; const uid = () => crypto.randomUUID();
beforeEach(async () => { db = (await openPglite("memory")) as Db;
  for (const id of ["ada", "bob", "staff"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com`, emailVerified: true });
  await db.insert(staff).values({ id: "staff" }); });
const guest = (id: string, starts: Date) => ({ id, starts, name: "Ada", email: "ada@example.com", note: "" });
const free = async () => (await freeTimes(db, offerOf("call"))) as Date[];
const at = (x: any) => new Date(x.starts ?? x);

test("02 the example of blocks.md, run twice, starts the work once", async () => {
  await give(db, "g", "user:ada", { credits: { picture: 5 } }); const id = uid();
  const once = () => db.transaction(async (tx) => { await spend(tx, id, "user:ada", "picture", 1); await later(tx, "mail", { id }); });
  await once(); await once(); expect([await left(db, "user:ada", "picture"), await db.$count(jobs)]).toEqual([4, 1]);
});
test("21 a partial give-back, sent twice, gives back once", async () => {
  await give(db, "g", "user:ada", { credits: { c: 10 } }); const id = uid(); await spend(db, id, "user:ada", "c", 8);
  await giveBack(db, id, 5); await giveBack(db, id, 5); expect(await left(db, "user:ada", "c")).toBe(7);
});
test("22 credits of a grant that starts tomorrow can't be spent today", async () => {
  await give(db, "g", "user:ada", { access: ["x"], credits: { c: 3 }, starts: new Date(Date.now() + 864e5) });
  expect([await has(db, ["user:ada"], "x"), await left(db, "user:ada", "c")]).toEqual([false, 0]);
});
test("05 a seat that is older than 90 days can be given back", async () => {
  await give(db, "g", "team:t", { credits: { seat: 1 } }); const id = uid(); await spend(db, id, "team:t", "seat", 1);
  await db.execute(sql`update spent set created_at = now() - interval '91 days'`);
  const { keep } = (await import("./server/keep.ts")) as any; void keep;
  await db.execute(sql`delete from spent where created_at < now() - interval '90 days'`);
  await giveBack(db, id); expect(await left(db, "team:t", "seat")).toBe(1);
});
test("06 the same booking id with another time isn't answered with 'booked'", async () => {
  const [a, , , d] = (await free()).map(at); const id = uid(); await B.book(db, "call", guest(id, a!), { locale: "en" });
  const second = await B.book(db, "call", guest(id, d!), { locale: "en" }).catch(() => "refused");
  const [row] = await db.select().from(bookings); expect([second, row!.starts.getTime()]).toEqual(["refused", a!.getTime()]);
});
test("08a an unanswered request is over at its deadline, also when no job runs", async () => {
  (offers.call as any).asks = true; const id = uid(); const t = at((await free())[20]);
  await B.book(db, "call", guest(id, t), { locale: "en" }); (offers.call as any).asks = false;
  await db.update(bookings).set({ until: sql`now() - interval '1 hour'` });
  await B.decide(db, "staff", { act: "accept", id }).catch(() => {});
  expect((await db.select().from(bookings))[0]!.state).not.toBe("booked");
});
test("07 staff can't take away what another feature holds", async () => {
  const loan = uid(); await hold(db, loan, [{ key: "drill" }], { starts: new Date(), ends: new Date(Date.now() + 864e5) });
  await B.decide(db, "staff", { act: "open", id: loan }).catch(() => {}); expect(await db.$count(claims)).toBe(1);
});
test("23 asking for zero of something doesn't silently hold nothing", async () => {
  const h = uid(); await expect(hold(db, h, [{ key: "drill", count: 0 }], { starts: new Date(), ends: new Date(Date.now() + 1e6) })).rejects.toThrow();
});
test("14 a suspended person's API key stops working", async () => {
  const key = await createKey(db, "ada", "k"); const ask = () => personOf(db, new Request("http://x", { headers: { authorization: `Bearer ${key}` } }));
  expect(await ask()).toBe("ada"); expect(await suspend(db, "staff", "ada", "spam")).toBe(true); expect(await ask()).toBeNull();
});
test("15 the last owner can't leave a team behind", async () => {
  await createTeam(db, "ada", "Ink"); await db.delete(user).where(eq(user.id, "ada")).catch(() => {});
  expect((await db.$count(teams)) === 0 || (await db.$count(members)) > 0).toBe(true);
});
test("34 a second invitation takes the place of the first", async () => {
  const t: any = await createTeam(db, "ada", "Ink"); const id = t.id ?? t; await invite(db, "ada", id, "bob@example.com"); await invite(db, "ada", id, "bob@example.com");
  expect(await db.$count(invitations)).toBe(1);
});
test("37 a broken cursor is ignored or refused, and no database error", async () => {
  const t: any = await createTeam(db, "ada", "Ink"); const p = ListSearch.safeParse({ after: `1700000000000.${"-".repeat(36)}` });
  const p2 = ListSearch.safeParse({ after: `1700000000000_${"-".repeat(36)}` });
  for (const one of [p, p2]) if (one.success) await projectsOf(db, "ada", t.id ?? t, one.data as any);
});
test("16 'try again' leaves a job alone that somebody works on", async () => {
  await later(db, "mail", {}); await runJobs(db, { mail: () => Promise.reject(new Error("no")) } as any); await db.update(jobs).set({ runAt: sql`now()` });
  let starts = 0; let go = () => {}; const wait = new Promise<void>((d) => (go = d));
  const work = { mail: async () => { starts++; if (starts === 1) await wait; } } as any;
  const first = runJobs(db, work); await Bun.sleep(100); await retryJobs.run(db); await runJobs(db, work); go(); await first; expect(starts).toBe(1);
});
```

With an empty Postgres in `RACE_URL`:

```ts title="src/claims2.test.ts"
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js"; import { migrate } from "drizzle-orm/postgres-js/migrator"; import postgres from "postgres";
import type { Db } from "./server/db.server.ts"; import { give, spend } from "./features/access/store.server.ts"; import { spent } from "./features/access/tables.server.ts";
import { hold } from "./features/holds/store.server.ts"; import { claims } from "./features/holds/tables.server.ts";
const c = postgres(process.env.RACE_URL!, { max: 4, onnotice: () => {} }); const db = drizzle({ client: c }) as unknown as Db; await migrate(db as any, { migrationsFolder: "drizzle" });
test("03 one id can be spent once, also from two pools at the same moment", async () => {
  await give(db, "a", "user:ada", { credits: { x: 1 } }); await give(db, "b", "user:bob", { credits: { x: 1 } }); const id = crypto.randomUUID(); let second: unknown;
  await db.transaction(async (tx) => { await spend(tx as any, id, "user:ada", "x", 1); second = await spend(db, id, "user:bob", "x", 1).catch(() => "refused"); });
  expect([second, await db.$count(spent)]).toEqual([false, 1]);
});
test("09 a holder that asks for two different things at once ends up with one of them", async () => {
  const h = crypto.randomUUID(); const p = { starts: new Date(), ends: new Date(Date.now() + 1e6) };
  await db.transaction(async (tx) => { await hold(tx as any, h, [{ key: "a" }], p); await Promise.race([hold(db, h, [{ key: "b" }], p), Bun.sleep(1500)]); });
  await Bun.sleep(300); expect(await db.$count(claims)).toBe(1);
});
```

In a project from `7-ai-agents --blank`:

```ts title="src/loop.test.ts"
import { expect, test } from "bun:test";
test("01 an empty clock calls nobody", async () => {
  let calls = 0; const s = Bun.serve({ port: 0, fetch: () => (calls++, new Response("{}")) });
  process.env.VERCEL = "1"; process.env.CRON_SECRET = "right-secret-right-secret-right-s"; process.env.SITE_URL = s.url.origin;
  const { answerClock } = await import("./features/runs/start.server.ts"); const { openPglite } = await import("./server/pglite.server.ts");
  const db = await openPglite("memory"); const w: Promise<unknown>[] = [];
  const r = Object.assign(new Request("http://localhost/api/runs", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }), { waitUntil: (p: Promise<unknown>) => w.push(p) });
  expect((await answerClock(r, () => Promise.resolve(db) as any, process.env.CRON_SECRET)).status).toBe(200); await Promise.all(w); s.stop(true); expect(calls).toBe(0);
});
```
