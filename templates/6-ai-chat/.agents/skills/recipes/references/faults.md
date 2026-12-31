# An error is told once, and then counted

The log has every error, and nobody reads it. This keeps one row for each kind of error in your database, with how often and since when, and says in the chat when a new one appears. It is what most small projects use an error service for.

- **It listens to the log,** so whatever this server writes as an error with a place in the code counts: yours, those of the framework and of the login. Nothing to wrap, nothing to call.
- **Jobs that fail aren't counted.** They are tried again, and [jobs.md](jobs.md) says when that takes too long.
- **You hear of a new kind of error within seconds,** in one message for all that came together. The same again only after 100 times, and after 10,000. What hasn't happened for two weeks is forgotten, so when it comes back it is new.
- **After a release that mends something,** forget all errors: `delete from faults`, or the repair `forgetFaults` of [ops.md](ops.md). Whatever still happens is told again.
- **You are told the kind and the place,** such as `StripeError 503, at pay in checkout.mjs`, and nothing else. The message goes to a chat and perhaps to a model, and a name without quotes looks like any other word. The table has the text without addresses, links, numbers and whatever stands in quotes. The whole error is in your log. Search there for the time.
- **A flood makes a number bigger, and never the table.** While one saving is on its way, the others only count. More than 200 kinds are one row "many more".
- **When the database is gone, nothing is saved.** That is what `/api/health` and a service outside are for ([jobs.md](jobs.md)).

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](jobs.md) |
| Used by | [ops](ops.md) |
| Pages | none |
| Tables | `faults` |
| To call from your code | `keepFaults`, `openFaults`, `saveFault`, `tellFaults` |
| Adds itself to | `server/keep.ts`, `server/rounds.ts` |
| Tests | `src/features/faults/faults.test.ts` |

## Where it stops

- It counts kinds of errors. Which person it was and what they clicked before is not kept.
- It hears only what this server logs as an error with a place in the code.
- There is no page. The message is the page, and your log has the details.
- Errors in the browser aren't here. Anybody can send them, extensions cause most of them, and without a map of the source they say `t is undefined`. When you need those, or the steps before an error, take a service that understands the clients of Sentry: [GlitchTip](https://glitchtip.com) and [Bugsink](https://www.bugsink.com) run on a server of your own.

## Build on it

- **A page for staff** reads `openFaults(db)`: `what` has the text, `kind` only what may go anywhere. Guard it as [staff.md](staff.md) says.
- **Louder or quieter:** `NEW` in `store.server.ts` says when a kind is told again.
- **An agent that looks into it** is [ops.md](ops.md).
- **Keep:** `readFault` cleans the text before anything is saved. When something slips through, add it to the test first.

## The code

```ts title="src/features/faults/tables.server.ts"
import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true }).defaultNow().notNull();

/** One row for each kind of error. */
export const faults = pgTable("faults", {
  key: text().primaryKey(),
  what: text().notNull(),
  place: text().notNull(),
  count: integer().notNull(),
  /** How many there were when somebody was told last. 0: nobody knows of it yet. */
  told: integer().default(0).notNull(),
  firstAt: time("first_at"),
  lastAt: time("last_at"),
});
```

