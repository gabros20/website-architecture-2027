# Foundation audit: the results

What we found when we held the templates against [the standard](../foundation-audit.md). It is kept up to date with the work: a row changes when somebody has looked again, and its date with it. `bun run audit` counts, `bun run check` refuses a row without evidence or without a next step.

**In short:** the foundation holds where one block works alone. What is open lies between blocks, in repeated requests, and in copies that get older. The two rows that were P0, a webhook without a secret and the rights of a caller of the agent service, were real and are mended.

| Word | Meaning |
| --- | --- |
| E0 to E4 | Only said · read in the code · run · run with a failure, a race or a crash · seen at the real provider or host |
| P0, P1, P2 | Stops a release · has to be mended or excused · can wait |
| UNVERIFIED | Nobody has run it. When the code looks wrong, the row says what we expect to see |

A check that isn't here hasn't been looked at. The columns: what was looked at, the result, how bad, how sure, what we saw, the card on [the board](../tasks.md) that comes next, and when.

## Architecture and copies

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ARCH-08 | all blocks | PASS |   | E2 | `bun run check` finds blocks that need each other in a circle, and every block says what it needs |   | 2026-12-31 |
| ARCH-10 | collection | PASS | P2 | E3 | The root package said seven templates and is mended. README and skill ask in the same order, and `scripts/check.ts` fails when they don't or when a template is missing |   | 2026-12-31 |
| GEN-01 | collection | PASS | P2 | E3 | Manifest, folders and commands agree, and so does the order of the questions. All of it is checked on each commit |   | 2026-12-31 |
| GEN-04 | 1 to 7 | PASS |   | E2 | push gate at `f07de93`: blank projects of all, English ones of all but 2, with checks, build and browser tests |   | 2026-12-30 |
| GEN-06 | collection | PASS |   | E2 | `bun run sync` twice, the second copies 0 files. A changed copy fails `bun run check` |   | 2026-12-31 |
| GEN-12 | 5, 6, 7 | PASS |   | E2 | `bun run blocks` says what is here and what changed, `blocks diff` whose change it was, per file and with the lines, `blocks uses` who calls a block and what goes with it. Tried on a project with all 24 |   | 2026-12-31 |
| GEN-13 | all guides of blocks | PASS |   | E3 | `scripts/examples.ts` compiles the 8 that people copy, in every project with all blocks. The other 70 are what the installer puts in. It found two that couldn't work. That the one in `docs/blocks.md` can't draw twice is a test of `spend` |   | 2026-12-31 |
| BLK-02 | all four with blocks | PASS | P1 | E3 | All 24 blocks together in a fresh project of each of the four: the whole check, and in 6 and 7 every page in Chrome (99 and 125 tests). Each block alone in 5-nextjs and 7: types, lint, its tests. `teams` and the stand-in for Stripe broke 7 before. `add.test.ts`: a table or an export with the same name stops the installer |   | 2026-12-31 |
| BLK-03 | 5, 6, 7 | PASS | P2 | E2 | `add.test.ts`: `--dry-run` for each block alone and for all, in blank, English and whole projects. It names files, tables, migrations, places that are gone and other versions of a package. What the generator will write into the SQL is only seen afterwards |   | 2026-12-31 |
| BLK-04 | 5, 6, 7 | PASS | P1 | E3 | Stopped at the migration by taking its settings away: the next run finished tables, SQL, types and tests. `all-blocks.ts` plans all 24 again as if stopped at the end and finds nothing to do. That found a line that would have been put in twice because the formatter had wrapped it. A place that is gone stops everything before it writes |   | 2026-12-31 |
| BLK-10 | teams | PASS |   | E3 | `teams/race.test.ts` on Postgres 17: two owners leave at once, one stays, 20 rounds. Without the lock it fails |   | 2026-12-31 |
| BLK-10 | holds | PASS |   | E3 | See ATOM-04 |   | 2026-12-31 |
| BLK-10 | access | PASS |   | E3 | `access/race.test.ts` on Postgres 17: one id at once for two pools and two owners, one wins, 20 rounds |   | 2026-12-31 |
| BLK-11 | all blocks in one blank project of each 5 | PASS |   | E2 | Every list has each line once, types and lint pass, 229 tests pass in TanStack Start. Next.js had one failure, see REL-20 |   | 2026-12-31 |
| BLK-12 | suggested combinations | PASS | P1 | E3 | `together.test.ts` runs in all four templates: suspended, taken out of a team, two teams on one key, a change that fails, and a deleted account whose name is then looked for in every table. Forms, selling, booking and ops have theirs in their own tests. When it was written it showed that the agent service kept what a deleted person had said |   | 2026-12-31 |
| BLK-16 | access | PASS |   | E2 | `spend` does the work itself, once for each id. Its type asks for the work, so leaving it out is something to write down |   | 2026-12-31 |

