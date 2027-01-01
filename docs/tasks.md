# Tasks

What has to change, in the order in which we do it. Written 31 December 2026 from [the review by Astra and our check of it](research/review-by-astra-2026-12-31.md), and from what was still open before.

**The goal of all of it:** a block keeps its promise also together with others, when something is sent twice, when a server dies in the middle, and in a copy that is a year old. Until milestone 3 is done we build no new block.

## How to work with this list

The cards are in [`tasks.json`](tasks.json). The board and the list below are written from it, so change them there.

```sh
bun run tasks                     # the board: what is being done, what can start
bun run tasks show 1.9            # one card
bun run tasks move 1.9 doing      # another column
bun run tasks move 1.9 built "abc1234, both pools at once on Postgres"
```

| Column | A card is here when |
| --- | --- |
| Next | nothing stands in its way. Take the first one |
| Doing | somebody works on it. Three at most |
| Waiting | a person has to decide or allow something, and the card says what |
| Built | the test passes and it is committed, but it isn't on `main` yet |
| Done | it is on `main`, the documents are true again, and the release notes tell owners of a copy what to do |
| Dropped | the finding was wrong or we decided against it, and the card says why |

- **Test first.** Write the test of the task, see it fail, then mend. The tests for everything marked "seen" stand at the end of the review. When the test of a card marked "not checked" passes at once, the finding was wrong: drop it and say so.
- **One milestone is one or two pushes.** A push tests everything it touches and can deploy ten projects.
- **A new card** is written into the JSON, at the place where it belongs in the order. Then `bun run tasks`.
- Change a block in `shared/`, then `bun scripts/blocks.ts` and `bun run sync`.

| Sign | Meaning |
| --- | --- |
| seen | We ran it, and it goes wrong |
| read | The code says so, nobody has run it |
| not checked | Only Astra says so |
| S, M, L | Up to a few files · one block or template · several of them |
| #12 | The number in Astra's list of faults |

<!-- tasks:start, written by scripts/tasks.ts -->

## The board

| Next (8) | Doing (0) | Waiting for a person (8) | Built, not on main (2) | Done (127 of 156) |
| --- | --- | --- | --- | --- |
| **10.2** Old jobs meet new code<br><br>**10.3** A passage and its file have one owner<br><br>**10.4** A command that started is written down first<br><br>**10.19** A call is in the books once<br><br>**10.18** A table of owners<br><br>and 3 more |   | **3.7** Corrections as data<br><br>**4.10** Which messages somebody wants, and addresses that bounce<br><br>**4.12** Bringing data in and out<br><br>**9.1** Try what is not proven<br><br>**9.2** Booking: calendars, nights, answers by mail<br><br>and 3 more | **8.1** Update Vite, Astro and Better Auth<br><br>**10.1** What the second opinion found | **2.7** An old copy can be updated<br><br>**2.12** Who could want what, door by door<br><br>**4.6** Two people change the same thing<br><br>**4.9** Why do I have this?<br><br>**4.11** An action outside that must not happen twice<br><br>and 122 more |

| | Milestone | Done | Built |
| --- | --- | --- | --- |
| 1 | Mend what is wrong | 59 of 59 |   |
| 2 | Prove what we promise | 12 of 12 |   |
| 3 | A copy that stays healthy | 11 of 12 |   |
| 4 | The parts that every product needs | 13 of 15 |   |
| 5 | As easy on the screen as on the server | 12 of 12 |   |
| 6 | Agents | 10 of 10 |   |
| 7 | Large files, when we are in them anyway | 7 of 7 |   |
| 8 | Versions to look at | 2 of 3 | 1 |
| 9 | Open from before | 1 of 5 |   |
| 10 | Companies, heavy work, and several services | 0 of 21 | 1 |

## 1. Mend what is wrong

### 1a. First, because it costs money or lets somebody in