```ts title="src/features/faults/read.ts"
import { createHash } from "node:crypto";
import { forLog } from "../../lib/log.server.ts";

export interface Fault {
  key: string;
  what: string;
  place: string;
}

/** Code of others. An error is best known by the first place that is yours. */
const THEIRS = /node_modules|_libs|\bnode:|\bbun:|\bnative\b|<anonymous>/;

/** What comes after these words in quotes is a name of the code, such as `column "paid_at"`. */
const NAMED = "column|constraint|evaluating|function|index|module|named|package|reading|relation|table";
const QUOTED = new RegExp(`(?<!\\w|\\b(?:${NAMED}) )(["'\`])(?:(?!\\1).)+(?:\\1(?!\\w)|$)`, "g");

/** Takes out what could be about a person: addresses, links, ids and whatever else stands in quotes. The answers 401 or
 * 503 of a service stay. A quote that nobody closes goes on to the end. */
const clean = (text: string) =>
  text
    .replace(/\w+:\/\/\S+/g, "(link)")
    .replace(/\S+@\S+/g, "(address)")
    .replace(QUOTED, "(…)")
    .replace(/\b(?![45]\d\d\b)(?=\w*\d)[\w-]+/g, "#")
    .slice(0, 200);

/** What a chat or a model may hear of an error: its kind, and what a service answered, such as "StripeError 503". Any
 * other word can be one that somebody typed, also without quotes. */
export function kindOf(text: string) {
  const line = text.split("\n")[0]!;
  const name = /^\W*([A-Z]\w*(?:Error|Exception))\b/.exec(line)?.[1] ?? "Error";
  const answers = line.match(/\b[45]\d\d\b|\bE(?:CONN|TIMEDOUT|NOTFOUND|HOSTUNREACH|PIPE)[A-Z]*\b/g) ?? [];
  return [name, ...new Set(answers)].join(" ");
}

/** Reads an error out of what goes to the log. Null when it is only a line, when somebody left before the answer, and
 * for "JOB mail: …", which has an alarm of its own. */
export function readFault(logged: unknown[]): Fault | null {
  // Somebody can have typed 200 KB of it, and what follows is slow with long lines.
  const lines = logged
    .map((one) => String(forLog(one)))
    .join(" ")
    .split("\n");
  const text = lines.map((line) => line.slice(0, 500)).join("\n");
  if (!/\n[ \t]+at /.test(text) || /^[A-Z]+ [\w-]+: /.test(text)) return null;
  // The last reason says most: "Failed query" is always caused by something.
  const reasons = text.split("\ncaused by ").toReversed();
  const what = clean(reasons[0]!.split("\n")[0]!.replace(/^\W+/, ""));
  if (what.startsWith("AbortError")) return null;
  const places = reasons.flatMap((reason) => reason.split("\n").filter((line) => /^\s+at /.test(line)));
  const [, name = "", file = ""] =
    /at (?:async )?(?:(.+?) )?\(?([^()\s]+)\)?$/.exec(places.find((line) => !THEIRS.test(line)) ?? "") ?? [];
  // Lines move with every release, so they don't make it another error.
  const key = createHash("sha256").update(`${what}\n${name}`).digest("base64url").slice(0, 22);
  return { key, what, place: [name, file.replace(/^.*[/\\]/, "")].filter(Boolean).join(" in ") };
}
```

```ts title="src/features/faults/store.server.ts"
import { eq, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Tell } from "../jobs/http.server.ts";
import { type Fault, kindOf, readFault } from "./read.ts";
import { faults } from "./tables.server.ts";

/** More kinds than this, and something writes a new text each time. */
const MOST = 200;
const MANY: Fault = { key: "many", what: "Many more kinds of errors", place: "" };
const kindIn = (what: string) => (what === MANY.what ? what : kindOf(what));

export async function saveFault(db: Db, fault: Fault, times: number) {
  const more = { count: sql`${faults.count} + ${times}`, lastAt: sql`now()` };
  const known = await db
    .update(faults)
    .set({ ...more, place: fault.place })
    .where(eq(faults.key, fault.key))
    .returning();
  if (known.length) return;
  const one = (await db.$count(faults)) < MOST ? fault : MANY;
  await db
    .insert(faults)
    .values({ ...one, count: times })
    .onConflictDoUpdate({ target: faults.key, set: more });
}

/** On Vercel a function sleeps after its answer. This keeps it awake until the error is saved. */
const stayAwake = (work: Promise<unknown>) =>
  (globalThis as { [vercel: symbol]: { get?: () => { waitUntil?: (work: Promise<unknown>) => void } } | undefined })[
    Symbol.for("@vercel/request-context")
  ]
    ?.get?.()
    ?.waitUntil?.(work);

// Next.js bundles pages and route handlers apart, so this file is there more than once and the log only once.
declare global {
  var faults: Ears | undefined;
}
interface Ears {
  /** For a framework that knows more about where an error happened, right after it was logged. */
  placed: (error: unknown, place: string) => void;
  /** For tests: until everything is saved, and the end of it. */
  saved: () => Promise<void>;
  stop: () => void;
}
/** What comes in this time is saved together. */
const PAUSE = 50;

/** Counts what is logged as an error from now on. */
export function keepFaults(getDb: () => Promise<Db>): Ears {
  if (globalThis.faults) return globalThis.faults;
  const write = console.error;
  const waiting = new Map<string, { fault: Fault; times: number }>();
  let saving: Promise<void> | undefined;
  const save = async () => {
    try {
      await new Promise((done) => setTimeout(done, PAUSE));
      const db = await getDb();
      for (const [key, { fault, times }] of waiting) {
        waiting.delete(key);
        await saveFault(db, fault, times);
      }
    } catch (error) {
      // Through `write`: an error about saving an error must not come back here.
      write(error);
      waiting.clear();
    }
    saving = undefined;
  };
  console.error = (...what: unknown[]) => {
    write(...what);
    const fault = readFault(what);
    if (!fault) return;
    const had = waiting.get(fault.key);
    if (had) had.times++;
    else if (waiting.size < MOST) waiting.set(fault.key, { fault, times: 1 });
    saving ??= save();
    stayAwake(saving);
  };
  const stop = () => {
    console.error = write;
    globalThis.faults = undefined;
  };
  const placed = (error: unknown, place: string) => {
    const one = waiting.get(readFault([error])?.key ?? "");
    if (one) one.fault.place = place;
  };
  return (globalThis.faults = { placed, saved: async () => saving, stop });
}

const NEW = or(eq(faults.told, 0), sql`${faults.count} >= ${faults.told}::bigint * 100`);

/** Says what is new, or has become 100 times as much. When this can't be said, the next call says it. */
export const tellFaults = (db: Db, tell: Tell) =>
  db.transaction(async (tx) => {
    const some = await tx.update(faults).set({ told: faults.count }).where(NEW).returning();
    if (!some.length) return;
    const lines = some
      .slice(0, 5)
      .map(
        ({ what, place, count, firstAt }) =>
          `${kindIn(what)}${place && `, at ${place}`}. ${count} × since ${firstAt.toISOString()}`,
      );
    if (some.length > 5) lines.push(`And ${some.length - 5} more.`);
    lines.push(`What they say is in the log and in the table "faults".`);
    // Straight to a person: nobody can mend code from outside.
    await tell(`Errors in the app:\n${lines.join("\n")}`);
  });

/** The newest errors, for whoever looks into it. `what` is for people who may see the database, `kind` for everybody
 * else. */
export const openFaults = async (db: Db) => {
  const rows = await db
    .select({
      what: faults.what,
      place: faults.place,
      count: faults.count,
      firstAt: faults.firstAt,
      lastAt: faults.lastAt,
    })
    .from(faults)
    .orderBy(sql`${faults.lastAt} desc`)
    .limit(20);
  return rows.map((row) => ({ kind: kindIn(row.what), ...row }));
};
```

```ts title="src/features/faults/rounds.server.ts"
export { tellFaults } from "./store.server.ts";
```

```ts title="src/features/faults/keep.server.ts"
import { faults } from "./tables.server.ts";

export const oldFaults = { column: faults.lastAt, days: 14 };
```

```ts into="src/server/boot.ts" only="tanstack" before='import { env } from "./env.server.ts";'
import { keepFaults } from "../features/faults/store.server.ts";
import { getDb } from "./db.server.ts";
```

```ts into="src/server/boot.ts" only="tanstack" after="  env();"
  keepFaults(getDb);
```

```ts into="src/instrumentation.ts" only="nextjs" after='  const { env } = await import("./server/env.server.ts");'
  const { getDb } = await import("./server/db.server.ts");
  const { keepFaults } = await import("./features/faults/store.server.ts");
```

```ts into="src/instrumentation.ts" only="nextjs" after="    env();"
    keepFaults(getDb);
```

The code of a built Next.js has no names left, so the route says where it was:

```ts into="src/instrumentation.ts" only="nextjs" after='  const { digest = "no digest" } = error as { digest?: string };'
  globalThis.faults?.placed(error, `${method} ${routePath}`);
```

```ts into="src/instrumentation.ts" only="nextjs" before=" routeType }) => {"
 routePath,
```

```ts title="src/features/faults/faults.test.ts"
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { forget } from "../jobs/http.server.ts";
import { oldFaults } from "./keep.server.ts";
import { kindOf, readFault } from "./read.ts";
import { keepFaults, openFaults, saveFault, tellFaults } from "./store.server.ts";
import { faults } from "./tables.server.ts";

let db: Db;
let [told, asked]: [string[], number] = [[], 0];
let gone = false;
const tell = (text: string) => Promise.resolve(void told.push(text));
const log = spyOn(console, "error").mockImplementation(() => {});
const ears = keepFaults(() => {
  asked++;
  return gone ? Promise.reject(new Error("The database is gone")) : Promise.resolve(db);
});
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  [told, asked, gone] = [[], 0, false];
  log.mockClear();
  await db.delete(faults);
});
afterAll(() => {
  ears.stop();
  log.mockRestore();
});
const failure = (message: string, place = "    at pay (/app/.output/server/checkout.mjs:12:3)") =>
  Object.assign(new Error(message), {
    stack: `Error: ${message}\n    at get (/app/node_modules/x/y.js:1:1)\n${place}`,
  });

