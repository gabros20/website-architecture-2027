# Foundation audit: the results

What we found when we held the templates against [the standard](../foundation-audit.md). It is kept up to date with the work: a row changes when somebody has looked again, and its date with it. `bun run audit` counts, `bun run check` refuses a row without evidence or without a next step.

**In short:** every one of the 240 checks has a result now. Nothing fails. What is left is of three kinds: what only a real host, a rented server or a real account can show (card 9.1), pages that are described and not built, and a few texts nobody has written. The last rounds began with the worst case and not with the list, and that found more than the list did: most of the faults were in code whose tests were green.

| Word | Meaning |
| --- | --- |
| E0 to E4 | Only said · read in the code · run · run with a failure, a race or a crash · seen at the real provider or host |
| P0, P1, P2 | Stops a release · has to be mended or excused · can wait |
| UNVERIFIED | Nobody has run it. When the code looks wrong, the row says what we expect to see |

The columns: what was looked at, the result, how bad, how sure, what we saw, the card on [the board](../tasks.md) that comes next, and when.

## Architecture and copies

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ARCH-08 | all blocks | PASS |   | E2 | `bun run check` finds blocks that need each other in a circle, and every block says what it needs |   | 2026-12-31 |
| ARCH-10 | collection | PASS | P2 | E3 | The root package said seven templates and is mended. README and skill ask in the same order, and `scripts/check.ts` fails when they don't or when a template is missing |   | 2026-12-31 |
| ARCH-01 | all templates | PASS | P2 | E2 | Each README says for whom it is, where it stops, and with an example when to take another one. `check.ts` wants all three and failed without. Where each has run stands in `docs/hosts.md`. README, the big skill, the skill climb and the index page show four branches, and no chat above a shop |   | 2027-01-01 |
| ARCH-02 | all templates | PASS |   | E2 | Every dependency has its reason in `docs/architecture-final.md`, `docs/ai-architecture.md` or the audit of 2.3. `bun run add` brings what only a block needs, and nothing is there "for later". A search found each package in use, types and parsers apart, which the compiler and the linter load by themselves |   | 2027-01-01 |
| ARCH-03 | 1 to 7 | PASS |   | E2 | The sources are `DESIGN.md`, `src/words`, `src/content` and the database. `bun run tokens` and `hosting` write only files that say so at their top, and `bun run check` fails on a generated file that somebody changed |   | 2027-01-01 |
| ARCH-04 | 2 | PASS |   | E2 | `tests/boundary/standalone.spec.ts` uses the parts without Astro. Scenes start and stop with the page in `scene.spec.ts` |   | 2027-01-01 |
| ARCH-05 | 3 to 7 | PASS |   | E3 | Files that touch the database or a secret end in `.server.ts`, and the build stops when a page asks for one. A page without React loads none (3). The word for the development secret isn't in any built server, and a built server without settings stops with their names |   | 2027-01-01 |
| ARCH-06 | all templates | PASS | P2 | E2 | `packageManager` and `engines` say Bun 1.5, `bun.lock` is installed frozen in the gate, in the images and in each trial. An older Bun hears which one it needs |   | 2027-01-01 |
| ARCH-07 | all templates | PASS | P2 | E2 | `bun run advisories` in the gate finds known holes, and a release has to be three days old before it gets in. What a package weighs is a budget in each template. Nobody has gone through the licences one by one |   | 2027-01-01 |
| ARCH-09 | collection | DEFERRED | P2 | E1 | No other stack without a named need: D-5 and the rule of the lowest stone | 9.4 | 2027-01-01 |
| GEN-01 | collection | PASS | P2 | E3 | Manifest, folders and commands agree, and so does the order of the questions. All of it is checked on each commit |   | 2026-12-31 |
| GEN-02 | 5-tanstack, 5-nextjs, 7 | PASS | P1 | E3 | `bun run new` into a folder outside the repository, `bun install`, and there the whole check with unit tests and races on Postgres 17. Nothing from the collection was needed |   | 2027-01-01 |
| GEN-03 | 5-tanstack | PARTIAL | P2 | E2 | Setup, checks, build and start as its README says, with the browser tests as the journey. Nobody who doesn't know the collection has followed it alone | 9.1 | 2027-01-01 |
| GEN-04 | 1 to 7 | PASS |   | E2 | push gate at `f07de93`: blank projects of all, English ones of all but 2, with checks, build and browser tests |   | 2026-12-30 |
| GEN-05 | collection | PASS | P2 | E3 | `blank.test.ts`: a wrong name, a folder that isn't empty and a flag that nobody knows stop before anything is written. When git can't list the files the copy stops too, before it was a project without any |   | 2027-01-01 |
| GEN-06 | collection | PASS |   | E2 | `bun run sync` twice, the second copies 0 files. A changed copy fails `bun run check` |   | 2026-12-31 |
| GEN-07 | collection | PASS | P2 | E3 | Seen with real mistakes of this round: a shared file that was changed in one template, a missing shared file, a row in this report without a next step and a table with a taken name. Each stops with the file and what to do |   | 2027-01-01 |
| GEN-08 | collection | PASS | P2 | E3 | `template.json` has id, version and commit, and `-dirty` when the collection had changes that no commit has. Blocks write their version beside it |   | 2027-01-01 |
| GEN-09 | collection | PASS | P1 | E3 | Only what git knows or would take is copied, links stay links, `.env*` stays behind. `blank.test.ts` looks for the repository, the template's own name and the demo in every new project |   | 2027-01-01 |
| GEN-10 | collection | PARTIAL | P2 | E2 | macOS on ARM for everything, Linux for what runs in the images. Windows and Linux as the computer of a developer were never tried | 9.1 | 2027-01-01 |
| GEN-11 | all templates | PASS | P2 | E2 | `blank.test.ts` follows each link of the guides in a new project. Links into the collection become addresses on GitHub, so those need a network |   | 2027-01-01 |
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
| BLK-01 | all 25 | PASS |   | E2 | `bun scripts/blocks.ts` writes the facts of a block from its files, and the check fails when they are old, when a part is missing, or when two blocks want one table, setting, page or address |   | 2027-01-01 |
| BLK-05 | all 25 | PASS | P2 | E2 | `add.test.ts`: no file and no piece of a block leads out of the project. A link inside a block isn't followed |   | 2027-01-01 |
| BLK-06 | 5 to 7 | PASS | P1 | E3 | `add.test.ts` and `updates.ts`: SQL of a block goes once into an empty database and into one of the last release with rows in it. SQL that changed later is said and never put in twice |   | 2027-01-01 |
| BLK-07 | 5 to 7 | PASS | P2 | E2 | `add.test.ts` merges settings, packages, words and lists. Without `BOOKING_TO` or `FORMS_TO` the work is kept and the alarm says what is missing |   | 2027-01-01 |
| BLK-08 | all 25 | PASS |   | E2 | All of them take `db` or `tx` from the caller, and what belongs together runs in one transaction. `broken.ts` takes each rule away and wants a test to fail |   | 2027-01-01 |
| BLK-09 | all with an owner | PASS | P1 | E3 | `whose.test.ts` with `broken.ts`: each public function with the id of somebody else. Selling, access and teams ask for the member, the code or the mail link again when they write |   | 2027-01-01 |
| BLK-13 | selling, smtp, uploads, agents | PARTIAL | P2 | E2 | The made-up Stripe sends events twice, late and in the wrong order and answers with errors. Stripe's test account saw the main ways once, Resend real mails. A real store for files never did | 9.1 | 2027-01-01 |
| BLK-14 | all 25 | PASS |   | E2 | Each has the three parts, and the check wants them. This review went through them against the code and changed what wasn't true any more |   | 2027-01-01 |
| BLK-15 | collection | DEFERRED | P2 | E1 | No more layers without a second user of them |   | 2027-01-01 |

