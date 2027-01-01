# Work after the answer

Mail after a booking, imports, reports, calls to a slow service, a reminder tomorrow at nine. A table in your own database does this well up to many thousand jobs an hour. It can't disagree with your data, and it is the same on every host.

- **Add the job in the same transaction as the change.** Then there is never one without the other. No queue outside your database can promise that.
- **Call `wake()` after the change is saved.** The first try is then right away, and the clock is only for what went wrong.
- **A job can run twice**: when a server stops in the middle, another one takes it after a minute. Give `job.id` to the other service as the idempotency key. Resend remembers a key for 24 hours, so a mail that is tried for longer can arrive twice.
- One job is one small thing with less than 50 seconds of work. A thousand mails are a thousand jobs.
- A job that fails is tried again for three days, or as many as you say with `days`. Then it stays in the table with its last error.
- **Somebody hears about it.** 15 minutes after a job was due, and again when it is given up, one line goes to `ALARM_URL`, an incoming webhook of Slack, Mattermost or Google Chat, or of Discord with `/slack` at the end of its address. `ALARM_TO` sends it by mail. Take the chat or both: mail alone says nothing when mail is what is broken. Without either it is only in the log. With [ops](../ops/README.md) an agent looks for the cause first.

What wakes it up when nobody visits:

| Where it runs | The clock |
| --- | --- |
| Your own server, any container | `clock.ts` in the app itself, every five seconds |
| Vercel | The schedule in `vercel.json`, once an hour. Set `CRON_SECRET` there, or the app doesn't start. On Pro write `*/5 * * * *`. The free plan allows one every 15 minutes, and 5,000 runs a month for all your projects together |

**An alarm can't say that the alarm is broken.** Let a service that watches websites call `/api/jobs` every few minutes with the header `Authorization: Bearer <CRON_SECRET>`. It gets 503 while a job is late and nothing at all when the server is down. It is a clock too, on any host and any plan.

## What is in it

| | |
| --- | --- |
| Used by | [agents](../agents/README.md), [booking](../booking/README.md), [faults](../faults/README.md), [forms](../forms/README.md), [mend](../mend/README.md), [ops](../ops/README.md), [selling](../selling/README.md), [uploads](../uploads/README.md), [watch](../watch/README.md) |
| Pages | none |
| Addresses | `/api/jobs` |
| Tables | `jobs` |
| Settings | `ALARM_TO`, `ALARM_URL`, `CRON_SECRET` |
| To call from your code | `alarm`, `answerClock`, `forget`, `hasSecret`, `lateJobs`, `later`, `runJobs`, `shout`, `tellLate`, `wake` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts`, `server/rounds.ts` |
| Tests | `src/features/jobs/clock.test.ts`, `src/features/jobs/http.test.ts`, `src/features/jobs/store.test.ts`, `src/server/alarm.test.ts` |

## Where it stops

- Jobs that need an order, a limit for each customer, a priority or a page that shows them: [pg-boss](https://github.com/timgit/pg-boss) does that in the same database and can join your transaction. Keep `later` and change what is inside.
- One job with several steps that must not repeat, that waits for a person, or takes hours: durable workflows, for example the Workflow SDK, DBOS or Inngest. `later` stays, its job starts the workflow.
- **A database that sleeps when nobody asks stays awake** beside a server of your own, because the clock asks it every five seconds. With all blocks an idle server sends about 180 short queries a minute, together 5 ms of work. Where you pay for the hours a database is awake, let a schedule call `/api/jobs` in its place.
- On the free plan of Vercel the second try can come an hour later. On a server of your own it takes seconds.

## Build on it

- **Another job** is an exported function in `features/<name>/jobs.server.ts`. Its name is the kind: `later(tx, "sendReport", { id })`. `({ data }: Job<{ id: string }>, db)` says what it needs, and `later` takes nothing else. No Date in it: that becomes text. `bun run add` writes the line in `server/jobs.ts`, for your own feature you do. With `sendReport.again = true` below it, the agent of [ops](../ops/README.md) may start it again. Leave that out where it could harm somebody: money, or a mail that is wrong tomorrow.
- **Something to look after all the time** is a round: an export in `rounds.server.ts` and its line in `server/rounds.ts`. On a server of your own it comes every five seconds, so it is one cheap query when there is nothing to do.
- **Something to delete after a while** is `{ column, days }` in `keep.server.ts` and its line in `server/keep.ts`. Each server looks once an hour.
- **The alarm somewhere else:** `server/alarm.server.ts` is the only place that knows where it goes.
- **After a backup came back,** what was due since then may be done already. So nobody tries it any more, and the alarm names it. On another host than `deploy/database.yml` run the line at the end of this page yourself. To start one anyway, set its `run_at` to `now()`.
- **Something outside that must not happen twice,** such as a payment or a parcel, is one of three:
  - The other side takes a key: give it `job.id`. It is the same in every try.
  - It takes none, and it can be asked: look first whether it is there, by a number of your own that you sent along. Then do it.
  - Neither: a person has to decide. Write down in the same transaction as the job that it is about to begin, and when the job finds that note without a result, notify somebody instead of trying again. Leave `again` away, so [mend](../mend/README.md) doesn't offer it as harmless.
- **Keep:** a job may run twice, so give `job.id` to whatever it calls. A job that was planned before a release runs after it, so it has to understand the old `data` for some days: what you add gets a `?`, and what you rename gets a new kind.

## In your files

```ts into="src/server/boot.ts" before='import { env } from "./env.server.ts";' only="tanstack"
import { serverFetch } from "nitro/app";
import { startClock } from "../features/jobs/clock.ts";
```

```ts into="src/server/boot.ts" after="  env();" only="tanstack"
  startClock((path, init) => serverFetch(path, init));
```

```ts into="src/instrumentation.ts" after='  const { env } = await import("./server/env.server.ts");' only="nextjs"
  const { startClock } = await import("./features/jobs/clock.ts");
```

```ts into="src/instrumentation.ts" after="    env();" only="nextjs"
    // It calls the server from outside: this file is a program of its own, with a second connection to the database.
    startClock((path, init) => fetch(`http://localhost:${process.env.PORT ?? 3000}${path}`, init));
```

```json into="vercel.json"
{
  "schedules": {
    "jobs": { "schedule": "0 * * * *", "path": "/api/jobs", "requestMethod": "GET" }
  }
}
```

```sh into=".env.example"
# Where the app says that work is late or was given up: an incoming webhook of Slack, Mattermost, Google Chat, or of
# Discord with /slack at the end. It gets {"text": "…"}. Without it, that is only in the log.
ALARM_URL=
# The same by mail. Best beside the chat, because mail may be what is broken.
ALARM_TO=
# For whoever wakes up the jobs at /api/jobs: Vercel, or a service that watches the site. Create one with: openssl rand -hex 32
CRON_SECRET=
```

```yml into="deploy/database.yml" after="      -- After a restore:"
      -- What was due since the backup may be done already, and a mail or a refund must not go out twice.
      update jobs set run_at = null, busy_until = null, error = 'From a backup: look whether it is done' where due <= now();
```
