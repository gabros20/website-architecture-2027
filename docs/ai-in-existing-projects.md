# AI in a project that already exists

How a website, an app or a full-stack project gets the chat or the agents later, without starting over. Written 24 December 2026. It builds on [the AI templates](ai-architecture.md). `measured` means we ran it here, `read` means official docs, `opinion` is a judgement.

**Status:** designed, not built. Section 7 has the order of work. Checked on the same day against the code of eight other projects ([reports 9 to 11 and 16](research/ai/README.md)), which changed the parts marked “after the check”.

For agents there is a shorter way since then: [the agent as a service](agent-architecture.md) has no pages at all. A project that already exists talks to it over nine addresses. This page is about the *chat*, and about the pages and accounts around agents.

## 1. The answer

`6-ai-chat` and `7-ai-agents` stay full-stack projects. We don't split them into a server package and a client package. Three things make them fit an existing project:

1. **A door:** the server part answers plain HTTP addresses, so any screen can use it without our pages. That is the headless use.
2. **Two ways in:** the AI runs *beside* a project that has no server of its own, and *inside* one that is a TanStack full-stack project.
3. **Screens in two sizes:** a small element for pages without React, and a React panel. Both load on the first click.

| You have | The AI runs | Who is asking | Screen |
| --- | --- | --- | --- |
| `0-single-html`, `1-vite-vanilla`, `2-astro-vanilla` | beside | a visitor without an account | element |
| `3-astro-react-islands` | beside | a visitor without an account | React panel as an island |
| `4-react-spa` | beside | the person your API knows | React panel |
| `5-tanstack-start-fullstack` | inside | the account that is already there | the full pages, or the panel |
| `5-nextjs-fullstack` | beside | the person your app knows | React panel |
| A phone app, or another stack | beside | the person your API knows | your own, on the door |

## 2. The AI ladder

The same rule as everywhere: start on the lowest step that does the job, and climb when a named need forces it.

| Step | The need | Take |
| --- | --- | --- |
| No AI | Visitors look for a page | Search, better navigation, a page of common questions |
| One answer | A button that shortens, translates or fills in something | The `ai` recipe in a full-stack project. No conversation is saved |
| Chat | People ask in their own words, and the answers are in your content | `6-ai-chat`, beside or inside |
| Agents | It has to do something outside, remember, or work for longer than a request | `7-ai-agents`, beside or inside |

The step of the AI and the step of the site are two different questions. A single HTML file can have an agent behind it. It doesn't have to become a full-stack app for that.

## 3. What stands in the way today

Read in the code of both templates:

| Finding | What it means |
| --- | --- |
| `talk()` and `follow()` take a request and give a response | Asking and listening already work from any screen |
| Listing, opening, stopping and deleting a conversation are server functions of TanStack | No other screen can call them. **This is the main obstacle** |
| `currentUser()` is the only place that says who asks | Another way to know the person is one file |
| Every table refers to a row in `user` | A visitor and a person from another system need such a row too |
| The file tools search what the person added | A public chat has nothing to answer from |
| `useAnswer.ts` is 86 lines, and only its state is React | The part that asks, listens and reconnects can leave React |
| Static sites already forward `/api/*` (`config.hosting.api`) | The site and the AI can look like one address |
| The `climb` skill ends at step 5 | Nobody is told that the AI templates exist |

## 4. Beside: one address, two servers

The site forwards `/ai/*` to the AI server. The browser only ever sees the site.

```text
browser ── example.com/            → the site, static as before
        └─ example.com/ai/chat     → forwarded → the AI server: /api/chat, with its own database
```

- **No CORS, no token in the browser, no change to the security policy.** `connect-src 'self'` stays, and cookies belong to the site itself.
- **The site doesn't depend on it.** When the AI server is down, the button says so and every page still works.
- **Hosts:** Vercel forwards with a rewrite and waits up to 120 seconds for the next byte (read), and our browser part reconnects anyway. Caddy forwards too. Cloudflare's static hosting can't forward to another server from a settings file, so a site there needs a small Worker. Netlify cuts a forwarded answer after 26 seconds (read), so there the browser part has to reconnect. Next.js holds a forwarded stream back when it compresses (open bug), so it forwards in a route of its own.
- **Only the addresses of the door are forwarded.** Pages that a model wrote are never shown under the address of the site.

**Who is asking**, one of three, chosen by a setting:

1. **Accounts:** the login of the template, as today.
2. **Visitors:** a row without a name or address, made with the *first question* and not with a page view. Better Auth has this as a plugin (read). Signing up later can take the conversation along. Old visitors and what they asked are deleted after 30 days.
3. **Your own login** (after the check): your API signs a short note that says who the person is, good for five minutes, and the browser sends it along. The AI server checks it with the public key of your API. This also works when your API has another address or keeps its login in memory, and on phones. We first wanted to pass on the cookie of your app. That would give the AI server the whole login of the person, and it would fail in both of those cases.