## Browser and layout

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UI-05 | 4 to 7, booking and forms | PASS |   | E2 | push gate at `f07de93`: pages without JavaScript in the browser tests |   | 2026-12-30 |
| UI-16 | all with a budget | PASS |   | E2 | push gate at `f07de93`: weight of each page against its budget. Real visitors were never measured |   | 2026-12-30 |
| UI-01 | 1 to 7 | PASS |   | E2 | Colours and sizes come only from `DESIGN.md`. Each pair goes through a contrast test in light and dark. Looked through every style: what is left is shadows, a mask, and white under a drawing that isn't ours. No check looks for the next one |   | 2027-01-01 |
| UI-02 | 1 to 7 | PARTIAL | P2 | E3 | Every page and every state in both themes, on a phone and a desktop, at 320 pixels and with text at twice its size: nothing runs out of the page. `pages.spec.ts`, `states.spec.ts`, and `a11y.spec.ts` in 2, seen failing. **Found and mended:** date fields, rows of figures and the demos of 2, 3, 4 and 7 were too wide with large text, and radio buttons stayed small. All pages with every block also in a window 320 pixels high. The keyboard of a real phone wasn't tried | 9.1 | 2027-01-01 |
| UI-03 | 4 to 7 | PASS | P1 | E3 | axe on every page, and now the focus: a new page has it, a button that was switched off gets it back, "are you sure" puts it on No, and a wrong field is read with its error. The website chat reads an answer once and not with every word. Nobody listened with a screen reader |   | 2027-01-01 |
| UI-04 | 4 to 7 | PASS | P2 | E2 | Empty, busy, failed and again are on the page and not in a passing toast. An error in a long form comes into view |   | 2027-01-01 |
| UI-06 | 4 to 7 | PASS | P2 | E3 | A deep link leads through the login and back, a wrong address says so, and a new page moves the focus without moving the view |   | 2027-01-01 |
| UI-07 | 4 to 7 | PASS | P1 | E3 | A question that gets lost is sent again and asked once. One that the server has stays in the conversation. Half a sentence in a form survives when a list beside it changes, and the cursor of a search stays where it is. Before each of them failed |   | 2027-01-01 |
| UI-08 | 4, `lists` | PASS | P2 | E2 | Filter, order and search stand in the address. `lists` has pages with a position that belongs to one owner. There is no action on many rows at once |   | 2027-01-01 |
| UI-09 | 4 to 7 | PASS | P1 | E3 | Whoever signs in or out in one tab, with Google too, empties the others. A new document follows, so nothing of the person before stays. Two answers that come in the wrong order don't undo each other (4) |   | 2027-01-01 |
| UI-10 | 4 | N/A |   | E1 | Nothing is written without a connection: a change says so at once and isn't sent later |   | 2027-01-01 |
| UI-11 | all templates | PASS | P2 | E2 | Both languages have the same words by type, `languages.spec.ts` looks for English on Hungarian pages, and dates and money follow the language |   | 2027-01-01 |
| UI-12 | 1 to 7 | PASS | P2 | E2 | Title, canonical, other languages, sitemap and robots are tested on the built pages. Pages behind a login are closed by the server and not by robots |   | 2027-01-01 |
| UI-13 | 2, 3 | PASS | P2 | E2 | Sizes, loading and formats in `hosting` and the browser tests. A missing file is a 404 and never a page |   | 2027-01-01 |
| UI-14 | 2 | PASS | P2 | E2 | `scene.spec.ts`: a scene ends with its page, rests when nobody sees it, and has a picture without WebGL or movement |   | 2027-01-01 |
| UI-15 | 1 to 7 | PARTIAL | P2 | E2 | Chrome in every push, Safari's and Firefox's engines in 2 before each release. No real iPhone | 9.1 | 2027-01-01 |
| UI-17 | 5, 6, 7 and blocks | PASS | P2 | E2 | `bun run states` shows 56 states of the kit and of eleven blocks, and `tests/e2e/states.spec.ts` reads each in both languages, light and dark, on two sizes. It found five things that no other test had: a form nobody could send, cards as wide as the desk, a loud button for cancelling. No big grid and nothing offline before somebody needs it |   | 2027-01-01 |