test("a long text that somebody typed stops nobody, and nothing of it stays", () => {
  const start = performance.now();
  for (const part of ["'a", `"'\``, "a-", "\n", "\n at ", "at a ", "a:/"]) {
    const found = readFault([failure(part.repeat(60_000))]);
    expect((found?.what.length ?? 0) <= 200).toBe(true);
  }
  expect(performance.now() - start).toBeLessThan(1000);
  // The quote that closes it is so far away that it's cut off.
  const { what } = readFault([failure(`No room for 'Ada ${"lives here ".repeat(200)}' today`)])!;
  expect(what).toBe("Error: No room for (…)");
});

test("an error in the log is counted by its kind, and a line isn't one", async () => {
  console.error("GET /book failed (render, 12)");
  console.error("JOB mail:", failure("The mail service answered 503"));
  for (const id of ["a1b2c3", "d4e5f6", "77"]) console.error("⨯", failure(`No order ${id}`));
  console.error(failure("No order 5", "    at refund (/app/refund.mjs:9:9)"));
  await ears.saved();
  expect(log).toHaveBeenCalledTimes(6);
  const found = (await openFaults(db)).map(({ what, place, count }) => [what, place, count]);
  expect(found).toHaveLength(2);
  expect(found).toContainEqual(["Error: No order #", "refund in refund.mjs:9:9", 1]);
  expect(found).toContainEqual(["Error: No order #", "pay in checkout.mjs:12:3", 3]);
});

