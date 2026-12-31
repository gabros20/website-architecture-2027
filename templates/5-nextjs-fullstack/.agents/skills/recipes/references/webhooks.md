# Webhooks

Another service tells you that something happened: a payment, a sent mail, a new commit. Three things go wrong: anybody can send one, the same one comes twice, and yours fails halfway.

- **Check the signature over the text as it came**, before parsing it. This code reads the [Standard Webhooks](https://www.standardwebhooks.com) format, which Resend, Clerk, OpenAI, Polar and many others send. Stripe has its own, and [selling.md](selling.md) reads it.
- **Do the work and remember the id in one transaction.** A repeat then finds the id. When the work fails, both are gone and the next try starts clean.
- **Answer fast.** Anything slow becomes a job in the same transaction ([jobs.md](jobs.md)).
- Events come in any order. Read the current state from the service when it matters, such as a subscription.

## What is in it

| | |
| --- | --- |
| Used by | [selling](selling.md) |
| Pages | none |
| Tables | `webhooks` |
| To call from your code | `answerWebhook`, `once`, `saidBy`, `signed` |
| Tests | `src/features/webhooks/http.test.ts` |

## Where it stops

- It receives. Sending events to others is a job of yours, see [public-api.md](public-api.md).
- It knows one kind of signature, Standard Webhooks.
- The ids of events stay. With [jobs.md](jobs.md) add `{ column: webhooks.createdAt, days: 40 }` in a `keep.server.ts` of this folder. [selling.md](selling.md) does it for those of Stripe, and leaves yours alone.

## Build on it

- **Another service** is an address with its own name in `from`, its own secret and its own `work`. The secret is a line in `env.server.ts`. While it is missing, every event is refused and the log says why.
- **Another signature:** write your own `signed` beside it, read with `saidBy`, and call `once` with `<service>:<id>`. `fromStripe` in [selling.md](selling.md) is an example.
- **Keep:** no secret means no entry, the signature is checked over the text as it came, and the id is saved in the transaction of the work.

## The code

```ts title="src/features/webhooks/tables.server.ts"
import { pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** What has been handled. Rows older than a month can go: nobody repeats that late. */
export const webhooks = pgTable("webhooks", { id: text().primaryKey(), createdAt: created });
```

```ts title="src/features/webhooks/store.server.ts"
import type { Db } from "../../server/db.server.ts";
import { webhooks } from "./tables.server.ts";

/** Does the work once for each id, which begins with the name of the service. It writes with `tx`, so the work and the id are saved together or not at all. */
export const once = (db: Db, id: string, work: (tx: Db) => Promise<void>) =>
  db.transaction(async (tx) => {
    const fresh = await tx.insert(webhooks).values({ id }).onConflictDoNothing().returning();
    if (fresh.length) await work(tx);
  });
```

```ts title="src/features/webhooks/http.server.ts"
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { once } from "./store.server.ts";

const FIVE_MINUTES = 300;
/** Bytes of a secret. The standard asks for 24. */
const SHORTEST = 16;
/** Bytes of an event. Until the signature is checked, anybody may have sent it. */
const LONGEST = 1_000_000;

/** What a request says, or undefined when it is too long. The rest isn't read. */
export async function saidBy(request: Request, most = LONGEST) {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const part of request.body ?? []) {
    length += part.length;
    if (length > most) return undefined;
    parts.push(part);
  }
  return Buffer.concat(parts).toString();
}

/** Whether this text really comes from the service that knows the secret, and was sent just now. */
export function signed(headers: Headers, text: string, secret: string | undefined) {
  const [id, at, signatures] = ["id", "timestamp", "signature"].map((name) => headers.get(`webhook-${name}`));
  if (!id || !at || !signatures || !(Math.abs(Date.now() / 1000 - Number(at)) < FIVE_MINUTES)) return false;
  const key = Buffer.from((secret ?? "").replace(/^whsec_/, ""), "base64");
  // Anybody can sign with nothing.
  if (key.length < SHORTEST) {
    console.error("A webhook came, and its secret is missing or too short");
    return false;
  }
  const wanted = createHmac("sha256", key).update(`${id}.${at}.${text}`).digest();
  // Several while the service changes its secret.
  return signatures.split(" ").some((one) => {
    const given = Buffer.from(one.replace(/^v1,/, ""), "base64");
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  });
}

interface Options {
  db: Db;
  /** The name of the service, such as "clerk". Two services may use the same id. */
  from: string;
  /** From the settings. Without one, every event is refused. */
  secret: string | undefined;
  /** Does its writing with `tx`, so it is all or nothing. */
  work: (tx: Db, event: unknown) => Promise<void>;
}

/** Runs `work` once for every event. An error answers 500, and the service sends the event again later. */
export async function answerWebhook(request: Request, { db, from, secret, work }: Options) {
  const text = await saidBy(request);
  if (text === undefined) return new Response(null, { status: 413 });
  if (!signed(request.headers, text, secret)) return new Response(null, { status: 401 });
  await once(db, `${from}:${request.headers.get("webhook-id")!}`, (tx) => work(tx, JSON.parse(text)));
  return new Response(null, { status: 204 });
}
```

```ts title="src/features/webhooks/http.test.ts"
import { beforeAll, expect, mock, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { answerWebhook, signed } from "./http.server.ts";

const KEY = Buffer.from("a secret for tests");
const secret = `whsec_${KEY.toString("base64")}`;
let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});

const fail = () => Promise.reject(new Error("no"));

function event(
  id: string,
  { body = '{"type":"paid"}', sent = '{"type":"paid"}', at = Date.now() / 1000, key = KEY } = {},
) {
  const time = String(Math.floor(at));
  const signature = createHmac("sha256", key).update(`${id}.${time}.${body}`).digest("base64");
  const headers = { "webhook-id": id, "webhook-timestamp": time, "webhook-signature": `v1,b2xk v1,${signature}` };
  return new Request("https://site.example/api/webhook", { method: "POST", headers, body: sent });
}

test("the example of the standard has the right signature", () => {
  const at = Math.floor(Date.now() / 1000);
  const request = event("msg_1", { at });
  expect(signed(request.headers, '{"type":"paid"}', secret)).toBe(true);
});

test("an event counts once, also when two copies arrive together", async () => {
  const work = mock(() => Promise.resolve());
  const answers = await Promise.all(
    [1, 2, 3].map(() => answerWebhook(event("msg_2"), { db, from: "shop", secret, work })),
  );
  expect(answers.map((one) => one.status)).toEqual([204, 204, 204]);
  expect(work).toHaveBeenCalledTimes(1);
});

test("work that fails is tried again", async () => {
  await expect(answerWebhook(event("msg_3"), { db, from: "shop", secret, work: fail })).rejects.toThrow("no");
  const work = mock(() => Promise.resolve());
  await answerWebhook(event("msg_3"), { db, from: "shop", secret, work });
  expect(work).toHaveBeenCalledTimes(1);
});

const status = async (request: Request, more: { secret?: string | undefined } = {}) =>
  (await answerWebhook(request, { db, from: "shop", secret, work: fail, ...more })).status;

test("a changed, old or unsigned event is refused", async () => {
  expect(await status(event("msg_4", { sent: '{"type":"refunded"}' }))).toBe(401);
  expect(await status(event("msg_5", { at: Date.now() / 1000 - 3600 }))).toBe(401);
  expect(await status(new Request("https://site.example", { method: "POST", body: "{}" }))).toBe(401);
});

test("without a secret nobody gets in, not even with a signature made of nothing", async () => {
  const said = spyOn(console, "error").mockImplementation(() => {});
  for (const none of [undefined, "", "whsec_", "whsec_c2hvcnQ="]) {
    const key = Buffer.from((none ?? "").replace("whsec_", ""), "base64");
    expect(await status(event("msg_6", { key }), { secret: none })).toBe(401);
  }
  expect(said).toHaveBeenCalledTimes(4);
  said.mockRestore();
});

test("what is longer than any event isn't read to its end", async () => {
  let read = 0;
  const body = new ReadableStream({
    pull: (to) => (read++ < 100 ? to.enqueue(new Uint8Array(100_000)) : to.close()),
  });
  expect(await status(new Request("https://site.example", { method: "POST", body }))).toBe(413);
  expect(read).toBeLessThan(20);
});

test("two services may use the same id", async () => {
  const work = mock(() => Promise.resolve());
  for (const from of ["shop", "mail"]) await answerWebhook(event("msg_7"), { db, from, secret, work });
  expect(work).toHaveBeenCalledTimes(2);
});
```