## Browser and layout

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UI-05 | 4 to 7, booking and forms | PASS |   | E2 | push gate at `f07de93`: pages without JavaScript in the browser tests |   | 2026-12-30 |
| UI-16 | all with a budget | PASS |   | E2 | push gate at `f07de93`: weight of each page against its budget. Real visitors were never measured |   | 2026-12-30 |

## API and business logic

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-03 | all blocks | PASS |   | E3 | 26 functions that take a person, tried with the ids of somebody else against every row of the database, then by the right person. A new one that isn't in the list stops the test |   | 2026-12-31 |
| API-04 | server functions, flows | PASS | P1 | E3 | `expected.test.ts`: texts, objects with a query, null and numbers become "internal", redirects and "not found" pass. `flow.test.ts`: an error with a password in it reaches the caller as "failed" |   | 2026-12-31 |
| API-07 | booking | PASS |   | E2 | A hash of what was sent is kept with the booking. The same id with another time gets 409, also after a move |   | 2026-12-31 |
| API-14 | booking | PASS |   | E2 | Staff send the version that they saw, and an older one is refused. Another day clears the chosen time, seen in Chrome |   | 2026-12-31 |

## Data and recovery

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DATA-01 | accounts | PASS |   | E2 | Two rows for one Google account would lock it out for ever, and only the code stood against that. Now the database does |   | 2026-12-31 |
| DATA-02 | deploy/database.yml | PASS |   | E3 | The owner of the tables migrates and backs up, the app only reads and writes rows. Eleven things that a hole in the app would try are refused by Postgres 17, before and after a restore, in `scripts/restores.ts`. No port of the database is open, and its network has no way out |   | 2026-12-31 |
| DATA-02 | managed databases | UNVERIFIED | P2 | E1 | They have one user for everything at first. `deploy/VPS.md` says how to make the second one, nobody has tried it at Neon | 8.2 | 2026-12-31 |
| DATA-03 | teams, usage | PASS |   | E3 | Leaving a team while adding to it, and deleting an account while its calls are paid for, both ended in a deadlock on Postgres 17. Now everybody takes the locks in one order, and a race test for each fails with the old code |   | 2026-12-31 |
| DATA-04 | all blocks | PASS |   | E3 | `whose.test.ts`: lists, counts and exports of somebody else are empty, and nothing in any table changes. Files and search of 6 and 7 weren't in it |   | 2026-12-31 |
| DATA-06 | lists | PASS |   | E3 | `lists.test.ts`: rows of the same millisecond, a new row and a deleted one between two pages. Nothing comes twice or is left out |   | 2026-12-31 |
| DATA-07 | 5 to 8, all blocks | PASS |   | E3 | `scripts/plans.ts` has Postgres explain every query of every unit test (12,000 in 5, 54,000 in 7, 47,000 in 8) and stops at one that has to read a whole table without a reason. Found and mended: 13 columns that point to another table had no index, a watch read all credits for each purchase, every booking read all claims, every login with Google all accounts |   | 2026-12-31 |
| DATA-08 | 5 to 8 | PARTIAL | P1 | E3 | `scripts/updates.ts`, before every push: a database of the last release with two rows in every table gets today's migrations and then has the same tables as an empty one. It found that the agent service couldn't be updated at all, mended. A busy table is waited for in short turns: `server/race.test.ts`. The old and the new agent service worked side by side on the new tables in a trial. Not with blocks | 2.7 | 2027-01-01 |
| DATA-09 | 5 to 7, all blocks | PASS |   | E3 | Everything that a person owns in this database goes or stays by one list, all or nothing, and jobs that try again end what lies elsewhere. Every table goes with the account, after a time, or has its reason in `kept.test.ts`. A restored backup brings people back, and deploy/VPS.md says so |   | 2026-12-31 |
| DATA-10 | deploy/database.yml | PASS |   | E3 | Each daily backup is put into an empty database before it replaces the last one. In the check it comes back with rows and rights, half of one is refused and nothing is lost by it, and jobs that were due since then wait for a person. At most a day is lost. How long a large one takes was not measured |   | 2026-12-31 |
| DATA-14 | access | PASS |   | E2 | A seat is given back after a year. What was taken from credits that ended 90 days ago is deleted |   | 2026-12-31 |

