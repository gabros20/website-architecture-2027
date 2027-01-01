# Alarms that an agent looks into first

A job is late at night, because the mail service was down for an hour. Somebody gets up, reads one error and tries the jobs again. An agent can do that, and tell you in the morning what it was. This gives the app a door for such an agent, a list of what it may do there, and hands alarms over to it.

- **Somebody hears of every alarm, and this app sees to it.** It asks the agent once a minute how far it is. After 30 minutes, or 10 when nobody can reach the agent, the alarm goes to your chat or mailbox as it did before. The agent can't be the one who promises that, because it may be what is broken.
- **You hear once, at the end:** what it was, what was done, and whether it helped. When it didn't, what is left for you.
- **It may do what stands in `server/repairs.ts`, by name, and nothing else.** A repair does no harm when it is done twice or for the wrong reason. It takes no input. So an error message that somebody has caused on purpose can talk the agent into one repair too many, and into nothing worse.
- **`retryJobs` leaves out what only a person may start again,** and names it. A kind of job says `again = true` when it harms nobody twice or days later: mails, questions to Stripe. Giving money back doesn't say it. When you have looked at such a job, start it yourself: `update jobs set run_at = now(), until = now() + interval '3 days' where kind = 'stopSelling' and run_at is null`.
- **It reads kinds and places, and no text of an error:** `StripeError 503, at pay in checkout.mjs`. What a service answers can have a name in it.
- **Whether it helped is measured.** The agent service looks at the app again. What a model thinks of its own success doesn't count.
- **The door shows no person.** Kinds of jobs, errors of the app without the words of a visitor ([faults](../faults/README.md)), questions with a wrong answer ([watch](../watch/README.md)), names of settings that are empty. No key, no text of a visitor. `OPS_KEY` opens this door only.
- While an agent is at one alarm, you hear the next one at once. An error in the code and a flood in a form also go straight to you: nobody can mend code from outside, and whether many messages are an attack or a good day is for a person to say.

The agent is the flow `incident` of the template `8-agent-service`. One service looks after all your apps:

| Where | Setting |
| --- | --- |
| In this app | `OPS_KEY`, made with `openssl rand -hex 32`. `OPS_AGENT_URL`, the address of the service. `OPS_AGENT_KEY`, which `bun run key add <this app> --may read,work --dollars 1 --agents incident --apps <its host>` shows there once. The key reaches only this app |
| In the service | `OPS_KEYS=https://<this app>=<its OPS_KEY>`, with commas between several |

Without the two settings of the agent everything is as before. The door alone is useful too. The first line says how things are. The second tries again what was given up, after you have set the right key or mended the code:

```sh
curl -H "Authorization: Bearer $OPS_KEY" https://<this app>/api/ops
curl -H "Authorization: Bearer $OPS_KEY" -d '{"repair":"retryJobs"}' https://<this app>/api/ops
```

**After a release that mends something,** let it forget the errors. What still happens is then told as new, and what is mended stays quiet:

```sh
curl -H "Authorization: Bearer $OPS_KEY" -d '{"repair":"forgetFaults"}' https://<this app>/api/ops
```

**A mistake in the code** is not repaired here. The report then has a description for a developer. Give it to `bun run factory` of the agent service, and it comes back as a branch that you read and merge.

On Vercel the schedule is the clock ([jobs](../jobs/README.md)), so the minutes above are only as exact as that. With one run in 15 minutes somebody hears after 45 at the latest.

## What is in it

| | |
| --- | --- |
| Brings along | [faults](../faults/README.md), [jobs](../jobs/README.md), [limits](../limits/README.md), [watch](../watch/README.md) |
| Pages | none |
| Addresses | `/api/ops` |
| Settings | `OPS_AGENT_KEY`, `OPS_AGENT_URL`, `OPS_KEY` |
| Adds itself to | `server/jobs.ts`, `server/repairs.ts` |
| Tests | `src/features/ops/ops.test.ts` |

## Where it stops

- The agent is in another project. Without it this is a door that you can ask yourself.
- It can try jobs again and forget errors. It never changes code, a setting or a server.
- It sees numbers, names and cleaned errors. Causes that only show in the text of a visitor stay hidden from it.

## Build on it

- **Another repair** is an export in `features/<name>/repairs.server.ts` and its line in `server/repairs.ts`. Ask first: would you mind if it ran at a random moment? If you would, it belongs to a person. Deleting, paying and writing to people never go on this list.
- **Something else to look at** is a watch, see [watch](../watch/README.md). The door shows it by itself.
- **Another agent or a service** can read `/api/ops` with the same key.
- **Keep:** the promise that a person hears of it stays a job in this app.

## In your files

```ts into="src/server/alarm.server.ts" before='import { env } from "./env.server.ts";'
import { handOver } from "../features/ops/handover.server.ts";
import type { Db } from "./db.server.ts";
```

```ts into="src/server/alarm.server.ts" after="alarm(text: string"
, db?: Db
```

```ts into="src/server/alarm.server.ts" after="  console.error(`ALARM: ${text}`);"
  if (db && (await handOver(db, text))) return;
```

```sh into=".env.example"
# For an agent that looks after this app: the key of the door at /api/ops. Create one with: openssl rand -hex 32
OPS_KEY=
# The service with that agent, and the key it gave this app. Without them alarms go straight to a person.
OPS_AGENT_URL=
OPS_AGENT_KEY=
```
