---
title: Decisions
updated: 2027-01-01
---

# Decisions

**In short:** templates stand alone, share one design system, use Bun, and prove their promises with checks. Each entry says what would change our mind.

## D1. Templates are full copies, not packages

2026-12-22. A template must work after `cp -R`, so it carries its own tooling and lockfile. Files that several templates need live in `shared/` and are copied by `bun run sync`; a check fails when a copy differs.
**Instead of** a workspace with shared packages, which breaks as soon as one folder leaves the repo.
**Changes if** the shared part grows beyond what a person can review in one sitting.

## D2. Bun runs types, lint, format and tests

2026-12-22. One pinned tool and one settings file replace four. The quick check takes about a second (measured). `2-astro-vanilla` keeps Node 24 and pnpm, because its tooling was built and tested there. From S1, S3.
**Changes if** a rule we need exists only in ESLint.

## D3. Plain CSS with tokens, no Tailwind

2026-12-22. Six templates share about 2.5 KB of CSS (compressed) with the same class names, including the one-file template that has no build. Moving up a stone keeps the markup. From S11, S12.
**Instead of** Tailwind, which needs a build and gives the one-file template a different language than the rest.
**Changes if** a project brings a Tailwind design system. Then use it in that project.

## D4. TanStack Start for the full-stack template

2026-12-22. Types from the address to the server function, 103 KB of JavaScript where the same app in Next.js sends 185 KB (measured, `bench/nextjs-fullstack`; S5 and S6 point the same way), and hosting anywhere through Nitro (S18). Details in [stacks](topics/stacks.md).
**Instead of** Next.js, still the safer choice when a team knows it or needs its image and cache services on Vercel.
**Changes if** its releases slow down, or our own load test shows no gain.

## D5. The database prevents double bookings

2026-12-22. One row per tool and day, with a primary key. A check in code can pass twice when two requests arrive together. Measured on Postgres 17: of 50 overlapping requests, one wins.

## D6. Tests run on this machine before a push, not on a hosted service

