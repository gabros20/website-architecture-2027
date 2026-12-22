# Move an existing project onto a template

The old project stays live and untouched until the new one has proven itself. Never rewrite in place.

## 1. List what exists

Write `MIGRATION.md` in the new project, with one row each and a status:

- **Addresses.** Every public page, from the sitemap, the routes in the code, and the search console if there is access. Include feeds, files and old redirects.
- **Tasks.** What visitors and staff do: search, send a form, log in, pay, export.
- **Data.** Where it lives, how much, who may see it, what must not be lost.
- **Connections.** Mail, payments, analytics, webhooks, scheduled jobs, domain records.
- **Numbers today.** Page weight, load time, search positions if known. Without them nobody can say it got better.

Ask the owner which rows can go. Most old projects carry pages and features nobody uses.

## 2. Pick the template

By the list, not by the old stack. A Next.js site without logins usually fits `2-astro-vanilla`. A WordPress site with a shop does not: keep the shop where it is and link to it.

## 3. Pin the behaviour down

Before building, write browser tests for the important tasks, and run them against the **old** site. They describe what must stay true. Then run the same tests against the new one.

## 4. Rebuild in slices

1. Design values into `DESIGN.md`: read them from Figma or from the old site's computed styles.
2. Content out of the old system into files or the database, with a script that can run again. Never copy by hand.
3. One page type or task at a time, end to end: page, data, test. Mark its row.
4. Keep every address. Where one has to change, add a permanent redirect in the same step.

Move behaviour, not code. Code from the old stack comes along only when it is plain logic with a test.

## 5. Compare

| Check | How |
| --- | --- |
| Addresses | request every old address on the new site: 200, or a redirect to a 200 |
| Titles, descriptions, canonical links | compare per page. A difference is a decision, not an accident |
| Looks | screenshots of both, side by side, phone and desktop |
| Tasks | the tests from step 3 |
| Data | row counts, and a few records checked by a person |
| Speed | the numbers from step 1, measured the same way |

## 6. Switch

Ask before each of these. They affect real visitors.

1. Lower the lifetime of the domain record to 5 minutes, a day ahead.
2. If data changes during the move: pause writing on the old one, copy the last changes, compare counts.
3. Point the domain at the new one. Test the main task on the live address at once.
4. **Way back:** the old one keeps running, unchanged. Going back means pointing the domain back. Write down until when that is safe: once people create data in the new one, going back loses it.
5. Watch errors, missing pages and form submissions daily for the first week.

## 7. Switch the old one off

After two quiet weeks, and only with the owner's clear yes:

1. Save a full copy of the old code, data and files somewhere the owner controls. Restore it once, to prove it works.
2. Remove its scheduled jobs, webhooks, keys and accounts at other services.
3. Stop it. Wait a week. Then delete it.
4. Write in `MIGRATION.md` what moved, what was dropped, and where the copy is.
