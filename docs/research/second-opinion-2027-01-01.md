# A second opinion on what comes next

GPT-6.3 Astra read the repository on 1 January 2027, on a copy, without running anything. It was asked about organisations, heavy work, chains of steps, searching in documents, running several services and a map of the code. This is what it said that changed something, and what we found when we looked. What we made of it stands in [ownership](../ownership.md) and [services](../services.md).

## Faults it named

| What it said | What we found | Now |
| --- | --- | --- |
| The key for the incident agent, made as the guides say, can't read the report | True. The test with that key failed, and every alarm ended with "can't be reached" | Mended, tested with the key from the guide |
| Two confirmations of one upload can put a later file in the place of the confirmed one | True, seen in a test | Mended: one after the other for each file |
| A sender of a chat message that comes back late can overrule the one after it | True, seen in a test. A message that had arrived was marked as failed | Mended |
| The list of blocks names a table that only a test has | True: `listed` | Mended |
| `bun run blocks uses` misses jobs that are an `async function` | True | Mended |
| The health check says "well" while no worker works | True for the agent service, whose address asks only the database | Card 10.11 |
| A passage and its file can have two owners, as far as the database knows | True. Our code never does it | Card 10.3 |
| A command in a sandbox is started before it is written down | True for the command. The call of the tool is written down before it, as something that may have happened, and the sandbox ends every command after ten minutes. What a crash in between does was not tried | Card 10.4 |
| Old jobs are never given to new code when an update is tried | True: only their names are compared | Card 10.2 |

## Where it changed our plan

- **Work without agents.** We wanted to begin with a service made from the agent service. It said: the promise first, as a second process of the same project, and the service when something forces it. That is our own rule, and we had skipped it.
- **Who pays must outlive who signed up.** We had planned the names and the rights, and not what happens to a subscription when the last person goes.
- **Rights and versions of a document before better search.**

## Where we went another way

- It wanted a full graph with the TypeScript compiler. Ours reads the text, in about a second, and found all six ties that we broke. The compiler is the next step when it misses one.
- It put the map eleventh. It was built on the same day, because everything after it gets easier with it.

## Whose is it

Asked again on the same day, about one design for every app from one person to many companies. It wrote its own design first and then took ours apart.

**The same:** everything has an owner, the shared one is called a workspace, projects are optional, and no tree.

**What it changed:** a table `owners` with real references instead of names alone. Who may open something apart from the list of places somebody can switch to. Payer, writer and owner as three questions. A closed name that never comes back. We tried each of them on Postgres, and our first draft was wrong in all four.

**Where we went another way:** it would leave small apps with `user_id` and add `owners` when something is shared. In one app that is the smaller step. In a collection every block would then need two forms.

**And one more fault to look at:** `settle` in `shared/ai` writes a call into the books before it knows whether it was settled already. Called twice it would count twice. We found nobody who calls it twice. Card 10.19.

### The debate

Three more rounds before anything was built, with a trial for every question that one could decide. [Ownership](../ownership.md) is what came out.

| Question | It began with | It ended with | What decided |
| --- | --- | --- | --- |
| A closed owner | Its row stays for good (both) | It is deleted and takes its things along | Our attack: a forgotten block would keep personal data. Tried |
| Who points to whom | `owners` names its workspace (second opinion) | The workspace is an owner (ours) | The base stays as it is. Six orders, one database. Then it found that a workspace could be put over a person, and the database refuses that now |
| The column `project` | Not thought of (ours) | One file gives every table its place | Its challenge: prove it in every order. Tried |
| Access | Blocks add ways in, everything in one sum (ours) | They add up inside of fixed limits (second opinion) | The owner of a workspace read private chats |
| Files of a deleted owner | A table of what to erase (second opinion) | The file without an owner is that table (ours) | Simpler, tried |
| A new project | Closed for members (ours) | Open, with "may read" and "may edit" | Six products looked at |
| First step to a team | Everything becomes a workspace (ours) | One project moves (second opinion) | Who hires has other clients too |
| Admin | In it (ours) | Later (second opinion) | Nobody needs it yet |
| The check for a forgotten rule | A parser for everything (second opinion) | A small one that says what it can't see (ours) | A check that nobody understands gets switched off |

Two results of ours were wrong at first. An inbox was measured on an empty table, because an insert had failed, and a count of files asked the wrong question. Counting the rows first would have shown both.