2026-12-22. The pre-push hook tests every template the push touches. The five light ones take 20 seconds together (measured). A project made from a template does the same with its own `.githooks/pre-push`, so no GitHub Actions minutes are used anywhere (the user's decision, 2026-12-23; before that the templates came with a workflow file). More in [fast-checks](topics/fast-checks.md).
**Changes if** more than one person pushes here. Pull requests merged on GitHub are not tested by a hook.

## D7. New package versions wait three days

2026-12-22. The attack in S10 reached people who installed on the same day. Waiting gives others time to notice (opinion). Bun refuses younger versions, and versions are pinned exactly.

## D8. Effect and Flashwright are not used

2026-12-22. Effect adds a way of writing code that every reader has to learn, and no template needs it yet. Flashwright (S4) reports 30 to 35% faster browser tests, but it is a fork by one group with access to every test run. Our browser tests take 6 to 17 seconds.

## D9. Zod does not generate code

2026-12-22. Zod speeds itself up with generated code. Our security policy forbids that, and Firefox logs an error on every page. `src/lib/zod.ts` turns it off. Found by running the tests in Firefox, now caught in Chromium too.

## D10. Lighthouse runs three times, and five times after a failure

2026-12-22. In 30 runs, load time within a page varied by 1 to 10% and stayed at least 260 ms under the limit. Three runs settle a pass. A failure is measured again with five, and that result counts.
**Changes if** a page gets within 10% of a limit.

## D11. A folder name says which stack is inside

2026-12-22. The number is the stepping stone, the words are the stack: `4-react-spa`, not `4-app`. Demo titles follow the same rule. Object names such as "Postcard" or "Ledger" were proposed and turned down by the owner, because a person who gets the link would not know what they are looking at.
**Changes if** a template changes its stack. Then its folder name changes too.

## D12. Schemas use Zod Mini

2026-12-22. The same schemas with checks written as functions. Measured in our templates: `4-react-spa` 108.9 to 95.2 KB, `5-tanstack-start-fullstack` 118.0 to 104.1 KB of JavaScript. The small build has no built-in messages, so every check a person can see carries its own text.
**Changes if** full Zod gets as small, or agents keep writing the long form by habit and the type check has to correct them.

## D13. Smooth motion has a limit on our code, and a live graph for the rest

2026-12-22. A test fails when the main thread works too long per frame on a processor slowed four times. Measured: shader 1.1 ms, 3D chair 3.2 ms, pinned section 1.5 ms, with limits of 4, 8 and 4. Test browsers have no graphics chip, so frame times there would be noise. The page shows those live instead, in the visitor's own browser. A frame counts as late against the screen's fastest steady pace. Against the median, a page that was slow on every frame reported itself as normal.
**Changes if** the tests get a machine with a real graphics chip. Then dropped frames can have a limit too.

## D14. The React app talks to its API with fetch and a schema

2026-12-22. This template exists for an API somebody else may own, in any language. fetch with Zod Mini works with all of them and costs 5.6 KB. tRPC (10.5) and oRPC (11.7, both with a form check) need a TypeScript server in the same project, and Effect costs 52.7. Raw result in `bench/data-link/results.json`. Speed is not measured yet.
The app gets its data through `createHttp(send)`, so a test, the sample API and the network are the same to it. `VITE_SAMPLE_DATA=true` puts the sample API into the build, for a preview without a backend.
**Changes if** the server is ours and in TypeScript. That is `5-tanstack-start-fullstack`, which has a typed call built in.

## D15. A change shows at once and undoes only itself

2026-12-22. The first version of the pattern kept a copy of the whole list and put it back on an error. Two quick changes broke it: the first answer reloaded the list while the second was on its way, so its row jumped back, and one refusal undid both. The error of the first was lost too, because `useMutation` only reports the last call. Now a change marks one row, a refusal unmarks that row, the list reloads after the last answer, and each call catches its own error. A browser test covers it.

## D16. A site with a few React parts stays on Astro

2026-12-22. Two pages of `3-astro-react-islands` built again with Next.js 16.5, with the same React files, styles and words. JavaScript for a page to read: 0.1 KB with Astro, 117.4 with Next.js. For the planner: 59.4 and 117.4. Both exported as static files, compressed the same way, and both had to add a machine and a day correctly before the number counted. Run it with `bun run.ts` in `bench/nextjs-islands`. Next.js keeps the layout alive between pages and loads the next one in advance, which this does not weigh.
**Changes if** most pages of a site become interactive. Then `4-react-spa` or `5-tanstack-start-fullstack` fits, and the React files can move there: they ran in Next.js without a change.

## D17. A few pages with one interactive piece need no framework

2026-12-22. The booklet planner of `1-vite-vanilla` written twice, built by the same Vite: 1.3 KB of JavaScript as a custom element, 57.6 KB with React 19.3. The same clicks gave the same page in both. React needs less code, 101 lines against 135, and it cannot forget to update a corner of the page. Run it with `bun run bench` in `bench/vite-react`.
**Changes if** several pieces on a page depend on each other. Then the lines saved are worth the weight, and `3-astro-react-islands` keeps the rest of the site light.

## D18. The three app stacks were reviewed as foundations

2026-12-23. Claude tried to break them, GPT Astra 6.3 read the code, and both checked the current docs. Both came to the same answer: keep the structure, fix the edges. The layout of the folders, the database rule against double bookings, the schema at the API and cookie sessions all stay. Fixed in 1.4.0: [releases](releases.md).
Each app template now has a table "Change a part" in its `AGENTS.md`. We name the one place where a part lives. We do not add interfaces for parts nobody has swapped yet, because a wrong guess costs more than the change.
**Changes if** the same part is swapped in two real projects and the table turned out wrong.

## D19. A Next.js template beside TanStack Start

2026-12-23. Built as `5-nextjs-fullstack`: the same app, database code, words and tests as `5-tanstack-start-fullstack`, for teams and hosts that work with Next.js. Start stays the default (D4). What both need is shared (`shared/fullstack`), so a fix reaches both.
- **Reads** in Server Components through functions of the feature, which find out themselves who asks and return only public fields. **Changes** in Server Actions made by one function, `change(schema, work)`, that checks the person and the input first and calls the same store.
- **Every page is made for its request.** The security policy allows only scripts that carry the random value of that answer. Tested before: with a prepared page part it blocks a script on each page, and hashes alone blocked 6 to 11.
- **`cacheComponents` stays off**, although new projects have it on. With it a page starts to stream at once, so a missing machine answers 200 instead of 404, and it brings nothing to pages that wait for the visitor anyway. GPT Astra 6.3 was asked separately and came to the same answer.
- **Languages** without a package: `proxy.ts` picks the language, pages read it from the address.
**Changes if** Next.js supports a random value in the policy together with prepared pages, or makes `cacheComponents` the only way.

## D20. Security of the full-stack templates: what holds by itself, and what the project decides

2026-12-23. Claude attacked both full-stack templates on a real server setup (Docker, Caddy with HTTPS, Postgres 17), GPT Astra 6.3 read the code separately. Every hole we could show is closed and has a test or a measured proof: [releases](releases.md), [hosting and security](topics/hosting-security.md).
Left to the project, and named under "Before a real launch" in both `AGENTS.md`:
- **Address checks by mail.** Built in since D21, they start with a mail key. Without one, sign-up tells whether an address has an account.
- **A limit per account next to the one per visitor.** It would let anybody lock somebody else out. A second factor is the better answer for accounts worth stealing.
- **One database role for the app and the migrations.** Two roles would protect the tables from the app itself, but every new table needs its rights then. The role is no administrator, which was the real danger.
- **Images by version, not by digest.** `postgres:17-alpine` brings its security fixes with the next deploy. A digest needs a robot that updates it.
**Changes if** a project keeps data where one of these is not enough.

## D21. What most products need is a tested block, not part of the template

2026-12-23. We went through the products people build now (team tools, shops with subscriptions, AI apps, APIs, booking) and looked where the full-stack templates leave them alone.
- **Every product needs it, so it is built in:** confirmed addresses, lost and changed passwords, deleting the account, mail behind one function, and `--blank` with accounts only.
- **Most need one or two, never the same ones, so it is a block:** teams, webhooks, jobs, long lists, credits, an API with keys, uploads, AI answers, an area for staff, notices. Built in, each one would be code that most projects have to understand and delete.
- **A block is code that runs.** `scripts/all-blocks.ts` puts all of them into a blank project of both templates, and the gate runs their tests with every push. Prose or untested snippets would be wrong after the next release of a library.
- **HTTP parts take a `Request` and return a `Response`,** so one block works in TanStack Start, in Next.js and in a test.
- **Dates have milliseconds.** Postgres keeps microseconds, JavaScript cuts them off. A list paged by date showed 14 of 130 rows because of that. The in-memory Postgres of the tests never makes microseconds, so the test writes one itself.
- **Google is built in, and off without its settings.** It touches the login, the settings, the forms and the account page, and a block can only add files.
- **Not covered:** payments end to end, and a connection that stays open for chats. They depend on a service or a product. An upload was tested against the signature Amazon publishes, not against a real store.
**Changes if** most projects add the same block on their first day. Then it belongs into the template.

## D22. AI apps get two templates, one engine and no agent framework

2026-12-24. Planned as `6-ai-chat` and `7-ai-agents`, both on top of the TanStack Start template. The whole plan, with what was left out: [the AI templates](../docs/ai-architecture.md).
- **Two, because the machinery changes once.** A chat finishes inside one request, an agent outlives it. Assistant, team and factory are folders in the second one that can be deleted.
- **The loop and the long runs are ours, in Postgres.** None of the engines we compared runs with only Postgres, on Bun, with the in-process database of our tests and on Vercel. AI SDK 7 makes the single model call.
- **A conversation only grows, and is stored as `json`.** Measured: `jsonb` reorders keys, `json` keeps every byte. Providers charge more for a changed beginning, and current Claude models can refuse it.
- **Limits reserve before a call and settle after it.** Measured on Postgres 17: 50 at once against a limit of 10 let 10 through. Settling without a fixed order of locks deadlocked, with one it did not.
**Changes if** an engine covers all four, or the first proof of the plan fails.

## D23. The agent engine saves every step, and we pay for it in queries

2026-12-24. Measured on Postgres 17 next to the app: a saved step costs 17 ms and 63 short queries, a plain loop 0.1 ms and none (`bench/agent-steps`). A database 1 ms away makes it about 80 ms. We keep it, because a model call takes seconds. Later that day it came down to 15 ms and 42 queries: a step now reads the conversation once instead of twice, and a test holds the number of queries.
What it buys is on the start page of `7-ai-agents`, recorded by a test from both programs. The server dies while an approved tool places an order. The loop of the AI SDK orders again when the person retries. Ours orders once and says that it can't be sure.
- **The chat window is ours too.** 18.8 KB instead of 66.7 KB with `useChat` and `react-markdown` (`bench/ai-chat`, both without React). The server already saves the parts of an answer for reloads, so the browser only reads that list.
- **The page shows a recording, not a live run.** A public page that starts jobs would be work for anybody who holds down a key.
**Changes if** steps get much shorter than a second, for example with small models on the same machine. Then several steps could share one save.

## D24. AI comes to an existing project through a door, not as packages

2026-12-24. **Replaced by D26** on the same day, before it was built. The page has the new plan, and what became of this one with what we rejected: [AI in a project that already exists](../docs/ai-in-existing-projects.md).
- **The AI templates stay full-stack projects.** Their server gets plain HTTP addresses for everything a screen needs, so it can also run headless behind a website.
- **Beside or inside.** A site without a server forwards `/ai/*` to the AI server, under one address and without CORS. A TanStack full-stack project gets the code itself.
- **Inside is a computed difference, not a copy.** Measured: the chat merged into the full-stack demo adds 127 files and conflicts in 7, at 10 places.
- **A limit per visitor address is not the safety net of a public chat.** Vercel hides that address from a server behind it. Visitors share a daily budget of their own.
**Changes if** answers don't stream through the forwarding, or projects can't run a second server.

## D25. An agent is a service, not a web app

2026-12-24. Designed. The whole plan with the attacks on it: [The agent as a service](../docs/agent-architecture.md).

- **A chat is an app, an agent is a worker.** The chat stays on the full-stack template. The agent gets a template of its own without pages: `8-agent-service`.
- **An agent is a folder with one text file.** All clients use the same nine addresses: terminal, web app, desktop, another agent.
- **More agents are more tasks, not more containers.** Containers only add capacity.
- **Teams and factories are ordinary programs** that start tasks with an id they can work out again. Started twice, they do everything once, so they need no workflow engine.
- **The engine is the one of `7-ai-agents`,** kept once in `shared/`. Measured without the web app: 66 ms to start and 51 MB, against 149 ms and 105 MB.

**Changes if** eve runs on Bun with only Postgres and puts money aside before a call, or the AI SDK's HarnessAgent becomes stable without a sandbox.

## D26. AI comes to an existing project through a door, not through a merge

2026-12-24. Built and tried with a static site, TanStack Start and Next.js: [AI in a project that already exists](../docs/ai-in-existing-projects.md).

- **The agent service runs beside the project.** One file without dependencies stands between it and the browser: it holds the key, says who is asking, and fixes the agent and the money.
- **A static site forwards `/api/*` and adds a button.** A visitor is a random number in a cookie. An app mounts the same file in a route and passes on its own login.
- **The agent reads the site when it is asked,** from `llms.txt` or the sitemap. No crawler and no index, so nothing is ever out of date.
- **One window for all of them,** 5 KB without a framework, from the same address, loaded with the first click.

**Changes if** a site has so many pages that their list no longer fits into a request, or visitors have to find their conversations again on another device.

## D27. Pages of strangers are read once, in pieces, by our own reader

2026-12-24. Measured with pages made to hurt and with twelve real ones.

- **Defuddle finds an article better than we do, and it could stop the server.** It needs a tree and goes over it many times, in one go. 50 KB of boxes in boxes took more than ten seconds, and all that time nobody else got an answer. A limit on the size doesn't help, 23 KB already took four.
- **Ours has 250 lines and no tree.** It takes `<main>` or the article, leaves out menus, adverts and what a person can't see, and stops for others after every 32 KB. On the twelve pages it took 8 to 95 ms instead of 39 to 1,333, and lost only the addresses of pictures. On front pages it finds more.
- **A process of its own would have worked too,** but not in the same way on Vercel and on your own server, and it needs a time limit that ordinary long pages would run into.

**Changes if** agents often read pages where menus and adverts aren't marked as such. Then a service that reads pages is the next step, not a heavier library here.

## D28. Blocks are copied by the project's own command, and jobs stay a table

2026-12-28. Built and tried in four templates: [Building blocks](../docs/building-blocks.md).

- **`bun run add` instead of a registry.** It works out from the imports what a block needs, plans first, and writes nothing when a file is in the way. The shadcn command stopped in the middle there and reported success, and it knows neither migrations nor container settings.
- **Jobs stay a table in the database of the app.** Only that can save a message and plan its mail in one step, and it is the same on Vercel and on your own server.
- **The clock comes from outside where the host has none.** Each host gets its own, and all of them call the same address.
- **Freedom comes from protocols:** Postgres, SMTP, S3, an incoming webhook. No layer of ours in between.

**Changes if** a product needs an order, limits for each customer or a page for its jobs. Then pg-boss takes over behind `later`.

## D29. An agent may mend what an app has on a list, and the app keeps the promise

2026-12-28. Built in the full-stack templates and the agent service, and tried with separate programs: [Building blocks, 8a](../docs/building-blocks.md).

- **The app that raises an alarm sees to it that a person hears of it.** An agent looks first, and the deadline is a job in the app's own database. An agent that is down changes nothing but ten minutes.
- **Repairs are names on a list in the app,** without input, harmless at the wrong moment. Errors can be made by strangers to steer an agent, so what it can reach has to be boring.
- **A model only names the cause.** Code opens the app, does the repair and measures whether it helped.
- **One app takes the forms of all static sites,** as a line for each in the block `forms`. The browser sends straight to it, because forwarding makes all visitors one.
- **Measured, not assumed:** `bun run faults` asks the real model about eleven made-up faults. Run it after each change of its instructions or of the model.

**Changes if** a real model finds the wrong cause so often that people stop reading the reports. Then the alarm goes straight to them again: it is one setting.

## D30. What only one can have is an atom of its own, and booking is built on it

2026-12-29. Fourteen booking engines read, a prototype, then two blocks: [Booking](../docs/booking.md).

- **`holds` promises that nobody else gets it while it is yours,** and knows nothing of bookings. A loan or an order can use it as it is.
- **The promise is a rule in the database.** Checking first and saving then booked twice in 25 of 25 rounds. Drizzle can't describe the rule, so `bun run add` brings SQL of its own.
- **A thing is a name, an offer is a line in a file.** No tables for opening hours until somebody wants to change them without a developer.
- **The app decides, a calendar shows.** The mail carries the entry. No account at Google or Apple, and so no token that runs out.
- **Four kinds of message:** what happens if nobody reads it? A guest stands before a closed door (message), nothing (notice), the answer becomes no (question), a promise breaks (alarm).

**Changes if** nights or several units need other tables or another `hold`. Then meetings and rentals are two things.

## D31. Whatever is sold, the buyer gets one of five things, and payment is only one way to get them

2026-12-29. Forty formats, the code of three platforms and a model with 28 tests: [Selling](../docs/selling.md), [the notes](../docs/research/selling/README.md).

- **`access` for a time, `credits` to count, `hold` for what only one can have,** work by a person, or nothing. None of them knows Stripe.
- **Every right has a source.** When it ends, only what it gave ends.
- **The owner is a name.** A code is an owner whose name is a secret, so gifts, guests, vouchers and places for a company need no piece of their own.
- **Ask for the state, don't trust the event,** and give each question a number. Without the number an older answer was saved last.
- **Errors, things that must not be, and what happened are three pieces.** The worst mistakes with money throw no error.
- **No webshop.** With a cart, stock or shipping take Shopify or Medusa.

**Changes if** a format needs a column in `access` that the others don't, or a page has to know who took the money.

## D32. We make first versions that others take further, and each says where it stops

2026-12-30. What shadcn/ui does for components, for features and their servers: [Blocks](../docs/blocks.md).

- **A block is finished when its promise holds, its limits are written down, and a stranger can add the next thing.** Not when it can do everything.
- **Every template and every block has the same sections:** where it stops, how to build on it, and what to keep. `bun run check` fails without them.
- **What a block brings is written from its code,** so a list of tables or settings can't be wrong. What it can't do is written by hand, because no code says that.
- **Blocks need each other in one direction only,** and the check finds a circle.
- **The copy belongs to the project.** Improvements don't reach it by themselves. The release notes say what to copy.

**Changes if** projects ask for updates more often than for changes of their own. Then blocks have to become packages, and lose what makes them easy to change.

## D33. One first migration, until somebody has a copy

2026-12-31. The four chains had 43 migrations and nobody outside had run them. Each is one file now, `0000_start.sql`, and only `7-ai-agents` has a second one. It carries the date of the last migration that the demos have, so their databases skip it. On Postgres 17 the old and the new chain gave the same tables, and so did the released chain with the new one on top.
2027-01-01: for the agent service this was wrong until today. Its first file had four new columns and a new date, so a database of 1.10.2 stopped at a table that it already had. `scripts/updates.ts` now brings a database of the last release up to date before every push.
**Instead of** keeping a history that only we have, with columns that are made and changed again before the first row.
**Changes if** a copy is in use. From the first release that somebody runs, a released migration is never touched again.

## D34. The collection is MIT, and a copy keeps the notice in a file of its own

2027-01-01. The repository was public without a license, so nobody was allowed to do what the README promised. MIT allows all of it, also paid work, and asks only that its notice stays. `bun run new` writes the notice into `template.notice.txt`.
**Instead of** a `LICENSE` in each template. Hosts and package tools read that name as the license of the whole project, and a client's project isn't free to take.
**Changes if** keeping the notice gets in somebody's way. Then MIT-0, which asks for nothing.
