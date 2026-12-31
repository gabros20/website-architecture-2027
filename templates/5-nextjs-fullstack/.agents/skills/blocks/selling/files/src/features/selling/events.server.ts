import { and, eq, inArray, isNotNull, isNull, lte, notExists, sql } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { user } from "../account/tables.server.ts";
import type { Round, Tell } from "../jobs/http.server.ts";
import { later } from "../jobs/store.server.ts";
import { allow } from "../limits/store.server.ts";
import { saidBy } from "../webhooks/http.server.ts";
import { once } from "../webhooks/store.server.ts";
import { webhooks } from "../webhooks/tables.server.ts";
import { fromStripe, stripe } from "./stripe.server.ts";
import { caughtUp, purchases } from "./tables.server.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What Stripe should tell us, for the address of events and for the question what we missed. */
export const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
];

const text = z.optional(z.nullable(z.string()));
const Event = z.object({
  id: z.string(),
  type: z.string(),
  created: z.number(),
  data: z.object({
    object: z.object({
      id: z.string(),
      client_reference_id: text,
      payment_intent: text,
      metadata: z.optional(z.nullable(z.record(z.string(), z.string()))),
    }),
  }),
});
type Event = z.infer<typeof Event>;

/** An event says only where to look. */
const hear = (db: Db, { id, type, data }: Event) =>
  once(db, `stripe:${id}`, async (tx) => {
    if (!EVENTS.includes(type)) return;
    const { object } = data;
    if (type === "charge.dispute.created")
      await later(tx, "tell", {
        text: `A buyer wants money back through their bank: ${object.id}. Answer it at Stripe.`,
      });
    // We wrote our number on everything. Only a dispute hasn't got it.
    const [number, payment] = [object.client_reference_id ?? object.metadata?.number, object.payment_intent];
    // The same account at Stripe can sell other things too.
    if (!number && !payment) return;
    const [row] = await tx
      .select({ number: purchases.number, session: purchases.session })
      .from(purchases)
      .where(number ? eq(purchases.number, number) : eq(purchases.payment, payment!));
    if (!row) return;
    if (!row.session && type.startsWith("checkout.session."))
      await tx.update(purchases).set({ session: object.id }).where(eq(purchases.number, row.number));
    await later(tx, "askStripe", { number: row.number });
  });

/** The address for events. When something fails it answers 500, and Stripe tries again for three days. */
export async function answerStripe(request: Request, { db, wake }: { db: Db; wake: () => void }) {
  const said = await saidBy(request);
  if (said === undefined) return new Response(null, { status: 413 });
  if (!fromStripe(request.headers.get("stripe-signature"), said, env().STRIPE_WEBHOOK_SECRET))
    return new Response(null, { status: 401 });
  await hear(db, Event.parse(JSON.parse(said)));
  wake();
  return new Response(null, { status: 204 });
}

const Page = z.object({ data: z.array(Event), has_more: z.boolean() });

/** Asks Stripe which events there were, and handles those that never came. */
export async function missed(db: Db, from: Date) {
  const kinds = Object.fromEntries(EVENTS.map((type, at) => [`types[${at}]`, type]));
  const since = Math.floor(from.getTime() / 1000);
  let after: string | undefined;
  let late = 0;
  do {
    const query = { "created[gte]": since, limit: 100, ...kinds, ...(after && { starting_after: after }) };
    const { data, has_more } = Page.parse(await stripe("GET", "events", query));
    if (!data.length) break;
    const ids = data.map(({ id }) => `stripe:${id}`);
    const had = await db.select({ id: webhooks.id }).from(webhooks).where(inArray(webhooks.id, ids));
    for (const event of data) {
      if (had.some(({ id }) => id === `stripe:${event.id}`)) continue;
      await hear(db, event);
      // The newest ones may still be on their way.
      if (Date.now() / 1000 - event.created > 600) late++;
    }
    after = has_more ? data.at(-1)!.id : undefined;
  } while (after);
  return late;
}

/** From where we knew everything the last time up to now, however long that was. */
async function catchUp(db: Db, tell: Tell) {
  const until = new Date();
  const [known] = await db.select().from(caughtUp).where(eq(caughtUp.who, "stripe"));
  // An hour more, because an event can turn up in the list after a later one.
  const since = known ? known.until.getTime() - HOUR : Date.now() - 3 * DAY;
  // Stripe can't show older ones. Then only the question how each purchase is now helps.
  const oldest = Date.now() - 30 * DAY;
  if (since < oldest)
    await db
      .update(purchases)
      .set({ askAt: sql`now()` })
      .where(inArray(purchases.state, ["waiting", "paid", "late"]));
  const late = await missed(db, new Date(Math.max(since, oldest)));
  await db
    .insert(caughtUp)
    .values({ who: "stripe", until })
    .onConflictDoUpdate({ target: caughtUp.who, set: { until: sql`greatest(${caughtUp.until}, excluded.until)` } });
  if (late)
    await tell(
      `Events of Stripe that never came here: ${late}. They are handled now. Look at the address for events at Stripe, and at STRIPE_WEBHOOK_SECRET.`,
    );
}

/** Whoever deleted their account doesn't pay on. This finds them whichever way the account went. */
const orphans = (db: Db) =>
  db.transaction(async (tx) => {
    const account = tx
      .select({ id: user.id })
      .from(user)
      .where(eq(purchases.owner, sql`'user:' || ${user.id}`));
    const gone = await tx
      .update(purchases)
      .set({ stop: "account deleted" })
      .where(
        and(
          isNotNull(purchases.subscription),
          isNull(purchases.stop),
          inArray(purchases.state, ["waiting", "paid", "late"]),
          sql`starts_with(${purchases.owner}, 'user:')`,
          notExists(account),
        ),
      )
      .returning({ number: purchases.number });
    for (const { number } of gone) await later(tx, "stopSelling", { number, refund: false });
  });

/** What the clock looks after. */
export const selling: Round = async (db, tell) => {
  if (!env().STRIPE_KEY) return;
  const now = (what: string, seconds: number) => allow(db, `selling:${what}`, { most: 1, seconds });
  if (await now("hour", 3600)) await catchUp(db, tell);
  await db.transaction(async (tx) => {
    const due = await tx
      .update(purchases)
      // Tomorrow again, in case the job comes to nothing. Its answer puts the right day here.
      .set({ askAt: sql`now() + interval '1 day'` })
      .where(lte(purchases.askAt, sql`now()`))
      .returning({ number: purchases.number });
    for (const { number } of due) await later(tx, "askStripe", { number });
  });
  if (await now("orphans", 300)) await orphans(db);
};
