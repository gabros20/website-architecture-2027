---
name: climb
description: Decide whether this project has outgrown its template, and move it to another one, or to a smaller one, without a rewrite. Use when a request does not fit the current stack, such as logins on a static site, many pages in one file, React for a single widget, or an AI chat in a shop.
---

# Climb one stone

The number says how much comes with a template. It is no order in which a project has to go: there are four branches. `template.json` says which template this project came from.

| Branch | Templates | How it grows |
| --- | --- | --- |
| A website | `0-single-html` → `1-vite-vanilla` → `2-astro-vanilla` → `3-astro-react-islands` | To the next one, when a need below forces it |
| An app | `4-react-spa`, `5-tanstack-start-fullstack`, `5-nextjs-fullstack` | 4 has an API that exists, 5 brings its own. From then on by blocks: `bun run add` |
| An app around a model | `6-ai-chat` → `7-ai-agents` | They stand beside 5 and have its accounts, its database and its blocks. 7 is 6 and more |
| A service | `8-agent-service` | Stands beside any of the others, and they call it |

So a shop that wants one answer from a model stays a shop and takes the block `ai`, and one that wants an assistant takes the block `agents` with 8 beside it. A chat that wants to sell takes the block `selling`.

**Climb only when a named need forces it.**

| The need | Go to |
| --- | --- |
| npm packages, TypeScript, or the one file is hard to work in | 1-vite-vanilla |
| Many pages of a kind, several languages, content as files | 2-astro-vanilla |
| A few parts with complex state on a content site | 3-astro-react-islands |
| Mostly behind a login, talking to an API that exists | 4-react-spa |
| Its own accounts and data, plus public pages | 5-tanstack-start-fullstack |
| The same, and the team or the host works with Next.js | 5-nextjs-fullstack |
| A conversation with a model is what people come for | 6-ai-chat |
| And it uses tools, works on a schedule or asks before it acts | 7-ai-agents |
| Programs hand over the tasks, and nobody signs in | 8-agent-service, beside what is there |

First say which need it is and what stays cheaper below. If a small addition covers the need, do that instead.

## How

1. Create the target beside this project: `bun run new <template> <folder>` in the template collection.
2. Carry over what every stone shares, unchanged: `DESIGN.md`, the CSS and its class names, the content data, the plain logic functions and their tests.
3. From 5 to 6 or 7 the accounts, the database and the blocks are the same files. Start the new one with `--blank`, add the same blocks, and carry over your own folders in `src/features`, their routes, tables and words. Let the new project make its own tables, then copy the rows: people and their logins have the same columns in all of them.
4. Move one page or one task at a time. Keep every public address, or add a redirect. After each move run the project's check and compare with the old one side by side.
5. Bring the browser tests over first. They describe behaviour, so they should pass on both versions.
6. Switch over: deploy the new one to a preview address, test it, point the domain at it, keep the old one running for two weeks, then remove it.

Climbing down follows the same steps. It is the right move when a project carries a server nobody needs.