test("the last reason counts, and no word of a visitor is kept", () => {
  const cause = failure('duplicate key value violates unique constraint "user_email"');
  const query = new Error('Failed query: insert into "user" values ($1)\nparams: ada@example.com', { cause });
  expect(readFault([query])!.what).toBe('Error: duplicate key value violates unique constraint "user_email"');
  const said = (message: string) => readFault([failure(message)])!.what.replace("Error: ", "");
  expect(said(`invalid input syntax for type uuid: "I am Ada"`)).toBe("invalid input syntax for type uuid: (…)");
  expect(said("ada@example.com can't pay, and Ben doesn't")).toBe("(address) can't pay, and Ben doesn't");
  expect(said("https://pay.example/x?key=1 answered 503 after 1200 ms")).toBe("(link) answered 503 after # ms");
  expect(said("Cannot read properties of null (reading 'total')")).toContain("(reading 'total')");
  expect(readFault([new DOMException("The visitor left", "AbortError")])).toBeNull();
  // The next release has it in another line and another file.
  const moved = failure("no", "    at pay (/app/.output/server/checkout-b7.mjs:99:1)");
  expect(readFault([moved])!.key).toBe(readFault([failure("no")])!.key);
});

test("what is told has no word that somebody could have typed", async () => {
  for (const [text, kind] of [
    ["TypeError: Ada Kern has no order", "TypeError"],
    ["StripeError: Stripe answered 503 (api_error)", "StripeError 503"],
    ["Error: connect ECONNREFUSED 10.0.0.1", "Error ECONNREFUSED"],
    ["Ada Kern, 12 Main Street", "Error"],
    ["", "Error"],
  ] as const)
    expect(kindOf(text)).toBe(kind);
  console.error(failure("No room for Ada Kern of Budapest"));
  await ears.saved();
  await tellFaults(db, tell);
  expect(told[0]).toContain("Error, at pay in checkout.mjs");
  expect(told[0]).not.toMatch(/Ada|Budapest/);
});