- ☑ **1.1 The clock on Vercel stops when there is nothing to do.** `7-ai-agents`, `runs/start.server.ts`: `answerClock` always calls `moveOn`, and that calls the clock again. Call the next function only when runs or commands wait that this one can't take. *Proof:* an empty clock calls nobody, and with more work than one function can do the next one is called once. (#1, seen, S) *Done, 2026-12-31:* clock.test.ts in 7-ai-agents: seen failing, passes now
- ☑ **1.2 Suspended means everywhere.** `personOf` in `public-api` asks whether the account is suspended, and so does everything else that works in somebody's name without a session: jobs, tools, `agents`. `public-api` must work without `staff` too. *Proof:* the key stops with the suspension and works again after `restore`. (#14, seen, M) *Done, 2026-12-31:* staff, public-api and the apps and schedules of 7-ai-agents ask mayAct. Tests in all three. What had begun before is finished
- ☑ **1.3 A team is never left without an owner.** `bun run add teams` connects `onlyOwnedBy` with the deleting of an account by itself, and the last owner is decided under a lock. *Proof:* deleting is refused with a sentence, also when two owners leave at the same moment. (#15, seen, M) *Done, 2026-12-31:* leaveTeams with a lock, on Postgres 20 rounds of two owners at once; without the lock the test fails
- ☑ **1.4 A caller of the agent service may only do what is meant for it.** A key gets the names of its agents, and the app it may repair. Without the list it keeps all agents except those that reach other apps. *Proof:* two apps with `ops`, and neither can start a repair of the other. (#17, read, M, decision D-2) *Done, 2026-12-31:* app.test.ts and incident.test.ts, also by way of a helper. Migration 0007 tried on an old database
- ☑ **1.5 A webhook without a secret is refused.** `signed` takes an empty secret today, and then anybody can sign. Stop the start when it is missing, and limit how much is read. *Proof:* an event that is signed with nothing gets 401. (#39, read, S) *Done, 2026-12-31:* http.test.ts, seen failing first. Both frameworks
- ☑ **1.6 The portal of a guest's subscription asks who pays.** Whoever has the link gets what was bought, but the customer portal opens only for the address that paid. *Proof:* another account opens the link, may use it, and can't open the portal. (#12, read, M, decision D-1) *Done, 2026-12-31:* selling.test.ts, both frameworks. Also the card of a guest in the next checkout

### 1b. Credits and rights

- ☑ **1.7 The example in `docs/blocks.md` is right when it is sent twice.** `if (!(await spend(…))) return;`. It becomes a test, see 2.6. (#2, seen, S) *Done, 2026-12-31:* docs/blocks.md. A test that runs the example comes with 2.6
- ☑ **1.8 `spend` can't be overlooked.** A call that ignores the answer should not pass the type check or the lint. Look at how `give` and `giveBack` are called in all blocks for the same mistake. (#2, S) *Done, 2026-12-31:* The work stands inside spend and runs once, so nobody has to look at the answer. The type asks for it, null says that there is none
- ☑ **1.9 One id is spent once, whichever pool it comes from.** A row for the id itself, unique, below it where the credits came from. *Proof:* on Postgres, two pools at once. (#3, seen, M) *Done, 2026-12-31:* access/race.test.ts on Postgres 17: one id at once for two kinds and two owners, 20 rounds
- ☑ **1.10 A partial give-back counts once.** Say how many were used in the end, and not how many come back. *Proof:* sent twice, the same result. (#21, seen, S) *Done, 2026-12-31:* giveBack(id, { used }) twice, the same result
- ☑ **1.11 A seat can be given back after a year.** `oldSpent` deletes only what can't come back any more. *Proof:* 91 days later. (#5, seen, S) *Done, 2026-12-31:* access.test.ts: after 365 days, and what can't come back is deleted
- ☑ **1.12 Credits start when their grant starts.** *Proof:* tomorrow's credits can't be spent today. (#22, seen, S) *Done, 2026-12-31:* access.test.ts: tomorrow's credits, today and in two days
- ☑ **1.13 Ending a source and giving something out of it wait for each other.** *Proof:* on Postgres, a refund during a `spend` with `then`. (#4, not checked, M) *Done, 2026-12-31:* race.test.ts, 20 rounds. With the other order of locks it fails

### 1c. Booking and holds

- ☑ **1.14 The same id with something else in it is refused.** `book` compares what was sent with what is stored. *Proof:* another time under the same id gives an error and not "booked". (#6, seen, S) *Done, 2026-12-31:* booking.test.ts: another time under the same id is refused, also after a move and after cancelling
- ☑ **1.15 A request without an answer ends at its deadline, also when no job runs.** `take` gives `until` to `hold`, `accept` claims again and refuses what is over. This is what `docs/booking.md` promises. *Proof:* the clock moves, no job runs, the time is free and accepting is refused. (#8, seen, M) *Done, 2026-12-31:* booking.test.ts: the deadline passes, no job runs, the time is free, accepting is refused, and the late job takes nothing from the next guest
- ☑ **1.16 Staff answer to what they saw.** The version of the booking goes along with every decision. *Proof:* a guest moves it, and the old page can't accept. (#24, read, S) *Done, 2026-12-31:* booking.test.ts: a guest moves it, the old page can neither accept nor cancel
- ☑ **1.17 Another day means no time is chosen.** The page clears the time when the day changes. *Proof:* a browser test: Monday, Tuesday, press the button. (#25, read, S) *Done, 2026-12-31:* booking.spec.ts in Chrome
- ☑ **1.18 Booking only touches its own claims.** What staff close is a table or a kind of its own, and an id from the page never names a holder. *Proof:* a loan of the same thing survives "open again". (#7, seen, M) *Done, 2026-12-31:* booking.test.ts: a loan of the same thing survives. Closings are a table of their own
- ☑ **1.19 A holder is locked before it changes.** *Proof:* on Postgres, two requests for two things, and it ends with one of them. (#9, seen, S) *Done, 2026-12-31:* holds/race.test.ts on Postgres, 20 rounds of two wishes at once
- ☑ **1.20 Numbers in a `Need` are checked, and one place says how many there are.** Zero throws. *Proof:* zero, minus one, and two offers that disagree. (#23, seen, S) *Done, 2026-12-31:* store.test.ts and booking.test.ts
- ☑ **1.21 What looks like spam doesn't take the times of guests.** A small number of such requests at once and a short deadline. (#26, read, S) *Done, 2026-12-31:* booking.test.ts: five at once for twelve hours, a normal guest still books

### 1d. Selling

- ☑ **1.22 Nobody can have two open checkouts for the same thing that both can be paid.** The unique rule also covers waiting, paid and late, and the old checkout is closed at Stripe before the new one exists. *Proof:* with the stand-in, one is paid while the other begins, and closing fails once. (#10, #11, not checked, M) *Done, 2026-12-31:* selling.test.ts: paid in one tab while the other begins, closing fails once, and a payment in the very last moment. Race on Postgres with 20 people. Not by a wider unique rule: that would refuse money that has arrived. With either order broken a test fails
- ☑ **1.23 The new month begins when the old one ends.** Give the next month a little early with its own start, or ask at the boundary. *Proof:* a yearly plan has credits in every minute around the turn. (#27, read, M, after 1.12) *Done, 2026-12-31:* selling.test.ts: 500 credits in each of the 181 minutes around the turn of a yearly plan
- ☑ **1.24 "Everything" reads every page.** Invoices and their payments go on after the first ten. *Proof:* eleven invoices. (#28, read, S) *Done, 2026-12-31:* selling.test.ts: twelve payments over four pages all go back
- ☑ **1.25 A long outage is caught up.** Remember up to which event we know everything, and ask from there, up to 30 days back. A single purchase is looked at again too. *Proof:* four days without an event, then a refund ends the access. (#30, read, M) *Done, 2026-12-31:* selling.test.ts: four days without clock and events, more than 30 days, and Stripe down in between
- ☑ **1.26 The watches ask the right question.** Does it give now what it promised, also in credits. *Proof:* a paid purchase with credits that are over is reported. (#32, read, S) *Done, 2026-12-31:* selling.test.ts: a missing right, credits that are over, and used up isn't over
- ☑ **1.27 A withdrawal is written down.** A row with name, address and state, so it isn't lost without `SELLING_TO`. Nothing that a stranger typed goes into a mail to somebody else. (#13, #33, read, M, decision D-1) *Done, 2026-12-31:* selling.test.ts: the row is there without SELLING_TO, a week without an answer is told, no link of a stranger goes into a mail
- ☑ **1.28 Old events of Stripe are deleted, and only those.** (#31, read, S, after 1.33) *Done, 2026-12-31:* selling.test.ts: stripe:… goes, shop:… stays
- ☑ **1.29 Say which ways of paying a subscription are supported.** "Active" and "paid" aren't the same with an invoice that is due later. (#29, read, S) *Done, 2026-12-31:* selling.md, Where it stops. And a new month whose card fails takes its credits back, in selling.test.ts
- ☑ **1.30 The shop sells only what the app gives.** In the AI templates `answers` can be bought and the chat doesn't use it. Leave it out there. (read, S) *Done, 2026-12-31:* A fresh 6-ai-chat with selling: whole check green, no answers for sale. The tests have products of their own

### 1e. Jobs, watches, webhooks, and the small ones

- ☑ **1.31 "Try again" leaves alone what is running.** `runAt` says when to try again and also who works on it. Give the work a time of its own. *Proof:* a repair during a job starts nothing. (#16, seen, M) *Done, 2026-12-31:* jobs/store.test.ts: 'try again' while it runs starts nothing. Without the hold the test fails
- ☑ **1.32 A repair is only for jobs that may happen twice.** Each kind says so. Money isn't tried again by an agent. (#16, S, after 1.31) *Done, 2026-12-31:* ops.test.ts: a refund stays for a person and is named. A kind has to say again = true
- ☑ **1.33 The id of an event belongs to its provider.** `(provider, id)` is the key, and every provider keeps its own as long as it needs. (#31, #39, read, S) *Done, 2026-12-31:* http.test.ts: two services, one id. No new column, the name is in front of the id
- ☑ **1.34 One watch can't stop the others,.** A new one is asked at once, and a slow old answer doesn't replace a newer one. (#40, #41, read, S) *Done, 2026-12-31:* watch.test.ts: a new one is asked at once, one that can't be told stops nobody, a slow old answer changes nothing
- ☑ **1.35 `runJobs` counts only what it finished itself.** (#42, read, S) *Done, 2026-12-31:* jobs/store.test.ts: a job that another server took over isn't counted
- ☑ **1.36 The words about mail are true.** It can arrive twice when an answer gets lost and more than 24 hours pass. Take "never sends twice" out of the code. (#43, read, S) *Done, 2026-12-31:* jobs.server.ts says when two mails can arrive
- ☑ **1.37 An error that is told says less.** Only the kind and the place go to a channel or a model, the whole text stays in the log. *Proof:* a name without quotes doesn't get out. (#44, read, M) *Done, 2026-12-31:* faults.test.ts and ops.test.ts: Ada Kern without quotes gets out neither to the chat nor to the door
- ☑ **1.38 Teams: one open invitation per address,.** The old one stops, and those that are over are deleted. (#34, seen, S) *Done, 2026-12-31:* teams/store.test.ts: the first link stops, old ones are gone. Unique in the database
- ☑ **1.39 Teams: the right is asked in the same statement that writes.** `createProject` and `invite`, like `renameProject` does it. (#35, read, S) *Done, 2026-12-31:* teams/race.test.ts on Postgres: whoever is being taken out makes nothing any more. Without the lock it fails
- ☑ **1.40 Teams: joining needs a confirmed address.** Say what happens without mail. (#36, read, S) *Done, 2026-12-31:* teams/store.test.ts: an address that isn't confirmed doesn't get in, and the invitation isn't used up
- ☑ **1.41 A broken cursor means the first page.** (#37, seen, S) *Done, 2026-12-31:* lists: four strange addresses, among them a year that Postgres can't read
- ☑ **1.42 `ai`: the credit comes back also when the model fails at once.** `ask(…)` is called before the `try`. (#38, read, S) *Done, 2026-12-31:* ask/http.test.ts: a model that fails before it starts costs nothing
- ☑ **1.43 `uploads` checks what it signs.** The size and the type inside of `uploadAddress`. (#50, read, S) *Done, 2026-12-31:* files/store.test.ts: uploadAddress refuses a page by itself
- ☑ **1.44 Only errors that we know reach the visitor.** `forVisitors` lets everything through that isn't an `Error`. (not checked, S) *Done, 2026-12-31:* expected.test.ts: a text, an object with a query, null and a number become 'internal'

### 1f. Agents

- ☑ **1.45 What may be done is asked again right before it happens.** A yes from yesterday doesn't count for a tool that is switched off or different today. *Proof:* change the tool between the yes and the run. (#18, read, M) *Done, 2026-12-31:* operate.server.ts looks again before a call that waited, column shape, work.test.ts
- ☑ **1.46 A step of a flow that may have happened is "unknown".** After an error or when the time is up, unless the flow says that it is safe to repeat. A person decides. *Proof:* a service does it and then throws, and the same words again don't do it twice. (#19, read, M) *Done, 2026-12-31:* run.server.ts: unknown when it threw, flow.test.ts
- ☑ **1.47 The caller gets a code and no text of an error.** The comment promises that already. (#20, read, S) *Done, 2026-12-31:* only failed or unknown leaves the service, flow.test.ts
- ☑ **1.48 A day is a day.** The money of a person counts by the day of the call, not by the day on which the conversation began. *Proof:* yesterday's conversation, today's limit used up. (#45, read, M) *Done, 2026-12-31:* task_groups.hours, front.test.ts
- ☑ **1.49 Keys of limits can't be the same by accident.** A caller with the name `everybody`, and names with a colon. (#46, read, S) *Done, 2026-12-31:* everybody is refused and a colon in an owner is written as %3A, app.test.ts
- ☑ **1.50 Say what a key without `read` may see,.** And answer less there. (#47, read, S) *Done, 2026-12-31:* a key without read hears id and state, app.test.ts
- ☑ **1.51 Clearing up looks again before it deletes.** *Proof:* on Postgres, a new message while old tasks are deleted. (#48, not checked, S) *Done, 2026-12-31:* the clean-up locks and looks again, tasks/race.test.ts on Postgres 17
- ☑ **1.52 A call that broke off isn't free.** The books say "estimated" until we know, and never zero when somebody may have been paid. *Proof:* a provider that charges and then throws, and one that says no numbers. (#49, read, M) *Done, 2026-12-31:* mayHaveCost and doubt, store.test.ts and work.test.ts
- ☑ **1.53 Try out what Astra only suspects.** More helpers than allowed at once, the network of a box after a crash, and money that arrives after its group was deleted. (not checked, M) *Done, 2026-12-31:* helpers: the comment says a few more than 50 are possible. Network after a crash: ends with the box, rest in 6.5. Money after its limit was deleted: tested

### 1g. Documents that say more than is true

- ☑ **1.54 Say what is pinned and what isn't.** `docs/agent-architecture.md` and `docs/ai-architecture.md`: "versions are pinned". Names and instructions are, the code of the tools isn't. Say so until 6.1 is done. (S) *Done, 2026-12-31:* both documents say what stays and what doesn't
- ☑ **1.55 Say which blocks fit into which templates.** `docs/building-blocks.md` and `docs/blocks.md`: which blocks fit into which templates. "Nothing is written" is only true for files that are in the way. (S) *Done, 2026-12-31:* tried in fresh projects of 6 and 7, with the whole check
- ☑ **1.56 Correct the comparison with Vercel Workflow.** `docs/ai-architecture.md`: Vercel Workflow no longer waits four hours for a killed step in every case. Look it up and correct the comparison. (S) *Done, 2026-12-31:* issue 6250 and the docs read on 31 Dec 2026
- ☑ **1.57 Correct two sentences about selling.** `docs/selling.md`: the page after the payment asks by itself and starts no job. "Without a gap" is only true after 1.23. (S, after 1.23) *Done, 2026-12-31:* two sentences in docs/selling.md
- ☑ **1.58 Correct how long a mail is tried again.** `docs/forms-and-media.md`: jobs try for three days now, not eight times. (S) *Done, 2026-12-31:* docs/forms-and-media.md
- ☑ **1.59 One order of questions in the README and the skill.** `README.md` and the skill ask in a different order, the chat before the agents or after them. One order, and both name the alternatives, see 5.12. (S) *Done, 2026-12-31:* README has the order of the skill

**Release:** all four templates with blocks, `7-ai-agents`, `8-agent-service`. The notes name every fault with the block and the versions it was in, so that owners of a copy can look.

## 2. Prove what we promise

- ☑ **2.1 Race tests of blocks run before every push that touches them.** On a real Postgres, in the project into which the gate has put all blocks. Fails when Docker is missing or a race test was skipped. (#57, read, M) *Done, 2026-12-31:* scripts/races.ts, in the gate and in images. 4, 4, 5, 8 and 3 files pass
- ☑ **2.2 Each block says for which templates it is,.** And the gate puts it into every one of them. The table in `docs/blocks.md` is written from that. (#56, read, M) *Done, 2026-12-31:* every block fits into all four, so there is no list to keep. add.test.ts and the gate hold it
- ☑ **2.3 `uploads` fits into the AI templates.** A folder of its own instead of `features/files`. (#55, seen, S) *Done, 2026-12-31:* features/uploads, tried in 6 and 7
- ☑ **2.4 Blocks together.** Three small projects of tests: teams, staff and API. Access, selling and jobs. Agents and ops. Each asks what one block does to the others: suspended, deleted, refunded. (M) *Done, 2026-12-31:* shared/fullstack/together/together.test.ts in all four templates. agents deletes what somebody said when their account goes, staff says that a plan goes on
- ☑ **2.5 A test for "whose is it" that every block uses.** Two people, two teams, two keys, one of staff, and every way in: page, API, job, tool. (M) *Done, 2026-12-31:* together/whose.test.ts: a stranger tries 26 functions with the ids of somebody else, then the right person does. A new function that takes a person and isn't in it stops the test. API keys, agents and jobs: together.test.ts
- ☑ **2.6 Every example in the documents runs.** It comes out of a test, or it is marked as a sketch. (S) *Done, 2026-12-31:* scripts/examples.ts: 8 examples are compiled in every project with all blocks, the other 70 are lines that the installer puts in. Two were wrong: agreed and holds
- ☑ **2.7 An old copy can be updated.** A project with blocks that has people, purchases, jobs and bookings gets the blocks and migrations of a newer version, and jobs that the old version planned still run. The five templates alone are done: every push gives a database of the last release, with rows in every table, today's migrations. (L) *Done, 2027-01-01:* scripts/updates.ts --blocks in the gate: a project with every block from the last release, rows in every table, today's tables and jobs. docs/blocks.md says how to take over a newer block. Agent service and template 7 were updated with work in the middle
- ☑ **2.12 Who could want what, door by door.** One page for each of 5 to 8: every door, who may come in, what they could want, what stops them, and who notices. With it, what happens when a secret is changed: `BETTER_AUTH_SECRET`, the key of the service, the links in mails. *Proof:* a test fails when a door is missing from the page, and one changes each secret and says what has to be done again. (M) *Done, 2027-01-01:* docs/doors.md with 42 addresses, and a check that finds them in the code. A new secret: auth-options.test.ts, connections.test.ts, apps.test.ts. It found that in 7 no app could have logged in any more
- ☑ **2.8 The gate tests what `scripts/new.ts` and other shared scripts change.** Today a change there tests no template. (#60, read, S) *Done, 2026-12-31:* remade() in scripts/lib.ts, lib.test.ts
- ☑ **2.9 The gate finds what we break on purpose.** Take out a `where` for the owner, the rule `one_at_a_time`, an anchor, and see that it fails. Like the fixtures of `2-astro-vanilla`. (M) *Done, 2026-12-31:* scripts/broken.ts takes out 27 guards one by one and whose.test.ts misses each. The gate runs it. The rule one_at_a_time: the test of holds. A place that is gone: add.test.ts
- ☑ **2.10 A table of hosts that says what was really tried.** Builds, tested, ran in production, with a date. Also how late a clock can be there. (S, decision D-4) *Done, 2026-12-31:* docs/hosts.md: runs, builds or never tried, with a date, and how late a clock can be. The guide said that Coolify and Dokploy run it as it is, and nobody had tried
- ☑ **2.11 Measure the database.** Queries for each important action, queries of an idle server in an hour, rows that one clearing deletes. Only measure, mend what is bad. (M) *Done, 2026-12-31:* scripts/plans.ts in the gate: every query of every unit test explained, 19 missing indexes added. Idle servers measured, clearing up once an hour

## 3. A copy that stays healthy

- ☑ **3.1 `bun run add` knows everything before it writes.** Anchors that are missing, versions that don't fit, files in the way, the migration. `--dry-run` shows all of it. (#51, #54, #59, read, M) *Done, 2026-12-31:* scripts/blocks.ts plans everything first: files, tables, exports, places that are gone, half written migrations, other versions of a package. add.test.ts
- ☑ **3.2 An install that broke off can go on.** A small note of what is still to do. Until then a second try finds "everything there". (#53, read, M) *Done, 2026-12-31:* template.json has adding until the end. Stopped at the migration, the next run finished it, with types and tests. all-blocks.ts rehearses a stop after all 23
- ☑ **3.3 A migration is known by what is in it.** And a check asks the database whether `one_at_a_time` is really there. The test of `holds` finds it today, the installer doesn't. (#52, seen, S) *Done, 2026-12-31:* known by its SQL. An empty one with the right name doesn't count: add.test.ts. The test of holds asks the database
- ☑ **3.4 `template.json` says exactly what was put in.** Block, its version, the whole commit, the variant, and a hash for each file. Each block gets a version of its own. (M) *Done, 2026-12-31:* template.json has version, a mark over the whole block and a hash for each file. The mark takes the place of a version for each block
- ☑ **3.5 `bun run blocks status`.** What is in here, how old, what was changed since, and which corrections apply. (M, after 3.4) *Done, 2026-12-31:* bun run blocks. Corrections wait for 3.7
- ☑ **3.6 `bun run blocks diff <block>`.** What we improved, what you changed, and where both did. It shows and changes nothing. (M, after 3.4) *Done, 2026-12-31:* bun run blocks diff: yours, the block's, or both, with the lines
- ⏸ **3.7 Corrections as data.** For each fault: block, versions, what happens, a test that shows it, the smallest change. `status` reads it, and the release notes are made from it. Starts with milestone 1. (M, decision D-3) *Waiting, 2027-01-01:* Starts with the first fault that is found after a release that somebody else has copied. Until then there is nothing to put into the list, and its form would be a guess
- ☑ **3.8 Migrations wait a short time for a lock and then give up,.** And one that locks a big table says so. (#58, read, S) *Done, 2026-12-31:* bringUp in scripts/migrate.ts. src/server/race.test.ts on Postgres 17: readers wait 0.3 s at most, and without the limit they hang
- ☑ **3.9 `bun run blocks remove <block> --plan`.** Who needs it, what still runs, which data stays. It deletes nothing. (S) *Done, 2026-12-31:* bun run blocks uses: who calls it, and the files, lines, tables, jobs and settings that go with it
- ☑ **3.10 A list of names that can be there only once.** Tables, settings, routes, keys. Two blocks that want the same one fail the check. `agents` and `ops` both use `AGENT_URL` and `AGENT_KEY` with different rights. (S) *Done, 2026-12-31:* scripts/blocks.ts: tables, settings and addresses that two blocks have stop the check. ops has OPS_AGENT_URL and OPS_AGENT_KEY
- ☑ **3.11 `blocks show` and `blocks impact`.** For agents, also as JSON: what it promises, which test proves it, who calls it. (M) *Done, 2026-12-31:* the same command. What a block promises stands in its README
- ☑ **3.12 Tell an agent in every project how to extend a block,.** In eight steps: who owns the data, what is promised, who calls it, a failing test, the smallest change, the tests of its neighbours, the migration, a note. Goes into `shared/yours.md`. (S) *Done, 2026-12-31:* SKILL.md of the blocks: When a block has to do more. There and not in yours.md, because only these projects have blocks

## 4. The parts that every product needs

In this order. The first two finish something that exists.

- ☑ **4.1 Deleting an account is one list,.** The list is there since 1.3 (`server/leaving.ts`, all or nothing). Still missing: what is cleared up at other services afterwards, and the lines of purchases, files, bookings and agents. (M, after 1.3) *Done, 2026-12-31:* server/leaving.ts, with files, teams, agents and reservations. Subscriptions end by the clock
- ☑ **4.2 Teams, complete.** Leave, remove, hand over, take back an invitation, delete the team. (M) *Done, 2026-12-31:* members.server.ts: leave, take out, roles, hand over, invitations, rename, delete. Raced on Postgres
- ☑ **4.3 Files with an owner.** `begin`, `confirm`, `address`, `remove`, and clearing up what was never finished. The name in the store can't be replaced afterwards. Then images and video as [planned](forms-and-media.md). (L) *Done, 2026-12-31:* uploads with a table, an owner, confirming by copy, and a clock that deletes. Not asked yet: a real store. Pictures and video stay as planned in forms-and-media
- ☑ **4.4 What we keep about people, and how long.** Each block says it in one place, the page about it is written from that, and the clearing up tells when it hasn't run. (M) *Done, 2026-12-31:* bun run blocks data reads it from the tables and server/keep.ts. kept.test.ts: a table without an end needs a reason. Expired sessions and invitations now go
- ☑ **4.5 The data of a job has a type and a version.** `later` and the job share one schema, and old jobs are still understood after a release. (M) *Done, 2026-12-31:* Job<Data>: later takes only what the job says, wrong words are type errors
- ☑ **4.6 Two people change the same thing.** A version in the row, one small function, and a sentence that says what to do. As a pattern in `AGENTS.md`, not as a block. (S) *Done, 2027-01-01:* renameProject is the example: the page sends the version it showed, whoever comes second gets changed. A rule in AGENTS.md, the sentence in the words of every template, a race with ten at once
- ☑ **4.7 API keys.** Rights, an end, last used, exchange. When two rights are really different. (M) *Done, 2026-12-31:* keys can read or write, end after a year and say when they were used last. Exchange is createKey, then deleteKey
- ☑ **4.8 Look at jobs and mend them.** Failed, unknown, try again, give up. For staff. (M, after 1.31) *Done, 2026-12-31:* the block mend: staff sees what is stuck and whether twice does harm, tries again or lets go, once for each look at the page
- ☑ **4.9 Why do I have this?.** Where a right or a credit came from and where it went, for the person and for support. (M) *Done, 2027-01-01:* rightsOf, creditsOf and spentOf in access: source, end, reason and what credits went on. What was over keeps its end and reason
- ⏸ **4.10 Which messages somebody wants, and addresses that bounce.** (M) *Waiting, 2027-01-01:* Starts with the first mail that nobody asked for, such as notices by mail: every mail of today answers something its reader did. Bounces need a webhook of the mail service, so an account of the owner
- ☑ **4.11 An action outside that must not happen twice.** Begun, sure, unknown, and how to find out. First inside of selling and flows. A block only when a third one needs it. (M, after 1.46) *Done, 2027-01-01:* It was there: selling sends Stripe a key and asks again, flows ask a person about a step that nobody knows the end of, mend says what may run twice. jobs/README.md has the rule for the next one. No block
- ⏸ **4.12 Bringing data in and out.** Look, check, take over, with the rows that failed. (L) *Waiting, 2027-01-01:* Starts when a project has data to take over. Which file, which fields and what counts as the same row are different each time (D-5)
- ☑ **4.15 A second factor, first for staff.** Staff can close any account with a password alone. A code from an app or a passkey, with codes for a lost phone, from the plugin of Better Auth. Decide who must have one, try losing it, and who lets somebody back in. (M) *Done, 2027-01-01:* Block second-step: a code from an app after the password, ten codes for a lost phone, and nobody is staff without it. Every other way in is refused. Somebody with the database lets a person back in who lost both
- ☑ **4.13 A backup is only one when it came back.** Copy to another place, put it into an empty database, check people and purchases, and nothing outside happens again. A script that does it. (M) *Done, 2026-12-31:* every backup has to come back into an empty database before it counts, scripts/restores.ts in the gate, what is different after a restore in deploy/VPS.md. Fetched from another machine, nothing sends it
- ☑ **4.14 The app doesn't own its database.** One user for migrations, one with fewer rights for the app. (S) *Done, 2026-12-31:* deploy/database.yml: owner for migrations and backups, app for rows only

## 5. As easy on the screen as on the server

- ☑ **5.1 The parts that every form repeats.** A button that waits, the list of what is wrong, "are you sure", empty, state, copy once, older and newer. Taken out of what two blocks do already. No new library. (M) *Done, 2027-01-01:* Form, useChange, Sure, focus and useCall stand in src/lib of all four full-stack templates. The demo, the account pages and the blocks teams, forms, booking and profile use them. Copy once and older/newer come with the page that needs them first (5.6).
- ☑ **5.2 Money, date and time.** With currency, zone and language, one way for all blocks. (S) *Done, 2027-01-01:* useTime writes dates in the language of the page and the hours of the reader, in all blocks and the AI templates. Money has two users with their own currency: priceOf in selling and the dollars of the models. A third one may make a part of it.
- ☑ **5.3 Pages for `teams`.** Switch, members, invitations, handing over. Also: expired, wrong account, already in. (M, after 4.2) *Done, 2027-01-01:* Three pages and a mail, one code for both frameworks. Tried in the browser with two people: invited, wrong account, already in, handing over, the last owner. Places that cost money are four lines in the guide, tried with access.
- ☑ **5.4 Pages for `profile`,.** And the wiring that is left to the reader today. (M) *Done, 2027-01-01:* Name and address on the account page, a page for the link to the old address, both languages. The login settings became one plugin, so nothing is left to write by hand.
- ☑ **5.5 Pages for `staff`.** Find, suspend, restore, history. (M) *Done, 2027-01-01:* /people with a search, and a page for each person: suspend with one of five reasons, let in again, and what happened before. The reason stays in the history.
- ☑ **5.6 Pages for API keys, notices with a bell, and credits.** (M) *Done, 2027-01-01:* /keys makes a key within five minutes of a login and shows it once; the bell asks a small address each half minute and /notices says what happened; /mine says what somebody may use, what is left and why something is over. Browser tests get what no page can make from tests/e2e/seeds/.
- ☑ **5.7 Files.** Choose, progress, stop, again. (M, after 4.3) *Done, 2027-01-01:* A page and an address for uploads in both frameworks: progress, stop, again, and no second file when only an answer got lost. Browser tests against a store that stands in, 64 of 64
- ✗ **5.8 `bun run add <block>` asks whether you want the pages,.** And takes them by default. (S) *Dropped:* A second way to add a block would double what has to be tested. A page that nobody wants is one file to delete.
- ☑ **5.9 A page that shows every state of every block,.** Without an account anywhere, in both languages, light and dark. The browser tests use the same data. (M) *Done, 2027-01-01:* bun run states: every state of the kit and of the ten blocks with pages, from the components that ship, without an account, a database or a framework. One browser test reads them all
- ☑ **5.10 New values in `DESIGN.md`, only where 5.1 needs them.** Surfaces for the four kinds of message, focus, disabled, density. (S, after 5.1) *Done, 2027-01-01:* Two things were missing and are in the kit: progress, and rows that keep their buttons at the end. The pages needed no new value in DESIGN.md
- ☑ **5.11 Each block says what happens when the world changes while a page is open.** The time is gone, the right was taken, the answer got lost. (S) *Done, 2027-01-01:* Every block with pages says what happens while one is open, and the check wants it. A new test: an address that somebody else took in the meantime
- ☑ **5.12 The ladder shows its branches.** A chat isn't above a shop, it is beside it. README, skill and index page, in both languages. (M) *Done, 2027-01-01:* Four branches instead of one ladder in the skill climb, the README, the big skill and the index page

## 6. Agents

- ☑ **6.1 Work that began with other code doesn't go on in silence.** A tool and a flow have a version. When it differs, the task stops and says why. (M, after 1.45) *Done, 2027-01-01:* Built otherwise than planned. A tool is known by what it says about itself, and a yes counts for that alone. A flow has no number as a whole: a mended word would kill every flow that sleeps for a month. What counts is whether each finished step still fits the code, see 6.2. New code of a tool under the same words reaches running tasks on purpose, and the guide says so
- ☑ **6.2 A step of a flow is known by more than its name,.** So an old answer isn't used for a new question. (M) *Done, 2027-01-01:* A step that asks something else, or another agent, than what stands written down stops the flow and names the step. The flow's own code can't catch that. The same words sent again ask anew
- ☑ **6.3 Three numbers for money.** Sure, estimated, still allowed. On every page that shows costs. (M, after 1.52) *Done, 2027-01-01:* usage and usage_windows have guessed, left() gives sure, guessed, running and left, one page for 6 and 7, a task of 8 says spent, guessed, held and most. store.test.ts
- ☑ **6.4 "Always allow" has an end,.** Or counts only for this version of the tool. (S) *Done, 2027-01-01:* Both: 90 days, and only for the tool that the person saw. A page lists these permissions and takes them back. Before, nothing did
- ☑ **6.5 The sandbox refuses an ordinary container in production,.** Unless somebody says that they know. And its network closes by itself after a time. (M) *Done, 2027-01-01:* Without gVisor the runner already refused to start, unless the settings name plain Docker. Now it also says so at each start. The network closes when the command ends, also when a program goes on behind it: a test with real Docker shows that it has no way out any more, so no clock was needed
- ☑ **6.6 Selling for the AI templates.** A plan raises the limit, that is there. One credit for one answer, with a ceiling for its cost, is new. (M) *Done, 2027-01-01:* The limit asks for more when it is full, and the block access answers with credits of the kind answers, a quarter of a dollar each. What a call doesn't use stays. credit.test.ts and credits/race.test.ts
- ☑ **6.7 Split what is on by default in `7-ai-agents`.** Factory, computer, memory, schedules and teams are switches. (M) *Done, 2027-01-01:* features/parts.ts in 7: artifacts, memory, skills, schedules, team, connections. parts.test.ts, and a build with all of them off opened in the browser
- ✗ **6.8 Try our engine against DBOS or Workflow with one real flow,.** When 6.1 and 6.2 cost more than a week. Not before. (L) *Dropped, 2027-01-01:* 6.1 and 6.2 took less than a week, and the engine survived every kill and two updates. Without the reason there is nothing to compare
- ☑ **6.9 The agent service stops the work of somebody who was suspended in the app.** The app no longer asks it for anything, but what it has begun goes on until the budget is gone. In 7-ai-agents it stops before the next step. (S) *Done, 2027-01-01:* A new list, server/halts.ts, and a job. together.test.ts: with the service away it waits, a restored person keeps their work, somebody else's goes on. The same calls against the real service ended two tasks that waited for a yes
- ☑ **6.10 What a model provider hears and keeps, and how good the answers are.** For each provider that 6, 7 and 8 can use: what they get, how long they keep it, whether they train on it, and the setting that changes that. What an answer has quoted stays in the conversation after its file was deleted: say so beside the button. And 20 questions with good answers for 6, asked by hand after a change of model. (M) *Done, 2027-01-01:* PROVIDERS.md in 6, 7 and 8 with what each provider keeps, a request that leaves out hosts that train, and bun run questions in 6 with twenty questions that code checks. A run with a real model waits for a yes

## 7. Large files, when we are in them anyway

- ✗ **7.1 Split the largest blocks into smaller files.** `selling`, `booking` and `access` into smaller files inside of their folder. One install, as now. (M) *Dropped, 2026-12-31:* Not needed any more: the code left the Markdown, and the largest file has 373 lines
- ☑ **7.2 Lists belong to teams.** `lists` belongs to `teams` as its example. Only the cursor and the export stay. (S) *Done, 2026-12-31:* the other way round: lists needs nothing, teams uses it. teams/projects.server.ts is the example to copy
- ☑ **7.3 API keys apart from the example.** `public-api`: the keys apart from the example. (S) *Done, 2026-12-31:* block keys. public-api is the example, and now it has its route: before, nothing asked it
- ☑ **7.4 Better names when a function changes anyway.** Better names when a function changes anyway: `spend` with an object, `end` without a boolean, `look`, `open`. Never only for the name. (S) *Done, 2026-12-31:* spend takes names, refresh and openCode in selling, stateOf in ops, contains in lists. end had options already
- ☑ **7.5 One way to say no.** One way to say no: nothing found, a code, or an error that turns back the transaction. Written into `docs/blocks.md`, then block by block. (M) *Done, 2026-12-31:* docs/blocks.md: Three ways to say no. deleteKey was the only delete that didn't say whether it did
- ☑ **7.6 A type for "this needs a transaction".** A type for "this needs a transaction", where a normal connection would be a mistake: `later`, `note`. (S) *Done, 2026-12-31:* type Tx in db.server.ts of all five. 65 files, and the two callers without one needed none
- ☑ **7.7 The code of large blocks as real files.** Keep the code of the largest blocks as real files and write the Markdown from them. When the next large change hurts. (M) *Done, 2026-12-31:* All blocks, not only the large ones. shared/fullstack/blocks/<name>/. The Markdown is only the guide

## 8. Versions to look at

- ◐ **8.1 Update Vite, Astro and Better Auth.** Done on 2027-01-01, with the whole CI of each template: Vite 8.4.6, Better Auth 1.7.32, TanStack Start 1.170.3, Astro 7.5.5, AI SDK 7.1.22, postgres 4.4.0 and what else was three days old. Two wait: TypeScript 7, until typescript-eslint takes it, and version 6 of the fonts, which has no release notes. (S, after 1) *Built, 2027-01-01:* CI of 2 and 3 with Astro 7.5.5, Firefox and WebKit for 2. pnpm waits three days now like bun, and scripts/check.ts wants that from every template
- ☑ **8.2 A stable Nitro.** Nitro is a release candidate. Look for a stable one, and try it on every host. (M) *Done, 2027-01-01:* Nitro is stable since 3.0.26122300. Built and tested with Bun in three templates, whole CI. Vercel builds it with the next push
- ☑ **8.3 One number for a request, and how long it took.** Each answer of the server writes one line with a number, the address without what stands behind the question mark, and the time it took. An error, a job and a mail that come from it have the same number. No new service and no library. *Proof:* from the line of a slow or broken request somebody finds its job, and no line has an address of a person in it. (M) *Done, 2027-01-01:* Caddy and Vercel give each request a number. Caddy writes one line with it and the time, the app the same number beside an error (requestForLog). A job has its own id: it isn't tied to the request that planned it, because its error says what it was about

## 9. Open from before

- ⏸ **9.1 Try what is not proven.** Try what is not proven, each needs a yes: gVisor, Vercel Sandbox, a real GitHub App, real Telegram and Slack, the agent service on Vercel, uploads against a real store, a debit at Stripe and its restricted key, a second user at Neon. (L) *Waiting:* Each of these needs a yes, an account or a device
- ⏸ **9.2 Booking: calendars, nights, answers by mail.** Booking: connections to calendars, Outlook, nights, reading "No". (L) *Waiting, 2027-01-01:* Starts when a project needs one of them. A connection to a calendar needs an account at Google or Microsoft
- ⏸ **9.3 Payment that holds a thing until it is paid.** Payment that holds a thing until it is paid. (M) *Waiting, 2027-01-01:* Starts when a project rents out something for money. docs/booking.md and docs/selling.md say how the two would meet
- ⏸ **9.4 Cloudflare for the TanStack template.** Cloudflare for `5-tanstack-start-fullstack`: the connection to the database. (M) *Waiting, 2027-01-01:* Needs an account at Cloudflare and a database that it can reach.
- ☑ **9.5 Blocks on the index page.** Blocks on the index page, in both languages. (M) *Done, 2027-01-01:* 26 blocks in seven groups, one sentence each in both languages. scripts/page.ts stops when a block has none or a name doesn't exist, the numbers are counted

## 10. Companies, heavy work, and several services

Designed in docs/ownership.md and docs/services.md. In this order: first what is wrong, then who owns what, then whether it runs, then new parts.

### 10a. Mend and prove

- ◐ **10.1 What the second opinion found.** The key for the incident agent couldn't read the report. Two confirmations of one upload could exchange the file. A late sender overruled the one after it. A look of the clock that never came back stopped it for good. A server that hangs never started again. The list of blocks named a table of a test, and `blocks uses` missed async jobs. *Proof:* each has a test that failed before, and the last one runs on the real images. (seen, M) *Built, 2027-01-01:* Six faults, each seen failing and mended: incident.test.ts and outbox.test.ts in 8, store.test.ts of uploads, clock.test.ts of jobs, blocks.test.ts. scripts/hang.ts stops the server in all five images, and each came back
- ☐ **10.2 Old jobs meet new code.** `bun scripts/updates.ts` compares only the names of jobs. It should put jobs of the last release into the table and let today's code do them. And compare the rules of row level security too, before 10.8. *Proof:* a job whose data changed its shape makes the update fail. (read, M)
- ☐ **10.3 A passage and its file have one owner.** A foreign key with both columns in `6-ai-chat` and `7-ai-agents`, as a new migration. *Proof:* by hand in SQL, a passage of one person can't be put into the file of another. (read, S)
- ☐ **10.4 A command that started is written down first.** `runFor` in `shared/engine` starts a command in the sandbox and writes its row after that. The call of the tool is saved before, as something that may have happened, and the sandbox ends each command after ten minutes. Try a crash in between. *Proof:* a server that dies between the two leaves no command that nobody knows of. (not checked, M)
- ☐ **10.19 A call is in the books once.** `settle` in `shared/ai` writes the call before it knows whether the hold was settled already. Nobody seems to call it twice. Give the call a name of its own, or ask the hold first, without losing a call whose hold is gone. *Proof:* settled twice at the same moment with a real call, it stands in the books once. (read, S)

### 10b. Who owns what

- ☐ **10.18 A table of owners.** `owners` in the templates 5, 6 and 7 with a trigger for each account, `place` and `reach` in one file each, and the check that knows every table with a place. The direct change of the columns as one SQL file per template. *Proof:* an account made by anybody has one owner, false names are refused, a feature without `reach` fails the check, and a database of the last release with rows in it comes through. (L, after )
- ☐ **10.21 Files have a place.** `uploads` with `place`. A file whose owner is gone is one to clear away, also when it was confirmed. *Proof:* a person, a workspace and a project are deleted while a file is confirmed, and both its names are gone from the store in the end, also after it failed once. (S, after 10.18)
- ☐ **10.5 `teams` becomes `workspaces`, with an end.** The new name, the roles owner, member and guest, `joined`, holding a place, and closing in steps. A guest doesn't see the list of members. *Proof:* the last owner of a workspace that pays can't leave. A closed one can't be made again. Somebody is taken out while they write, in both orders. (M, after 10.21)
- ☐ **10.6 Block `projects`.** Projects of an owner. With `workspaces` also `members` and access for one person, and one project moves from a person into a workspace and back. `projects` in `7-ai-agents` becomes repositories first. *Proof:* three blocks in six orders end in the same database. A guest finds nothing of another project. A moved project takes everything in it and nothing else. (M, after 10.5)
- ☐ **10.7 Money and limits for a workspace.** Usage, holds and windows name the owner and the person. Credits replace the plan they belong to and never the limit of a person. A purchase tells apart who buys, who pays and who gets it. Keys of a workspace come later. *Proof:* a member at their limit is refused although the workspace has credits left. Two calls at the same moment don't take the last money twice. (L, after 10.6, 10.19)
- ☐ **10.20 Chats and documents of an owner.** `user_id` in `shared/ai` and `shared/engine` becomes `owner` and `by`. A chat in a workspace can be private. Memory, skills and connected accounts stay with the person. *Proof:* a private chat and what it quoted never show up in the answer for somebody else. (L, after 10.3, 10.7)
- ☐ **10.9 Work that waits asks again whether it may.** Jobs, runs of agents and uploads carry the owner and the person, and ask before they do something. Clearing up after somebody goes on without them. *Proof:* somebody loses access while a job, an agent and an upload wait, and none of the three does it. (M, after 10.20)
- ☐ **10.10 Every shape, put together.** One test for each: a person, a person with projects, a workspace, a workspace with projects, both. And an app with data that grows from the first to the last and back. The guide for it in the skill. *Proof:* it passes in both full-stack templates, and nothing is lost or seen by somebody else on the way. (M, after 10.9)
- ☐ **10.8 Later: a second lock in the database.** Row level security as a choice: `within(db, person, work)` and rules for the tables that know owners and projects. *Proof:* one connection serves two workspaces in turn, with an error in between, and a query without a condition shows nothing of the other. A guest sees one project. (M, after 10.10)

### 10c. Whether it runs

- ☐ **10.11 Alive is not the same as working.** `8-agent-service` and `jobs` say how old the oldest waiting work is, and when something last went on. A try of the alarm with one command, and a server in production without an address for alarms says so. The guide for a look from another machine. *Proof:* all workers stop while the address still answers, and one alarm comes. (read, M)
- ☐ **10.12 One number through all services.** The number of a request goes along to the agent service and comes back with its message. *Proof:* from one number somebody finds the request, its job, the task and the answer. (M, after 10.11)
- ☐ **10.13 Several projects on one server.** One Caddy in front, one Postgres with a database and a user for each. *Proof:* two projects run beside each other on one server, and neither can read the database of the other. (M)

### 10d. New parts

- ☐ **10.14 Block `outgoing`.** Signed messages to an address of a customer, after Standard Webhooks: tries, a list of what was sent, sending again, a new secret beside the old one. The other side is `webhooks`. *Proof:* the receiver took it and the answer got lost: it comes again with the same id, and counts once. An address inside of our own network is refused. (M)
- ☐ **10.15 Block `work`, with a second process.** The promise and the addresses of docs/services.md, and one processor. *Proof:* the worker dies before, during and after the work, and there is one result. A try that comes back late saves nothing. (L, after 10.4)
- ☐ **10.16 Documents of a project.** Versions, where they come from, rights before choosing, a conversation that closes with its project. *Proof:* a document changes, is taken away and is deleted while somebody searches, computes meanings and chats. Nothing forbidden comes back. (L, after 10.3, 10.6, 10.20)
- ⏸ **10.17 `9-work-service`.** `work` as a service of its own, for files of strangers, other hardware or several apps. *Proof:* app, service and processor are each ended at every handover, and there is one result. A file made to do harm uses up only its own share. (L, after 10.15) *Waiting, 2027-01-01:* Starts when a project needs it: a file of strangers that may not be opened in the app, other hardware, or a second app. Reading scans needs a yes for downloading the programs

<!-- tasks:end -->

## Decisions for the owner

What we would do stands first. Without an answer we do that.

| | Question | Our suggestion |
| --- | --- | --- |
| D-1 | May whoever has the link of a guest also manage the subscription and withdraw? | Use it: yes. The portal: only the address that paid. Withdrawing: yes, the money goes back to the payer anyway, and it is written down |
| D-2 | Can customers who don't know each other share one agent service? | No, one service for each. Then 1.4 protects your own apps from each other |
| D-3 | Do we tell owners of old copies about faults? | Yes, as data that `blocks status` reads. We don't change their code |
| D-4 | Which hosts do we promise? | Your own server with Compose, and Vercel. The others are "builds" until somebody uses them |
| D-5 | No new blocks until milestone 3? | Yes. Finishing `teams` and `uploads` in milestone 4 isn't new. One exception, 2026-12-31: `mend`, because 4.8 needs `jobs`, `staff` and `history` together and none of them may know the others |

## What we don't build

A system of plugins while the app runs. A bus for events. A layer for every payment provider. A language for rights. Our own ORM or migrations. A wallet. A workflow product. Mail marketing. A shop, a hotel or a course platform. Another library of buttons. A third full-stack framework. An updater that writes over changed code. One place that controls all copies.

And from the review, not now: one table that remembers every command (1.9 and 1.14 are enough), and new names for a dozen functions at once.
