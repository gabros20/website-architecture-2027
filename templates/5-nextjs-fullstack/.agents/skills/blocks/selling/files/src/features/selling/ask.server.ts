import { z } from "../../lib/zod.ts";
import { isProduct, type Product, type ProductName, productOf } from "./products.ts";
import { monthsOf, type Offer } from "./selling.ts";
import { pages, stripe } from "./stripe.server.ts";
import type { purchases } from "./tables.server.ts";

type Purchase = typeof purchases.$inferSelect;
const DAY = 86_400_000;
/** So long something goes on when the money of the next period isn't there. */
const GRACE = 3 * DAY;

const time = z.pipe(
  z.number(),
  z.transform((seconds: number) => new Date(seconds * 1000)),
);
const Price = z.object({
  id: z.string(),
  lookup_key: z.nullable(z.string()),
  product: z.string(),
  currency: z.string(),
  unit_amount: z.nullable(z.number()),
  recurring: z.nullable(z.object({ interval: z.string(), interval_count: z.number() })),
});
const Subscription = z.object({
  id: z.string(),
  status: z.string(),
  customer: z.string(),
  cancel_at: z.nullable(time),
  cancel_at_period_end: z.boolean(),
  items: z.object({
    data: z
      .array(z.object({ current_period_start: time, current_period_end: time, price: Price }))
      .check(z.minLength(1)),
  }),
});
const Session = z.object({
  id: z.string(),
  status: z.string(),
  payment_status: z.string(),
  customer: z.nullable(z.string()),
  customer_details: z.nullable(z.object({ email: z.nullable(z.string()) })),
  subscription: z.nullable(Subscription),
  payment_intent: z.nullable(
    z.object({
      id: z.string(),
      status: z.string(),
      latest_charge: z.nullable(z.object({ id: z.string(), refunded: z.boolean(), disputed: z.boolean() })),
    }),
  ),
});
const Invoices = z.array(
  z.object({ lines: z.object({ data: z.array(z.object({ period: z.object({ end: time }) })) }) }),
);
const listOf = <T extends z.core.$ZodType>(one: T) => z.object({ data: z.array(one) });

/** How a purchase is right now. */
export interface Facts {
  state?: "waiting" | "paid" | "late" | "over";
  why?: string;
  product?: ProductName;
  /** The end of what is paid, for the page. */
  until?: Date | null;
  renews?: boolean;
  customer?: string | null;
  subscription?: string;
  payment?: string | null;
  /** Where the rights end. Null: never. */
  ends?: Date | null;
  /** The months that credits are for. Those of every other month end. */
  months?: { from: Date; to: Date }[];
  email?: string | null;
}

/** The end of the last period that was paid. Another plan can fail in the middle of a year that is paid, and Stripe
 * calls all of it late then. */
async function paidTo(subscription: string) {
  const all = Invoices.parse(await pages("invoices", { subscription, status: "paid" }));
  const ends = all.flatMap(({ lines }) => lines.data.map(({ period }) => Number(period.end)));
  return ends.length ? new Date(Math.max(...ends)) : null;
}

async function ofSubscription(
  row: Purchase,
  { id, status, customer, ...all }: z.infer<typeof Subscription>,
): Promise<Facts> {
  const { current_period_start: from, current_period_end: to, price } = all.items.data[0]!;
  if (!isProduct(price.product)) throw new Error(`Stripe sells ${price.product}, and products.ts doesn't know it`);
  const known = { product: price.product, customer, subscription: id };
  if (status === "incomplete") return { ...known, state: "waiting" };
  if (["active", "trialing"].includes(status)) {
    const stops = all.cancel_at ?? (all.cancel_at_period_end ? to : null);
    const ends = stops ?? new Date(to.getTime() + GRACE);
    return {
      ...known,
      state: "paid",
      until: stops ?? to,
      renews: !stops,
      ends,
      months: monthsOf(from, to, new Date()),
    };
  }
  // The period that has begun isn't paid, and maybe not the one before either.
  if (["past_due", "unpaid", "paused"].includes(status)) {
    const until = (await paidTo(id)) ?? from;
    // Stripe calls a new month active for an hour before it tries the card, so its credits may be here already, and go.
    // Those of a month that is paid stay as they are.
    const months = until.getTime() > Date.now() ? undefined : [];
    // What they have is what they paid for, and not the larger plan that the card didn't pay.
    const product = row.paidAt ? (row.product as ProductName) : known.product;
    return {
      ...known,
      product,
      state: "late",
      until,
      renews: false,
      ends: new Date(until.getTime() + GRACE),
      ...(months && { months }),
    };
  }
  return { ...known, state: "over", why: "cancelled", renews: false };
}