## API and business logic

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-03 | all blocks | PASS |   | E3 | 26 functions that take a person, tried with the ids of somebody else against every row of the database, then by the right person. A new one that isn't in the list stops the test |   | 2026-12-31 |
| API-04 | server functions, flows | PASS | P1 | E3 | `expected.test.ts`: texts, objects with a query, null and numbers become "internal", redirects and "not found" pass. `flow.test.ts`: an error with a password in it reaches the caller as "failed" |   | 2026-12-31 |
| API-07 | booking | PASS |   | E2 | A hash of what was sent is kept with the booking. The same id with another time gets 409, also after a move |   | 2026-12-31 |
| API-14 | booking | PASS |   | E2 | Staff send the version that they saw, and an older one is refused. Another day clears the chosen time, seen in Chrome |   | 2026-12-31 |
| API-01 | all templates | PASS | P1 | E2 | `docs/doors.md` has every address with who may come in. `bun run check` looks for them in the code and fails when one is missing. `whose.test.ts` has each function that takes a person |   | 2027-01-01 |
| API-02 | 5 to 8 | PASS | P1 | E3 | Form, size and type are checked before any work, in 8 with `z.strictObject`. A wrong body changes nothing and is no 500, also with a sign that Postgres refuses |   | 2027-01-01 |
| API-05 | 5 to 8 and blocks | PASS | P1 | E3 | Prices, owners and states come from the database. A version that is old is refused and nobody's work is written over |   | 2027-01-01 |
| API-06 | 5 to 8 and blocks | PASS | P1 | E3 | What has to happen later is a row in the same transaction. No call to somebody else stands inside a transaction: Stripe, mail and models are asked before or after it |   | 2027-01-01 |
| API-08 | 7, 8, `lists` | PASS | P2 | E2 | Lists have an end and a fixed order. 8 says what it knows at `/v1`, and `front.ts` takes an unknown state as working. Members, keys and teams of one person come whole: they are few by a limit |   | 2027-01-01 |
| API-09 | 5 to 8 | PASS | P1 | E3 | Every call to somebody else has an end in time and size, and says whether it may have happened. Models: one try of ours at a time, with the wait that the provider names |   | 2027-01-01 |
| API-10 | 5 to 8 | PASS | P2 | E3 | Each request has a number from the proxy, and the line beside an error names the same one, tried on both built servers with a database that was away. Without what is behind the question mark and long random parts (`log.test.ts`). Jobs, runs and payments have their own id in each line |   | 2027-01-01 |
| API-11 | 7, 8, `keys` | PASS | P1 | E3 | A key is kept as a hash, has its rights, its agents and its day's money, and ends at once. A stream that is open asks again every ten seconds |   | 2027-01-01 |
| API-12 | `lists`, `teams`, `keys` | PASS | P2 | E3 | Somebody outside sees and exports nothing, and `%` in a search is a letter. An export is written in pages of 500 and has no end of its own |   | 2027-01-01 |
| API-13 | collection | DEFERRED | P2 | E1 | Nobody needs a gateway or GraphQL | 4.12 | 2027-01-01 |

## Data and recovery

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DATA-01 | accounts | PASS |   | E2 | Two rows for one Google account would lock it out for ever, and only the code stood against that. Now the database does |   | 2026-12-31 |
| DATA-02 | deploy/database.yml | PASS |   | E3 | The owner of the tables migrates and backs up, the app only reads and writes rows. Eleven things that a hole in the app would try are refused by Postgres 17, before and after a restore, in `scripts/restores.ts`. No port of the database is open, and its network has no way out |   | 2026-12-31 |
| DATA-02 | managed databases | UNVERIFIED | P2 | E1 | They have one user for everything at first. `deploy/VPS.md` says how to make the second one, nobody has tried it at Neon | 9.1 | 2026-12-31 |
| DATA-03 | teams, usage | PASS |   | E3 | Leaving a team while adding to it, and deleting an account while its calls are paid for, both ended in a deadlock on Postgres 17. Now everybody takes the locks in one order, and a race test for each fails with the old code |   | 2026-12-31 |
| DATA-04 | all blocks | PASS |   | E3 | `whose.test.ts`: lists, counts and exports of somebody else are empty, and nothing in any table changes. Files and search of 6 and 7 weren't in it |   | 2026-12-31 |
| DATA-05 | 5 to 8 and blocks | PASS | P1 | E3 | Money is whole cents or millionths of a dollar. Hours that come twice or never, the 31st and leap days are tested in `when`, `booking`, `holds` and the months of a plan |   | 2027-01-01 |
| DATA-06 | lists | PASS |   | E3 | `lists.test.ts`: rows of the same millisecond, a new row and a deleted one between two pages. Nothing comes twice or is left out |   | 2026-12-31 |
| DATA-07 | 5 to 8, all blocks | PASS |   | E3 | `scripts/plans.ts` has Postgres explain every query of every unit test (12,000 in 5, 54,000 in 7, 47,000 in 8) and stops at one that has to read a whole table without a reason. Found and mended: 13 columns that point to another table had no index, a watch read all credits for each purchase, every booking read all claims, every login with Google all accounts |   | 2026-12-31 |
| DATA-08 | 5 to 8, all blocks | PASS | P1 | E3 | `scripts/updates.ts`, before every push: a database of the last release with two rows in every table gets today's migrations and then has the same tables as an empty one. With `--blocks` a project with every block does the same with what `bun run db:generate` writes, and each kind of job that was planned still has somebody to do it. Tried from one commit to the next (the last release had no blocks in this form), seen failing with a renamed column, a required one without a default and a job that is gone. It found that the agent service couldn't be updated at all, mended. A busy table is waited for in short turns: `server/race.test.ts` |   | 2027-01-01 |
| DATA-09 | 5 to 7, all blocks | PASS |   | E3 | Everything that a person owns in this database goes or stays by one list, all or nothing, and jobs that try again end what lies elsewhere. Every table goes with the account, after a time, or has its reason in `kept.test.ts`. A restored backup brings people back, and deploy/VPS.md says so |   | 2026-12-31 |
| DATA-10 | deploy/database.yml | PASS |   | E3 | Each daily backup is put into an empty database before it replaces the last one. In the check it comes back with rows and rights, half of one is refused and nothing is lost by it, and jobs that were due since then wait for a person. At most a day is lost. How long a large one takes was not measured |   | 2026-12-31 |
| DATA-11 | 5 to 8 and blocks | PASS | P1 | E3 | Unit tests run on PGlite, and everything about locks again on Postgres 17 in `races.ts`. 8 runs on PGlite, Postgres and Neon's pooler |   | 2027-01-01 |
| DATA-12 | 5 to 8 | PASS | P2 | E2 | Rights aren't kept anywhere: each question goes to the database. Every page is `private, no-store` unless it says something else, and a session is looked up again each time |   | 2027-01-01 |
| DATA-13 | collection | DEFERRED | P2 | E1 | One Postgres does queue, search and events. What would change that is in `docs/building-blocks.md` |   | 2027-01-01 |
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
| AUTH-11 | tasks in an agent service | PASS | P2 | E3 | `staff` tells every line in `server/halts.ts`, and the job of `agents` stops what runs there or waits for a yes. `together.test.ts`, seen failing without it, and tried with the real service |   | 2027-01-01 |
| AUTH-11 | answers, helpers and builds of 7 | PASS | P1 | E3 | `work.test.ts`, `start.test.ts`. **Found and mended, seen failing:** work that had begun went on for a suspended person, with its tools and its costs. Now every step asks first, and so do the tools that a model wanted meanwhile |   | 2027-01-01 |
| AUTH-01 | 5 to 7, `profile` | PASS | P1 | E3 | `auth-options.test.ts` goes the whole way from signing up to deletion. With a mail service an account opens when its address is confirmed, without one at once, and then no right may hang on the address |   | 2027-01-01 |
| AUTH-02 | 5 to 7, `teams`, `selling` | PASS | P1 | E3 | An address that somebody only claims opens no team and no gift. Real mails went through Resend and into a mailbox, sent from an address that is confirmed |   | 2027-01-01 |
| AUTH-03 | 5 to 7 | PASS | P1 | E3 | Signing up, in and "forgot" say the same for an unknown address. Five tries a minute for a visitor. Behind a host that adds itself to the address all visitors shared that count: `TRUSTED_PROXIES` names such servers now, and only what they wrote is believed |   | 2027-01-01 |
| AUTH-04 | 5 to 7 | PARTIAL | P1 | E3 | A session ends with its password, its suspension and its last day, and signing out says when it didn't work. Flags of the cookie and the refusal of other origins come from Better Auth and were seen on `localhost`, not read on a real host with HTTPS | 9.1 | 2027-01-01 |
| AUTH-07 | 5 to 7 | PASS | P1 | E3 | With a made-up Google: one account for one person, also twice at once, only with a confirmed address, and never the account of somebody who took the address first. A made-up answer opens nothing. 7 checks the answers of other services and the addresses of apps |   | 2027-01-01 |
| AUTH-08 | 5 to 7 | PASS | P2 | E3 | A new password needs the old one, deletion too, or a login of the last five minutes. With the block `second-step` a login asks for a code from an app, and staff must have it. No way around it: Google, a new password and a remembered browser were tried, in `second-step.test.ts` and in the browser |   | 2027-01-01 |
| AUTH-10 | collection | DEFERRED | P2 | E1 | Passkeys and logins of companies come when a customer asks. Better Auth has them, and `second-step` says where a passkey goes | 5.5 | 2027-01-01 |
| TEN-04 | teams | PASS |   | E3 | One invitation for each address, unique in the database. A wrong account, an old one, a used one and an address that isn't confirmed don't get in. Taking somebody out while they invite: `teams/race.test.ts` on Postgres 17. Two at once with the same link is by the code only: it is one `delete … returning` |   | 2026-12-31 |
| TEN-05 | teams | PASS |   | E3 | Leaving, taking out, roles, handing over, taking back an invitation and deleting the team, each tried by a member, an owner of another team and at the same moment on a real Postgres. A team never stands without an owner. Leaving and adding something at once ended in a deadlock before, now neither waits |   | 2026-12-31 |
| TEN-07 | forms, booking, staff | PASS |   | E3 | `whose.test.ts`: somebody who isn't staff gets nothing and changes nothing with the id of a message, a booking or a person. The pages answer 404. Who suspended somebody and why stays in the history, also after they were let in again (`store.test.ts`, `staff.spec.ts`) |   | 2027-01-01 |
| TEN-08 | keys, public-api | PASS |   | E3 | Shown once, only its hash is kept, deleting works at once. A key reads or writes, ends after a year by itself and says to the hour when it was used. A reading key gets 401 where something is written |   | 2026-12-31 |
| TEN-01 | all blocks with an owner | PASS | P1 | E3 | `person:` or `team:` owns everything, and `deleted` says for each block what goes, what stays and why. Rights of a team that is gone stay as a receipt |   | 2027-01-01 |
| TEN-02 | `teams` | PASS | P2 | E3 | No team is "the current one" on the server: each question names it and asks for the member again. The pages carry the team in their address (`/t/<id>`), tried in the browser with two people in both frameworks |   | 2027-01-01 |
| TEN-03 | `teams`, `staff` | PASS | P2 | E3 | `members.test.ts` goes through owner, member and outsider for each action, exports too |   | 2027-01-01 |
| TEN-06 | `teams`, `access` | PASS | P2 | E2 | Two people at the last place, a smaller plan, leaving and coming back: tried in a project with both blocks on 2027-01-01, with the lines that stand in the guide of `teams`. A smaller plan throws nobody out (`access.test.ts`) |   | 2027-01-01 |
| TEN-09 | 5 to 8 | PASS | P1 | E3 | A key, a schedule, an app and an answer that is being made ask again before each step whether their person may act. In 8 what runs for somebody suspended goes on, see AUTH-11 |   | 2027-01-01 |
| TEN-10 | collection | DEFERRED | P2 | E1 | Owner and member are enough for what is here |   | 2027-01-01 |