test("a flood is a number, and the database hardly notices", async () => {
  for (let n = 0; n < 5000; n++) console.error(failure("no"));
  ears.placed(failure("no"), "GET /pay");
  ears.placed(failure("another"), "GET /else");
  await ears.saved();
  expect(await openFaults(db)).toMatchObject([{ count: 5000, place: "GET /pay" }]);
  expect(asked).toBe(1);
});

test("a new text each time doesn't fill the table", async () => {
  for (let n = 0; n < 210; n++) await saveFault(db, { key: `k${n}`, what: `Text ${n}`, place: "" }, 1);
  expect(await db.$count(faults)).toBe(201);
  expect((await openFaults(db))[0]).toMatchObject({ what: "Many more kinds of errors", count: 10 });
});

test("when the database is gone it says so once and goes on", async () => {
  gone = true;
  console.error(failure("no"));
  await ears.saved();
  // The error, and that it couldn't be saved.
  expect(log).toHaveBeenCalledTimes(2);
  gone = false;
  console.error(failure("no"));
  await ears.saved();
  expect(await openFaults(db)).toMatchObject([{ count: 1 }]);
});

test("a new one is told once, and again when it is 100 times as many", async () => {
  const one = { key: "a", what: "TypeError: no", place: "pay in checkout.mjs:1" };
  await saveFault(db, one, 1);
  await saveFault(db, { ...one, key: "b", what: "Second" }, 2);
  await expect(tellFaults(db, () => Promise.reject(new Error("no chat")))).rejects.toThrow("no chat");
  await tellFaults(db, tell);
  await saveFault(db, one, 98);
  await tellFaults(db, tell);
  expect(told).toHaveLength(1);
  expect(told[0]).toMatch(/^Errors in the app:\n.*\n.*\nWhat they say is in the log/);
  expect(told[0]).toMatch(/TypeError, at pay in checkout.mjs:1. 1 × since 20/);
  await saveFault(db, one, 1);
  await Promise.all([tellFaults(db, tell), tellFaults(db, tell)]);
  expect(told).toHaveLength(2);
  expect(told[1]).toContain("100 ×");
});

test("what is quiet for two weeks is forgotten, and new when it comes back", async () => {
  const one = { key: "a", what: "TypeError: no", place: "" };
  await saveFault(db, one, 1);
  await tellFaults(db, tell);
  await db.update(faults).set({ lastAt: sql`now() - interval '15 days'` });
  await forget(db, { oldFaults });
  await saveFault(db, one, 1);
  await tellFaults(db, tell);
  expect(told).toHaveLength(2);
});
```
