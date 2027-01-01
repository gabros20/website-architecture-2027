# A second opinion on what comes next

GPT-6.3 Astra read the repository on 1 January 2027, on a copy, without running anything. It was asked about organisations, heavy work, chains of steps, searching in documents, running several services and a map of the code. This is what it said that changed something, and what we found when we looked. What we made of it stands in [organisations](../organisations.md) and [services](../services.md).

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