**What a public chat knows** (after the check): `bun run learn` reads `llms.txt` with its Markdown pages when there is one, otherwise the sitemap, otherwise a list in the settings, because a single HTML file has no sitemap and a React app has no text in its HTML. It forgets pages only after a run that read everything. It saves the pages as files that belong to the site, not to a person. It runs after each deployment, and forgets pages that are gone. A visitor's chat has tools for these pages and nothing else: no files, no web, no connections, no sandbox.

## 5. Inside: the difference between two templates

A project from `5-tanstack-start-fullstack` gets the chat with `bun run add 6-ai-chat <project>`. There is no second copy of the code. The command makes an empty project of both templates, takes the difference, and merges it into yours.

Measured with projects made by `bun run new`:

| | |
| --- | --- |
| Empty full-stack project → empty chat project | 36 new files or folders, 19 changed files, nothing removed |
| Merged into the full-stack demo with all its pages, tables and words | 127 files added, 7 files with conflicts, 10 places |

The conflicts are lists where both sides added a line: the menu, the words, the tables, `package.json`. The command stops there and says what to keep. The migration isn't copied, because every project numbers its own: `bun run db:generate` writes it, and the command puts the line for pgvector in front.

The same command brings a project from `6-ai-chat` to `7-ai-agents`. There a conflict is more likely, because 35 files change and the engine is another one. Saved conversations have to survive it. Their tables mostly gain columns, and a test has to prove it with real rows.

## 6. The design under attack

| Attack | What came out |
| --- | --- |
| **Split client and server into two packages for everybody** | Rejected. Whoever starts with the AI would run two deployments with two versions for nothing. The line between them is the door, not a package |
| **Call the AI server from the browser across addresses (CORS)** | Rejected as the default. It needs tokens in the browser, and Safari blocks cookies of other sites. It is right for a widget on *other people's* sites, which is another product |
| **An iframe** | Rejected. Its own scrolling, focus and look, and the phone keyboard covers it |
| **A third template for the headless server** | Rejected. It would be `6-ai-chat` minus some pages, and would drift. `--headless` leaves the pages out when a project is made |
| **The door is used by nobody and breaks silently** | A real risk. Our own chat page uses the door in the browser too, and the element runs against the built server in the gate |
| **Somebody burns the budget of a public chat** | A real risk. Visitors get a budget of their own for each day, so they can't use up that of the accounts. After the check: the shared budget alone is an off switch that anybody can press, so visitors are off until you switch them on, and the site's own host limits by address, because only it knows the real one. Behind two proxies all visitors would otherwise count as one person (read) |
| **Two logins with the same cookie name under one address** | Would sign people out of the site. The AI server gets its own prefix for cookies |
| **A visitor makes the model do something** | Its only tools read public pages. A tool has to say that it is for visitors. One that says nothing isn't |
| **Site and AI server are updated on different days** | The browser part skips kinds of parts it doesn't know. The door only gains fields within a version |
| **Next.js should get it inside too** | Not now. It would be a second copy of 6,000 lines of screens and routes. Beside works today for the same user. Changes when a project can't run two servers |
| **It is too much for a small site** | True for many. The first line of the ladder is "no AI", and a site whose visitors look for a page needs search |

## 7. Order of work

Each step is finished, tested and pushed before the next one.

1. **The door.** Addresses for listing, opening, stopping and deleting in the chat. One test file that every screen can rely on. After the check: only JSON is taken, a request from another site is refused also by browsers that say less about it, and no screen may write an address of the server by hand.
2. **The browser part without React,** then the element and the panel on top of it. Goal: nothing loads before the click, and at most 10 KB for the element after it.
3. **Visitors:** the row without a name, their budget, `learn`, the tools for public pages, deleting after 30 days and by the visitor, and the sentence that this is an AI. The EU requires that sentence since 2 August 2026 (read).
4. **Forwarding** `/ai/*` for Vercel and Caddy, the Worker for Cloudflare, `--headless`.
5. **`bun run add`,** tested in the gate: an empty project plus the chat has to pass all checks of the chat. After the check: a new project has to remember how it was made (`--blank`, `--english`), and the version of what was added. Then the same command also brings later fixes.
6. **Your own login,** tried with the React app and with Next.js.
7. **The guides:** the `climb` skill with both ladders, the index, and the chooser on it.

Step 1 to 4 bring the chat to a website. Step 5 is independent of them and brings it to a full-stack app.

## 8. Not proven yet

- Whether an answer streams through a rewrite from one Vercel project to another without being held back, and which address of the visitor arrives.
- Whether 10 KB are enough for the element with safe Markdown.
- How well a real model stays with the content of a site when visitors try to lead it away.
- Moving a real database from the chat to the agents.