## Identity and ownership

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AUTH-05 | accounts | PASS |   | E3 | A reset link works once, and every change of the password or address makes the older ones worthless. A confirmation used again changes nothing. Two at once with the same link is by the code of Better Auth only |   | 2026-12-31 |
| AUTH-06 | staff | PASS |   | E3 | Suspending ends the sessions of that person and of nobody else, and stops the next login: `together/whose.test.ts` |   | 2026-12-31 |
| AUTH-06 | accounts, profile | PASS |   | E3 | A new password ends the other sessions. With a new address they go on. **Found and mended:** a reset link sent before opened the account for an hour more, also from the old mailbox after the address had changed. `auth-options.test.ts` and `profile.test.ts` saw it fail first |   | 2026-12-31 |
| AUTH-09 | teams, reservations | PASS |   | E3 | The only owner of a team with others stays, one feature's no undoes what the others did, two owners at once leave one |   | 2026-12-31 |
| AUTH-09 | selling, files, agent service, answers in 6 and 7 | PASS |   | E3 | With all blocks: the plan ends, conversations and files elsewhere are deleted, also after the service was away, and the name is in no table. An answer that runs at that moment ends within seconds. Two faults found and fixed: its cost was missing from the books, and deleting and booking could wait for each other until Postgres broke one off |   | 2026-12-31 |
| AUTH-11 | staff with public-api, apps and schedules of 7 | PASS |   | E3 | Each asks `mayAct`: the key gets 401, the app 403, the schedule asks nothing, and all go on after `restore` |   | 2026-12-31 |
| AUTH-11 | tasks in an agent service | DEFERRED | P2 | E1 | The site stops asking, and what the service has begun goes on to its end. It has a budget and nobody gets its answer. Stopping it needs a line to call when somebody is suspended | 6.9 | 2027-01-01 |
| AUTH-11 | answers, helpers and builds of 7 | PASS | P1 | E3 | `work.test.ts`, `start.test.ts`. **Found and mended, seen failing:** work that had begun went on for a suspended person, with its tools and its costs. Now every step asks first, and so do the tools that a model wanted meanwhile |   | 2027-01-01 |
| TEN-04 | teams | PASS |   | E3 | One invitation for each address, unique in the database. A wrong account, an old one, a used one and an address that isn't confirmed don't get in. Taking somebody out while they invite: `teams/race.test.ts` on Postgres 17. Two at once with the same link is by the code only: it is one `delete … returning` |   | 2026-12-31 |
| TEN-05 | teams | PASS |   | E3 | Leaving, taking out, roles, handing over, taking back an invitation and deleting the team, each tried by a member, an owner of another team and at the same moment on a real Postgres. A team never stands without an owner. Leaving and adding something at once ended in a deadlock before, now neither waits |   | 2026-12-31 |
| TEN-07 | forms, booking, staff | PASS |   | E3 | `whose.test.ts`: somebody who isn't staff gets nothing and changes nothing with the id of a message, a booking or a person. Each of the guards was taken out once, and the test missed it |   | 2026-12-31 |
| TEN-08 | keys, public-api | PASS |   | E3 | Shown once, only its hash is kept, deleting works at once. A key reads or writes, ends after a year by itself and says to the hour when it was used. A reading key gets 401 where something is written |   | 2026-12-31 |