/** This isn't always the end: when you win, the money stays. */
export const TAKEN = "taken back by the bank";

/** A bank asks for the money back, or has it already. */
async function isTaken(charge: string) {
  const all = z.array(z.object({ status: z.string() })).parse(await pages("disputes", { charge }));
  return all.some(({ status }) => status === "lost" || /^(appeal_)?(needs_response|under_review)$/.test(status));
}

/** Asks Stripe. Null: nobody has paid, and nobody can any more. */
export async function ask(row: Purchase): Promise<Facts | null> {
  if (row.subscription && row.paidAt)
    return ofSubscription(row, Subscription.parse(await stripe("GET", `subscriptions/${row.subscription}`)));
  if (!row.session) return Date.now() - row.createdAt.getTime() > DAY ? null : {};
  const expand = { "expand[0]": "subscription", "expand[1]": "payment_intent.latest_charge" };
  const session = Session.parse(await stripe("GET", `checkout/sessions/${row.session}`, expand));
  const { payment_intent: payment, subscription, customer } = session;
  const email = session.customer_details?.email ?? null;
  if (session.status === "open") return {};
  if (session.status !== "complete") return null;
  if (subscription) return { ...(await ofSubscription(row, subscription)), email };
  const known = { product: row.product as ProductName, customer, payment: payment?.id ?? null, email };
  if (session.payment_status === "unpaid")
    // The bank works on it, or they have a voucher and pay it in the next days.
    return payment?.status === "processing" || payment?.status === "requires_action"
      ? { ...known, state: "waiting" }
      : { ...known, state: "over", why: "unpaid" };
  // With a code for everything there is no payment, so no refund will ever say that it's over.
  if (!payment && row.stop) return { ...known, state: "over", why: row.stop };
  const charge = payment?.latest_charge;
  if (charge?.refunded) return { ...known, state: "over", why: "refunded" };
  if (charge?.disputed && (await isTaken(charge.id))) return { ...known, state: "over", why: TAKEN };
  return { ...known, state: "paid", until: null, ends: null };
}

/** The address that somebody gave Stripe when they paid. */
export async function payerOf(session: string) {
  const said = await stripe("GET", `checkout/sessions/${session}`);
  return z.pick(Session, { customer_details: true }).parse(said).customer_details?.email;
}

const seen = new Map<string, { at: number; offers: (Offer & { id: string })[] }>();

/** What a product costs. Stripe is asked every five minutes. */
export async function offersOf(name: ProductName) {
  const { prices }: Product = productOf(name);
  const old = seen.get(name);
  if (old && Date.now() - old.at < 300_000) return old.offers;
  const keys = Object.fromEntries(prices.map((key, at) => [`lookup_keys[${at}]`, key]));
  const { data } = listOf(Price).parse(await stripe("GET", "prices", { active: "true", limit: 10, ...keys }));
  const offers = prices.flatMap((key) => {
    const price = data.find((one) => one.lookup_key === key);
    if (!price || price.unit_amount === null) return [];
    if (price.product !== name)
      throw new Error(`The price ${key} belongs to ${price.product} at Stripe, not to ${name}`);
    const every = price.recurring && { unit: price.recurring.interval, count: price.recurring.interval_count };
    return [{ id: price.id, key, amount: price.unit_amount, currency: price.currency, every }];
  });
  seen.set(name, { at: Date.now(), offers });
  return offers;
}

const Codes = z.array(z.object({ id: z.string(), customer: z.nullable(z.string()) }));

/** What a discount code is called at Stripe. Null: there is none, or not any more. A code for one customer only works in
 * the field on Stripe's page, because only Stripe knows who that is. */
export const codeOf = async (code: string) =>
  Codes.parse(await pages("promotion_codes", { code, active: "true" })).find(({ customer }) => !customer)?.id ?? null;

const Paid = z.array(z.object({ id: z.string(), amount_paid: z.number() }));
const Payments = z.array(z.object({ payment: z.object({ payment_intent: z.optional(z.string()) }) }));

/** Every payment of a purchase, to give it back. Money that isn't found is an error: the job tries again and then tells
 * somebody, and nobody waits for a refund that never comes. */
export async function paymentsOf({ subscription, payment }: Purchase) {
  if (!subscription) return payment ? [payment] : [];
  const said = await pages("invoices", { subscription, status: "paid" });
  const paid = [];
  for (const { id, amount_paid } of Paid.parse(said)) {
    if (!amount_paid) continue;
    const all = Payments.parse(await pages("invoice_payments", { invoice: id, status: "paid" }));
    const found = all.flatMap((one) => one.payment.payment_intent ?? []);
    if (!found.length) throw new Error(`Stripe lists no payment for the paid invoice ${id}`);
    paid.push(...found);
  }
  return paid;
}