## Security and privacy

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SEC-03 | 5 to 7 | PASS |   | E3 | 24 kinds of requests against each built server of both frameworks: pages, redirects, errors, files, broken addresses, foreign hosts. No open redirect, no stack trace, no CORS. Files of the TanStack apps had no nosniff and no HSTS, now they do, with a test in the browser suite. Next.js answers a broken address with 500 before our code runs, without a log line or a body |   | 2027-01-01 |
| SEC-04 | 5 to 7 | PASS |   | E3 | A write from another site gets 403 at addresses and pages of the built server, a preflight gets no right. Server functions have the check of the framework on top |   | 2027-01-01 |
| SEC-06 | 5 to 8 | PASS |   | E3 | No source map, no name of a secret and no server code in what the browser gets. Each built server was started without any setting, also without NODE_ENV: it stops and names what is missing. Now a test in all five. Seen failing with a development build |   | 2027-01-01 |
| SEC-07 | all templates | PARTIAL | P2 | E3 | `bun run advisories` asks for every template, in the gate before a push: 14 known holes have their reason. `bun run licenses` reads all 720 installed packages, in the gate too: nearly all MIT or Apache, and three have a reason (GSAP's own license, the LGPL library inside `sharp`, one that says only "BSD"). Base images are named by version and not by digest, so a rebuild gets their fixes. Nobody has asked yet what is known about holes in them | 9.1 | 2027-01-01 |
| SEC-09 | 5 to 7, all blocks | PASS | P2 | E3 | `bun run blocks data` lists every table with its words and its end, and who outside gets what with which setting. `kept.test.ts` fails for a table without an end and for a setting that opens a way out and isn't explained. Sessions that were over stayed for ever with address and browser, now the next login deletes them |   | 2027-01-01 |
| SEC-11 | uploads | PARTIAL | P2 | E2 | See ATOM-10. The address of an upload fixes size and type and works for five minutes, the one of a download for one | 9.1 | 2026-12-31 |
| SEC-12 | webhooks, selling | PASS |   | E2 | `webhooks/http.test.ts`: missing, empty and short secrets get 401, also with a signature made of nothing. More than 1 MB gets 413 and isn't read on. Before, an empty secret let anybody in |   | 2026-12-31 |
| SEC-14 | all blocks | PARTIAL | P2 | E1 | A copy knows what it has, see GEN-12. Corrections as data aren't there. To do before the first copy leaves this house | 3.7 | 2026-12-31 |
| SEC-01 | all templates | PASS | P2 | E2 | `docs/doors.md`, door by door: who could want what and what stops them. Who tries passwords for hours is heard with the block `watch`: more than a hundred wrong ones in an hour ring, counted without an address |   | 2027-01-01 |
| SEC-02 | all templates | PASS | P1 | E3 | Text of others becomes elements and never HTML, a link shows where it leads, queries have parameters, names of files are ours, and a mail to a stranger has no name in it. A sign that Postgres refuses is taken out |   | 2027-01-01 |
| SEC-05 | 6, 7, 8 | PASS | P1 | E3 | `outside.test.ts`: name, address and every redirect are checked where the connection is made, with an end in time and size. `INSIDE_HOSTS` opens what the owner wrote there, for everybody who uses the app |   | 2027-01-01 |
| SEC-08 | all templates | PASS | P1 | E3 | Each key has one use and the smallest right that works. What a new secret ends and what goes on is tested. **Found and mended, seen failing:** in 7 the key that signs the logins of apps was locked with the old secret, so no app came in any more until somebody emptied a table |   | 2027-01-01 |
| SEC-10 | 5 to 8 | PASS | P1 | E3 | Logins, forms, codes, mails, questions and moved bookings have limits that hold for clicks at the same moment. Visitors of 8 get at most half of the places. See AUTH-03 for who counts as one |   | 2027-01-01 |
| SEC-13 | all templates | PASS | P2 | E3 | Each fault of this review left a test, and taking its repair away makes it fail. `broken.ts` does that for the rules of the blocks on every push |   | 2027-01-01 |
| SEC-15 | collection | DEFERRED | P2 | E1 | No certificate and no firewall of our own. What a customer needs is a question for their project | 9.1 | 2027-01-01 |

## Block contracts

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| JOB-02 | jobs, ops | PASS |   | E2 | Work has a time of its own, `busy_until`. "Try again" while it runs starts nothing, and without the hold the test fails |   | 2026-12-31 |
| JOB-05 | webhooks | PASS |   | E2 | Two services with one id both count. The name of the service is part of the key |   | 2026-12-31 |
| JOB-09 | 7 on Vercel | PASS |   | E3 | `runs/clock.test.ts`: a clock without work calls nobody, with more than it can take it calls once. Before, it called itself for ever. Seen here and not on Vercel |   | 2026-12-31 |
| JOB-09 | all others | PASS |   | E3 | One idle server with every block sends 300 to 408 queries a minute, the agent service 204, and Postgres works 4 to 5 ms for them. Clearing up runs once an hour. A database that sleeps when idle never gets to, and the README says so |   | 2026-12-31 |
| JOB-09 | 5 to 8, all blocks | PASS |   | E3 | Three built servers left alone for a minute, counted by Postgres itself: 300, 408 and 204 queries, together 4 to 5 ms of work, no call outside. 120 of them deleted old rows every five seconds. Now each server does that once an hour |   | 2026-12-31 |
| JOB-01 | `jobs` | PASS | P1 | E3 | "a change that fails takes its job back", and on Postgres the worker sees a job only with its change |   | 2027-01-01 |
| JOB-03 | `jobs`, `selling`, `mend`, 8 | PASS | P1 | E3 | A handler that stops in the middle runs again with the same id, and so does Stripe's key. Where nobody can know, a person is asked (8). An idea for all of it is a card |   | 2027-01-01 |
| JOB-04 | your own server, Vercel | PARTIAL | P2 | E2 | On your own server the app looks every 5 seconds without visitors. On Vercel the clock is a schedule: written and tested as an address, never watched for days | 9.1 | 2027-01-01 |
| JOB-06 | `smtp`, `post` | PASS | P2 | E3 | A real mail server in the tests, and real mails through Resend and Gmail with sender, answer address and the entry for the calendar. Whether one arrived is only known from the provider |   | 2027-01-01 |
| JOB-07 | `notices` | PASS | P2 | E3 | Only the person's own, read means what was seen, 30 on the page and a count up to 100, asked every 20 seconds while somebody looks |   | 2027-01-01 |
| JOB-08 | `jobs`, all with a promise to delete | PASS | P2 | E3 | Each thing to delete is one entry with its time. It runs once an hour, one that fails stops no other, and work that is still open stays |   | 2027-01-01 |
| ATOM-02 | access | PASS |   | E2 | Credits have a start. Tomorrow's can't be spent today. Whatever happens to a source later, what was over keeps its end and its reason. Before, every later event moved the end of old credits to that day |   | 2027-01-01 |
| ATOM-03 | access | PASS |   | E3 | `giveBack` says how many were used, so twice is once. A refund during a `spend` ends what came out of it, 20 rounds on Postgres. With the other order of locks it fails |   | 2026-12-31 |
| ATOM-04 | holds | PASS |   | E3 | `holds/race.test.ts` on Postgres 17: a holder with two wishes at once ends with one, 20 rounds. Zero, less and halves throw. Two offers that disagree on a number stop the start |   | 2026-12-31 |
| ATOM-07 | staff | PASS |   | E2 | Nobody else can suspend or restore, staff can't be suspended, sessions end, `restore` opens again |   | 2026-12-31 |
| ATOM-09 | lists | PASS |   | E2 | Four broken cursors mean the first page, among them a year and an id that Postgres can't read. A full last page has no next one, and an export that nobody takes stops reading. It needs no other block since teams use it and not the other way round |   | 2026-12-31 |
| ATOM-10 | uploads | PARTIAL | P2 | E2 | The store is asked for size and type before a file counts, and a confirmed file can't be swapped. Each has an owner, strangers get nothing, and what nobody finished, what was removed and what belonged to a deleted account is deleted, also after the store was away. Raced on Postgres. A stand-in answers like S3, no real store was asked, and nobody looks inside a file | 9.1 | 2026-12-31 |
| ATOM-11 | public-api | PASS | P2 | E2 | The address was missing: `answerProjects` was there and no route asked it. Now each framework gets its route, and a browser test asks it without a key. Members only, limits hold. New since the split from `keys` |   | 2026-12-31 |
| ATOM-14 | keys | PASS | P1 | E2 | `keys/store.test.ts`: a key is its person, the table holds only hashes, six wrong forms open nothing, a suspension closes it and `restore` opens it, only its person deletes it. No expiry and no narrower rights, and the README says so |   | 2026-12-31 |
| ATOM-01 | `limits` | PASS | P2 | E2 | Holds for ten clicks at once. A window starts with the first click, so at its edge twice as many can pass in a short time. Its README says so |   | 2027-01-01 |
| ATOM-05 | `history` | PASS | P2 | E3 | A line is there exactly when its change is. It can be changed by whoever has the database, so it proves nothing to a court |   | 2027-01-01 |
| ATOM-06 | `agreed` | PASS | P2 | E2 | The words, who and when, and taking it back is a new line. Whether the words are enough is for a lawyer |   | 2027-01-01 |
| ATOM-08 | `profile` | PASS | P1 | E3 | The old address agrees, the new one answers, and a new password ends what somebody else has begun. The address at Stripe stays the old one and the README says so |   | 2027-01-01 |
| ATOM-12 | `teams` | PASS | P1 | E3 | See TEN-03 and BLK-10. Whoever was taken out doesn't come back with an old invitation, also when both happen at once (`race.test.ts`) |   | 2027-01-01 |
| ATOM-13 | collection | DEFERRED | P2 | E1 | Pictures in sizes, video, calendars of others and parcels are described and not built | 9.2 | 2027-01-01 |
| FORMS-02 | `forms` | PASS | P2 | E3 | Each site has its address, its way back and its limits, also when somebody makes up names. Staff see the messages of all sites, a customer only gets mail |   | 2027-01-01 |
| FORMS-01 | `forms` | PASS | P1 | E3 | With and without a script. The message and its mail are one transaction, spam waits on a shelf, and nothing that a visitor wrote goes to an address that they chose |   | 2027-01-01 |
| BOOK-03 | booking | PASS |   | E2 | The time itself carries the deadline, so no job is needed. Accepting afterwards is refused |   | 2026-12-31 |
| BOOK-01 | `booking`, `holds` | PASS | P1 | E3 | Two people at once for one time: one gets it, on Postgres in 20 rounds. Hours around the change of the clock, midnight and pauses are in `times.test.ts`. Two offers with one person share their `holds`, which is the same lock |   | 2027-01-01 |
| BOOK-02 | `booking` | PASS | P1 | E3 | Looking changes nothing. Moving and cancelling need a button, five moves a day at most, a time that is over can't be moved, and a question keeps its end. A new secret makes old links worthless, and that wasn't tried |   | 2027-01-01 |
| OP-01 | faults | PASS |   | E2 | Only the kind of error, the answer of a service and the place go to a chat or a model. A name without quotes stays in the database and the log |   | 2026-12-31 |
| OP-02 | watch | PASS |   | E2 | A new one is asked at once, one that can't be told stops nobody, and an old answer changes nothing |   | 2026-12-31 |
| OP-03 | ops | PASS |   | E2 | `retryJobs` starts only kinds that say `again = true`. A refund stays, and is named for a person. Errors of jobs come without their text |   | 2026-12-31 |
| OP-04 | `agents`, `ai` | PASS | P2 | E3 | The door is the same file as in 8 and has its tests in both. `ai` gives the credit back for an empty answer and keeps it when somebody leaves |   | 2027-01-01 |

## Commerce

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PAY-02 | selling | PASS |   | E3 | The old checkout is closed at Stripe first, and "do they have it" is asked with the new row in place. `selling/race.test.ts` on Postgres 17: 20 people pay in one tab and begin three times in another. With either order broken a test fails. What stays: a link of somebody else, opened while an own checkout is open, leaves that one payable |   | 2026-12-31 |
| PAY-03 | selling | PASS |   | E2 | Whoever opens a guest's link may use it. The portal asks Stripe who paid and wants that address, confirmed. Found on the way: their next purchase used the customer, and so the card, of the guest. It doesn't any more |   | 2026-12-31 |
| PAY-10 | selling | PASS |   | E2 | It notes until when every event is known: four days, more than 30 days and Stripe down in between, all in `selling.test.ts`. Lists are read to the last page. A clock job that comes to nothing asked never again, found on the way, and now asks the next day |   | 2026-12-31 |
| PAY-01 | `selling` | PASS | P1 | E4 | Price, product and currency come from Stripe by name, and the page sends only the name. Codes that don't fit, a code for everything and a total of zero are tested. Taxes are a setting at Stripe |   | 2027-01-01 |
| PAY-04 | `selling` | PASS | P1 | E4 | The signature is checked with Stripe's own code, and an event only says that it is time to ask Stripe. The way back from the payment gives nothing |   | 2027-01-01 |
| PAY-05 | `selling` | PASS | P1 | E3 | Left, waiting for the bank, failed later and paid late all have a test. Nothing is open before the money is there |   | 2027-01-01 |
| PAY-06 | `selling` | PASS | P1 | E3 | Twice, late and in the wrong order: an older answer never writes over a newer one, and one purchase gives one right. A mail can come twice, and its words are true both times |   | 2027-01-01 |
| PAY-07 | `selling` | PASS | P1 | E3 | A link works once and for one account, also when two open it at once. A word that many people know opens nothing, and before this review it would have |   | 2027-01-01 |
| PAY-08 | `selling` | PASS | P1 | E3 | Money back ends what it paid for and is "done" only when Stripe says so. A bank that takes money ends the access, winning brings it back. A part of the money back changes nothing, and the README says so |   | 2027-01-01 |
| PAY-09 | `access`, `selling`, `uploads` | PASS | P1 | E3 | The next question after the end is a no. A signed address of a file works on for a minute |   | 2027-01-01 |
| BILL-01 | selling | PASS |   | E2 | 500 credits in each of the 181 minutes around the turn. A month that Stripe calls active and whose card then fails takes its credits back, found on the way |   | 2026-12-31 |
| BILL-02 | `selling` | PASS | P1 | E3 | Another plan in the middle of a month takes along what was used, a bill that the card doesn't pay takes nothing that is paid, and the clock asks Stripe again each hour |   | 2027-01-01 |
| BILL-03 | `selling` | PARTIAL | P2 | E1 | The README names who is the seller, and what Stripe does with taxes and bills. Nobody with that job has read it | 9.1 | 2027-01-01 |
| BILL-04 | `selling` | PASS | P1 | E3 | Withdrawing works with an account and as a guest, by itself within 14 days and by a person afterwards. Money that doesn't go back rings an alarm until it does. Whoever deletes the account pays no more |   | 2027-01-01 |
| BILL-05 | selling | PARTIAL | P2 | E4 | Card, subscription, codes and refund ran in a Stripe sandbox. Debit and a restricted key did not | 9.1 | 2026-12-29 |
| BILL-06 | collection | DEFERRED | P2 | E1 | No cart, no stock and no parcels: the README sends you to Shopify or Medusa | 9.3 | 2027-01-01 |

## Models and chat

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AI-04 | 6, 7, 8 | PASS | P1 | E3 | `work.test.ts`: silence, a broken line and a stop before the first word cost the guess, a no with a number costs nothing. `store.test.ts`: four ways of failing in `pay`. Seen failing, and again after the code was broken on purpose. The guess isn't marked as one, see 6.3 |   | 2026-12-31 |
| AI-05 | 6, 7 with `access` | PASS | P1 | E3 | Credits pay when a limit is full: only then, as many as the next call needs, and none for a provider that is down. Twenty answers at once on a real Postgres take twenty. **Found and mended, seen failing:** a credit would have been taken although the limit for everybody was full, and somebody with credits waited a minute for an answer of their own |   | 2027-01-01 |
| AI-01 | 6, 7, 8 | PASS | P1 | E3 | The server has the list, the prices and the keys. A page names a model of that list, and in 8 only the folder of the agent does |   | 2027-01-01 |
| AI-02 | 6, 7, 8 | PASS | P1 | E3 | Every question has the person in it, streams too, and an answer of somebody else is "not there" |   | 2027-01-01 |
| AI-03 | 6, 7, 8 | PASS | P1 | E3 | One answer at a time for a conversation. The same question twice is one, also after it got lost on its way: the browser sends it again with its id |   | 2027-01-01 |
| AI-05 | 6, 7, 8 | PASS | P1 | E3 | Money is put aside before each call under a lock. Who has nothing left asks no model. Length, steps and the number of answers at once have an end. Each limit and each task says what is sure, what is estimated and what is left, and the books add up to the same: `store.test.ts` |   | 2027-01-01 |
| AI-06 | 6, 7, 8 | PASS | P1 | E3 | Stopped, cut off, refused and too expensive each have their words. Markdown becomes elements, pictures from elsewhere are links, and a link shows its host |   | 2027-01-01 |
| AI-07 | 6, 7 | PASS | P2 | E3 | Only the person's own files are found, each answer says where it read, and a file that is gone is found no more. What an answer has quoted stays in its conversation, and the page says so before somebody deletes a file |   | 2027-01-01 |
| AI-08 | 6, 7, 8 | PASS | P1 | E3 | `poison.test.ts`: a page with orders in it gets nothing out, now and later in the conversation. A yes belongs to what was seen, and words of strangers together with private ones ask before anything leaves |   | 2027-01-01 |
| AI-09 | 6, 7, 8 | PASS | P1 | E3 | What may have cost something counts until the provider says otherwise. Tries have an end, and no tool runs twice because a model was asked again |   | 2027-01-01 |
| AI-10 | 6, 7, 8 | PASS | P2 | E2 | Traces have no words. `PROVIDERS.md` says for each provider what it gets, how long it keeps it and whether it trains on it, read on their own pages on the day it says. Hosts behind OpenRouter that train get no question: the test failed before |   | 2027-01-01 |
| AI-11 | 6, 7, 8 | PARTIAL | P2 | E2 | `bun run questions` in 6 asks twenty questions about made-up files, and code checks the answers. Each check was tried with a good and a bad answer. `faults` and `cases` do the same for 7 and 8. The twenty were not put to a real model yet, because that costs money | 9.1 | 2027-01-01 |
| AI-12 | 6, 7, 8 | PARTIAL | P2 | E4 | Claude, OpenAI and OpenRouter answered with tools, pictures and searches in December 2026, for a few dollars. Voice and calls were only tried with made-up providers | 9.1 | 2027-01-01 |
| AI-13 | collection | DEFERRED | P2 | E1 | Search by meaning is in Postgres. Nothing else before its numbers say so |   | 2027-01-01 |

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
| RUN-10 | 7, 8 | PASS | P1 | E3 | 8-agent-service 1.10.2 and 7-ai-agents 1.11.0, each with today's build on one Postgres, side by side for a while: an answer in the middle was finished by the new one after the old was killed, the old one still worked on the new tables, a flow went on after its yes and a no counted. A yes to a question of the old version does nothing when the tool may have changed since: the page says "Not done", and no mail went out |   | 2027-01-01 |
| TOOL-02 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: a tool that was switched off, changed its words or risk, or began to ask since the yes doesn't run. New code under the same words isn't noticed, see 6.1 |   | 2026-12-31 |
| TOOL-01 | 7, 8 | PASS | P1 | E2 | Every tool read against what it says about itself. **Found and mended:** a tool that reads could forget what it brings, and in 7 that counted as harmless. Now the types demand it. One tool for apps had said nothing |   | 2027-01-01 |
| TOOL-03 | 7, 8 | PASS | P1 | E3 | `work.test.ts`, `approval.spec.ts`: a yes is for one call of one person, with its input, the tool as they saw it and seven days. **Found and mended:** "don't ask again" beat every tool, had no end and no page to take it back. Now `confirm_each` asks each time, and a standing yes ends after 90 days, with a change of the tool, or with a click |   | 2027-01-01 |
| TOOL-04 | 7, 8 | PASS | P1 | E3 | `work.test.ts`: two at once, somebody else, a no, too late, changed since, the same yes again |   | 2027-01-01 |
| TOOL-05 | 7, 8 | PASS | P1 | E3 | `poison.test.ts`: a model that follows every instruction of a page gets nothing out, with a standing permission too. **Found and mended, each seen failing:** what the code of a flow fetched counted as harmless; a correction that quotes the model counted as the words of the person; a caller couldn't say that a letter is from somebody else; a connected tool that "only reads" opened any address without a question |   | 2027-01-01 |
| TOOL-06 | 7, 8 | PARTIAL | P1 | E3 | `sandbox.docker.test.ts` in ordinary Docker: no way out, no socket of Docker, no rights, memory, programs, time, no key. Again on 2027-01-01 with the lockfile of today. gVisor and Kata never | 9.1 | 2027-01-01 |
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
| TEAM-09 | 8 | DEFERRED | P2 | E1 | No more machinery for teams before a real flow needs it |   | 2027-01-01 |
| SVC-06 | 8 | PASS | P1 | E3 | `front.test.ts`: a conversation from yesterday finds the money of today used up. A window lasts 24 hours from its first use |   | 2026-12-31 |
| SVC-10 | 8 | PASS |   | E2 | `app.test.ts` and `incident.test.ts`: a key starts only its agents, and its flows reach only its apps, also by way of a helper. Without the check the test fails. An older key reaches no app until `key change` |   | 2026-12-31 |
| SVC-01 | 8 | PASS | P1 | E3 | `app.test.ts` with two callers and each right. Nobody hears that a task of somebody else exists, and a caller for some agents doesn't answer for others, except for helpers that its own agent sent |   | 2027-01-01 |
| SVC-02 | 8 | PASS | P1 | E3 | Only `for` names a person, and the same name under two callers is two people |   | 2027-01-01 |
| SVC-03 | 8 | PASS | P1 | E3 | `front.test.ts`: the browser says an id and a text. New: the service doesn't start when the agent for visitors, or one that it can ask, has a tool that changes something or shows what is private |   | 2027-01-01 |
| SVC-04 | 8 | PASS | P1 | E3 | Start, follow, more words, yes, stop, and coming back with the number of the last event. A key that was taken back closes an open stream within ten seconds |   | 2027-01-01 |
| SVC-05 | 8 | PARTIAL | P2 | E3 | Telegram, Slack and GitHub with made-up ones: who is allowed, twice the same, and where the answer goes. A spoken yes does nothing. None was tried with the real one | 9.1 | 2027-01-01 |
| SVC-07 | 8 | PASS | P2 | E3 | `whole.test.ts` kills the built server and another one goes on. Two clocks that start the same task start one, because the id is theirs |   | 2027-01-01 |
| SVC-08 | 8 | PARTIAL | P2 | E2 | Two copies on a laptop did 40 tasks in 39 seconds, one of them killed in the middle. Nobody knows where it bends | 9.1 | 2027-01-01 |
| SVC-09 | 8 | PARTIAL | P2 | E1 | `docs/ai-architecture.md` says with dates what real models did, and `docs/hosts.md` where it ran. For channels, voice and the factory there is no such list | 9.1 | 2027-01-01 |

## Release and operations

| Check | Scope | Result | | | What we saw | Next | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REL-02 | collection | PASS | P1 | E3 | `lib.test.ts`: a change in `scripts/new.ts`, `gate.ts`, the manifest or what puts blocks in tests new projects, and a new version alone tests none |   | 2026-12-31 |
| REL-04 | collection | PASS | P2 | E3 | Each guard was seen failing for its reason: 27 questions for the owner taken out one by one in every run (`scripts/broken.ts`), a schema change that an old copy can't take, text that is too wide at twice its size, a block that the index page doesn't name, an address without a line in `docs/doors.md`. A broken image was found by `bun run images` and not before: code took a type from the tests, which are not in an image. `bun run check` says it now, and found a second place at once |   | 2027-01-01 |
| REL-11 | blocks | PASS | P1 | E3 | `scripts/races.ts` runs every race test on Postgres 17, in the gate after the blocks are in and with `bun run images`. Without Docker, or when a test was skipped, it fails: `races.test.ts` |   | 2026-12-31 |
| REL-19 | collection | PASS |   | E2 | No workflow file anywhere, no `gate-*` folder left, own containers stopped |   | 2026-12-31 |
| REL-20 | smtp | PASS |   | E3 | The test of the calendar mail failed 3 times in 6 runs: its stand-in server waited for the end of a mail in one piece. Mended, 0 in 60 |   | 2026-12-31 |
| REL-01 | collection | PASS | P2 | E2 | `scripts/gate.ts` says what it runs for which change, and the guides name the commands. What came out of a gate isn't kept, only that the push went through |   | 2027-01-01 |
| REL-03 | collection | PARTIAL | P2 | E2 | The hook is on here and comes with the installation. GitHub would take a push without it, and what is set there was not looked at. One person works on it | 9.1 | 2027-01-01 |
| REL-05 | all templates | PASS | P2 | E3 | Each run has its own database, port and mailbox. A test that failed once is looked into and never tried again: two faults of this month were found that way |   | 2027-01-01 |
| REL-06 | 5 to 8 | PASS | P2 | E3 | What runs with Postgres, with made-up services and with real ones stands in each row here |   | 2027-01-01 |
| REL-07 | all templates | PASS | P2 | E3 | See SEC-13. A fault in a page has a browser test, one in a lock a race on Postgres |   | 2027-01-01 |
| REL-08 | 4 to 8 | PASS | P1 | E3 | A built server without its settings stops and names them, also without `NODE_ENV`. 6 and 7 let a script answer real people when the name of a key was misspelled. Now they need a model or `SCRIPT=on`, as 8 does (`env.model.test.ts`) |   | 2027-01-01 |
| REL-09 | Vercel, your own server | PARTIAL | P2 | E2 | `docs/hosts.md` has each place with its date. Going back to the release before was never tried on Vercel | 9.1 | 2027-01-01 |
| REL-10 | your own server | PARTIAL | P2 | E3 | Users, rights, a private database, backups and TLS were seen on a laptop. `harden.sh` never ran on a rented server | 9.1 | 2027-01-01 |
| REL-12 | 5 to 8 | PASS | P1 | E3 | `updates.ts` on each push: a database of the last release with rows in every table gets today's migrations. `restores.ts` brings a backup back into an empty one |   | 2027-01-01 |
| REL-13 | 5 to 8 | PASS | P2 | E3 | `watch`, `faults` and `ops` ring for broken promises, late jobs and full connections, and the alarm was seen in a real mailbox. The proxy writes how long each request took, tried on a real Caddy, and `VPS.md` has the line that shows the slow ones |   | 2027-01-01 |
| REL-14 | 5 to 8 | PASS | P2 | E3 | Database away, model down, mail down, Stripe down, files down: each has a test that says what people see and what goes on afterwards |   | 2027-01-01 |
| REL-15 | collection | PARTIAL | P2 | E1 | `VPS.md` and the block `ops` say what to do. Nobody has played it through with a watch | 9.1 | 2027-01-01 |
| REL-16 | all templates | PARTIAL | P2 | E2 | Weight of each page has a budget that fails the build, and money one per task. There is none for answers per second or a queue | 9.1 | 2027-01-01 |
| REL-17 | collection | PASS | P2 | E2 | `releases.md` has numbers from `bun run measure`, and the check wants version, tag and entry to agree. What is new since has no version yet |   | 2027-01-01 |
| REL-18 | collection | DEFERRED | P2 | E1 | One server and one database, or two copies behind a proxy | 9.1 | 2027-01-01 |