## Security and privacy

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SEC-03 | 5 to 7 | PASS |   | E3 | 24 kinds of requests against each built server of both frameworks: pages, redirects, errors, files, broken addresses, foreign hosts. No open redirect, no stack trace, no CORS. Files of the TanStack apps had no nosniff and no HSTS, now they do, with a test in the browser suite. Next.js answers a broken address with 500 before our code runs, without a log line or a body |   | 2027-01-01 |
| SEC-04 | 5 to 7 | PASS |   | E3 | A write from another site gets 403 at addresses and pages of the built server, a preflight gets no right. Server functions have the check of the framework on top |   | 2027-01-01 |
| SEC-06 | 5 to 8 | PASS |   | E3 | No source map, no name of a secret and no server code in what the browser gets. Each built server was started without any setting, also without NODE_ENV: it stops and names what is missing. Now a test in all five. Seen failing with a development build |   | 2027-01-01 |
| SEC-07 | all templates | PARTIAL | P2 | E2 | `bun run advisories` asks for every template, in the gate before a push. 5 holes mended in 7 and 8, 14 have their reason. Licenses and base images weren't looked at | 8.1 | 2027-01-01 |
| SEC-09 | 5 to 7, all blocks | PARTIAL | P2 | E2 | `bun run blocks data` lists every table with its words and its end. Sessions that were over stayed for ever with address and browser, now the next login deletes them. Who else gets data, such as the mail service and Stripe, stands in the blocks and not in this list | 4.10 | 2026-12-31 |
| SEC-11 | uploads | PARTIAL | P2 | E2 | See ATOM-10. The address of an upload fixes size and type and works for five minutes, the one of a download for one | 9.1 | 2026-12-31 |
| SEC-12 | webhooks, selling | PASS |   | E2 | `webhooks/http.test.ts`: missing, empty and short secrets get 401, also with a signature made of nothing. More than 1 MB gets 413 and isn't read on. Before, an empty secret let anybody in |   | 2026-12-31 |
| SEC-14 | all blocks | PARTIAL | P2 | E1 | A copy knows what it has, see GEN-12. Corrections as data aren't there. To do before the first copy leaves this house | 3.7 | 2026-12-31 |

## Block contracts

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| JOB-02 | jobs, ops | PASS |   | E2 | Work has a time of its own, `busy_until`. "Try again" while it runs starts nothing, and without the hold the test fails |   | 2026-12-31 |
| JOB-05 | webhooks | PASS |   | E2 | Two services with one id both count. The name of the service is part of the key |   | 2026-12-31 |
| JOB-09 | 7 on Vercel | PASS |   | E3 | `runs/clock.test.ts`: a clock without work calls nobody, with more than it can take it calls once. Before, it called itself for ever. Seen here and not on Vercel |   | 2026-12-31 |
| JOB-09 | all others | PASS |   | E3 | One idle server with every block sends 300 to 408 queries a minute, the agent service 204, and Postgres works 4 to 5 ms for them. Clearing up runs once an hour. A database that sleeps when idle never gets to, and the README says so |   | 2026-12-31 |
| JOB-09 | 5 to 8, all blocks | PASS |   | E3 | Three built servers left alone for a minute, counted by Postgres itself: 300, 408 and 204 queries, together 4 to 5 ms of work, no call outside. 120 of them deleted old rows every five seconds. Now each server does that once an hour |   | 2026-12-31 |
| ATOM-02 | access | PASS |   | E2 | Credits have a start. Tomorrow's can't be spent today. Whatever happens to a source later, what was over keeps its end and its reason. Before, every later event moved the end of old credits to that day |   | 2027-01-01 |
| ATOM-03 | access | PASS |   | E3 | `giveBack` says how many were used, so twice is once. A refund during a `spend` ends what came out of it, 20 rounds on Postgres. With the other order of locks it fails |   | 2026-12-31 |
| ATOM-04 | holds | PASS |   | E3 | `holds/race.test.ts` on Postgres 17: a holder with two wishes at once ends with one, 20 rounds. Zero, less and halves throw. Two offers that disagree on a number stop the start |   | 2026-12-31 |
| ATOM-07 | staff | PASS |   | E2 | Nobody else can suspend or restore, staff can't be suspended, sessions end, `restore` opens again |   | 2026-12-31 |
| ATOM-09 | lists | PASS |   | E2 | Four broken cursors mean the first page, among them a year and an id that Postgres can't read. A full last page has no next one, and an export that nobody takes stops reading. It needs no other block since teams use it and not the other way round |   | 2026-12-31 |
| ATOM-10 | uploads | PARTIAL | P2 | E2 | The store is asked for size and type before a file counts, and a confirmed file can't be swapped. Each has an owner, strangers get nothing, and what nobody finished, what was removed and what belonged to a deleted account is deleted, also after the store was away. Raced on Postgres. A stand-in answers like S3, no real store was asked, and nobody looks inside a file | 9.1 | 2026-12-31 |
| ATOM-11 | public-api | PASS | P2 | E2 | The address was missing: `answerProjects` was there and no route asked it. Now each framework gets its route, and a browser test asks it without a key. Members only, limits hold. New since the split from `keys` |   | 2026-12-31 |
| ATOM-14 | keys | PASS | P1 | E2 | `keys/store.test.ts`: a key is its person, the table holds only hashes, six wrong forms open nothing, a suspension closes it and `restore` opens it, only its person deletes it. No expiry and no narrower rights, and the README says so |   | 2026-12-31 |
| BOOK-03 | booking | PASS |   | E2 | The time itself carries the deadline, so no job is needed. Accepting afterwards is refused |   | 2026-12-31 |
| OP-01 | faults | PASS |   | E2 | Only the kind of error, the answer of a service and the place go to a chat or a model. A name without quotes stays in the database and the log |   | 2026-12-31 |
| OP-02 | watch | PASS |   | E2 | A new one is asked at once, one that can't be told stops nobody, and an old answer changes nothing |   | 2026-12-31 |
| OP-03 | ops | PASS |   | E2 | `retryJobs` starts only kinds that say `again = true`. A refund stays, and is named for a person. Errors of jobs come without their text |   | 2026-12-31 |

## Commerce

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PAY-02 | selling | PASS |   | E3 | The old checkout is closed at Stripe first, and "do they have it" is asked with the new row in place. `selling/race.test.ts` on Postgres 17: 20 people pay in one tab and begin three times in another. With either order broken a test fails. What stays: a link of somebody else, opened while an own checkout is open, leaves that one payable |   | 2026-12-31 |
| PAY-03 | selling | PASS |   | E2 | Whoever opens a guest's link may use it. The portal asks Stripe who paid and wants that address, confirmed. Found on the way: their next purchase used the customer, and so the card, of the guest. It doesn't any more |   | 2026-12-31 |
| PAY-10 | selling | PASS |   | E2 | It notes until when every event is known: four days, more than 30 days and Stripe down in between, all in `selling.test.ts`. Lists are read to the last page. A clock job that comes to nothing asked never again, found on the way, and now asks the next day |   | 2026-12-31 |
| BILL-01 | selling | PASS |   | E2 | 500 credits in each of the 181 minutes around the turn. A month that Stripe calls active and whose card then fails takes its credits back, found on the way |   | 2026-12-31 |
| BILL-05 | selling | PARTIAL | P2 | E4 | Card, subscription, codes and refund ran in a Stripe sandbox. Debit and a restricted key did not | 9.1 | 2026-12-29 |

## Models and chat

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AI-04 | 6, 7, 8 | PASS | P1 | E3 | `work.test.ts`: silence, a broken line and a stop before the first word cost the guess, a no with a number costs nothing. `store.test.ts`: four ways of failing in `pay`. Seen failing, and again after the code was broken on purpose. The guess isn't marked as one, see 6.3 |   | 2026-12-31 |

## Agents and services

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RUN-02 | 7, 8 | PASS |   | E3 | Model, instructions and names of tools are kept for a run. A tool is known by what it says about itself: `work.test.ts` stops a call whose tool says something else since the yes. A finished step of a flow that now asks something else stops the flow: `flow.test.ts`. New code under the same words reaches running tasks on purpose, and the guide says so |   | 2027-01-01 |
| RUN-05 | 8 | PASS | P1 | E3 | `flow.test.ts`: a step that threw is `unknown`, and the same words ask a person first. One that may be repeated is tried again without a question |   | 2026-12-31 |
| RUN-01 | 7, 8 | PASS | P1 | E2 | The states are in `agent-architecture.md`. Read: each change names the state before it in its `where`, so what is over stays over. A late server, a late yes and a second yes are tested |   | 2027-01-01 |
| RUN-03 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: a server dies before, in and right after a tool. What may run twice runs again, everything else is `unknown` and never repeated |   | 2027-01-01 |
| RUN-04 | 7, 8 | PASS | P1 | E3 | `work.test.ts`, races on a real Postgres: ten servers want one run and one gets it. One that comes back late writes nothing, and what it paid for is counted |   | 2027-01-01 |
| RUN-06 | 7, 8 | PASS | P1 | E3 | `work.test.ts`, `approval.spec.ts`: stop in an answer, in a tool, while it waits and before it begins. Words in between, a closed page, and coming back |   | 2027-01-01 |
| RUN-07 | 7, 8 | PASS | P1 | E3 | `work.test.ts`, `team.test.ts`: steps, money, size and tries have an end. A run that kills four servers in a row is given up. A task of 8 has about 50 helpers at most, those of its helpers included, and one budget for all |   | 2027-01-01 |
| RUN-08 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: wrong input, no such tool, no JSON, the same id twice, a refusal, a broken stream, and signs that Postgres can't keep |   | 2027-01-01 |
| RUN-09 | 8 | PASS | P1 | E4 | `whole.test.ts`: the built server is killed in an answer, in a flow and with a swarm, then started again. Everything happened once |   | 2027-01-01 |
| RUN-10 | 7, 8 | PARTIAL | P1 | E3 | Tried with 8-agent-service 1.10.2 and today's build on one Postgres: an answer in the middle was finished by the new one, a flow went on after its yes, a no counted, and a yes from before the update did nothing because nobody knew any more for which tool it was. Not tried with 7 | 2.7 | 2027-01-01 |
| TOOL-02 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: a tool that was switched off, changed its words or risk, or began to ask since the yes doesn't run. New code under the same words isn't noticed, see 6.1 |   | 2026-12-31 |
| TOOL-01 | 7, 8 | PASS | P1 | E2 | Every tool read against what it says about itself. **Found and mended:** a tool that reads could forget what it brings, and in 7 that counted as harmless. Now the types demand it. One tool for apps had said nothing |   | 2027-01-01 |
| TOOL-03 | 7, 8 | PASS | P1 | E3 | `work.test.ts`, `approval.spec.ts`: a yes is for one call of one person, with its input, the tool as they saw it and seven days. **Found and mended:** "don't ask again" beat every tool, had no end and no page to take it back. Now `confirm_each` asks each time, and a standing yes ends after 90 days, with a change of the tool, or with a click |   | 2027-01-01 |
| TOOL-04 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: two at once, somebody else, a no, too late, changed since, the same yes again |   | 2027-01-01 |
| TOOL-05 | 7, 8 | PASS | P1 | E3 | `poison.test.ts`: a model that follows every instruction of a page gets nothing out, with a standing permission too. **Found and mended, each seen failing:** what the code of a flow fetched counted as harmless; a correction that quotes the model counted as the words of the person; a caller couldn't say that a letter is from somebody else; a connected tool that "only reads" opened any address without a question |   | 2027-01-01 |
| TOOL-06 | 7, 8 | PARTIAL | P1 | E3 | `sandbox.docker.test.ts` in ordinary Docker: no way out, no socket of Docker, no rights, memory, programs, time, no key. Not since the lockfiles changed, and gVisor and Kata never | 9.1 | 2027-01-01 |
| TOOL-07 | 7 | PASS | P1 | E3 | `artifacts.spec.ts` in Chrome: a page that was made to steal gets nothing out, works only in its frame and only for its person. Calls over WebRTC stay open, so saving a page counts as sending |   | 2027-01-01 |
| TOOL-08 | 7 | PASS | P1 | E3 | `connections.test.ts`: every tool starts switched off, a changed one goes off and loses its permission, and the model sees what the person saw |   | 2027-01-01 |
| TOOL-09 | 7, 8 | PASS | P2 | E2 | One row per call with its state, its times and a key that services get too. A `confirm` that ran without a time of decision ran by a standing permission |   | 2027-01-01 |
| TOOL-10 | 8 | PARTIAL | P2 | E2 | Our runner and its image with real containers. Vercel Sandbox, the cloud of E2B and gVisor were never tried | 9.1 | 2027-01-01 |
| TEAM-03 | 7, 8 | PASS | P1 | E3 | `team.test.ts`, `plans.test.ts`: helpers share one budget, have no tools for hiring in 7, and what one has read counts for the next |   | 2027-01-01 |
| TEAM-01 | 7 | PASS | P1 | E3 | `memory.test.ts`: where a memory comes from, correcting and deleting it in all conversations. What strangers said is only a suggestion |   | 2027-01-01 |
| TEAM-02 | 7, 8 | PASS | P1 | E3 | `skills/store.test.ts`, `skill.test.ts`: what the assistant writes is a draft that it can't use, and a file can't give itself rights. In 8 a skill is a file in the repository |   | 2027-01-01 |
| TEAM-04 | 7, 8 | PASS | P1 | E3 | `plans.test.ts`, `team.test.ts`, race: ten servers start a task once, a task can only wait for earlier ones, so no circle. One that fails holds up nobody, and stop reaches them all |   | 2027-01-01 |
| TEAM-05 | 8 | PASS | P1 | E3 | `flow.test.ts`, `whole.test.ts`: a flow is run from the top after each death, and every step happened once |   | 2027-01-01 |
| TEAM-06 | 7, 8 | PASS | P1 | E3 | `builds.test.ts`, `factory.test.ts`: a sandbox for each task without a key, the check in a fresh one, a branch of its own. Links and workflows never come out |   | 2027-01-01 |
| TEAM-07 | 7, 8 | PASS | P1 | E3 | A project's own checks decide, then another agent reads, then a person gets the pull request or the branch. There is no code that merges into the main branch |   | 2027-01-01 |
| TEAM-08 | 8 | PASS | P1 | E3 | `incident.test.ts`: only repairs on the list of the app, and code looks whether one helped. If not, a person hears it. No app can start one in another |   | 2027-01-01 |
| SVC-06 | 8 | PASS | P1 | E3 | `front.test.ts`: a conversation from yesterday finds the money of today used up. A window lasts 24 hours from its first use |   | 2026-12-31 |
| SVC-10 | 8 | PASS |   | E2 | `app.test.ts` and `incident.test.ts`: a key starts only its agents, and its flows reach only its apps, also by way of a helper. Without the check the test fails. An older key reaches no app until `key change` |   | 2026-12-31 |

## Release and operations

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REL-02 | collection | PASS | P1 | E3 | `lib.test.ts`: a change in `scripts/new.ts`, `gate.ts`, the manifest or what puts blocks in tests new projects, and a new version alone tests none |   | 2026-12-31 |
| REL-04 | collection | PARTIAL | P2 | E3 | `scripts/broken.ts` takes 27 guards out one by one in every run of the gate, and each has to be missed. Template 2 has fixtures of its own. A broken build or page has none | 8.1 | 2026-12-31 |
| REL-11 | blocks | PASS | P1 | E3 | `scripts/races.ts` runs every race test on Postgres 17, in the gate after the blocks are in and with `bun run images`. Without Docker, or when a test was skipped, it fails: `races.test.ts` |   | 2026-12-31 |
| REL-19 | collection | PASS |   | E2 | No workflow file anywhere, no `gate-*` folder left, own containers stopped |   | 2026-12-31 |
| REL-20 | smtp | PASS |   | E3 | The test of the calendar mail failed 3 times in 6 runs: its stand-in server waited for the end of a mail in one piece. Mended, 0 in 60 |   | 2026-12-31 |
