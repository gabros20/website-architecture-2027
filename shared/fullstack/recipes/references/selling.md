# Selling: once, every month, as a gift, without an account

A course, a plan for an AI tool, 500 answers more. Stripe takes the money on its own page, and this block turns "paid" into rights in [access.md](access.md). It isn't a webshop: no cart, no stock, no shipping. For those take Shopify or Medusa.

**What is for sale** stands in `products.ts`. Names, prices and taxes are Stripe's, texts are in the words files.

```sh
# The id of a product is its name in products.ts, and a lookup key finds its price. The same names in the test
# account and in the real one, so nothing in the code changes.
stripe products create --id=pro --name="Pro"
stripe prices create --product=pro --lookup-key=pro_monthly --currency=eur --unit-amount=900 -d "recurring[interval]=month" -d tax_behavior=inclusive
# A fifth off the first three months, for the first 100 buyers. --expires-at ends it on a day, in seconds since 1970.
stripe coupons create --id=spring --percent-off=20 --duration=repeating --duration-in-months=3 -d "applies_to[products][0]=pro"
stripe promotion_codes create -d "promotion[type]=coupon" -d "promotion[coupon]=spring" --code=SPRING --max-redemptions=100
```

- **A new price** gets the lookup key of the old one with `transfer_lookup_key=true`. Whoever pays the old price keeps it: a running subscription is known by its product.
- **Somebody from another country** can pay in their own currency: Stripe offers that by itself, and 2 to 4 % for the exchange are in the price that they see. The page here says €9 and Stripe's page 3,403 forints. You get the euros. Whoever doesn't want that switches off "Adaptive Pricing" at Stripe.
- **Discount codes** are made and counted at Stripe, because the invoice, the taxes, a refund and the next months have to know them. A link brings one along: `/buy/pro?code=SPRING`. A field for them on Stripe's page is one line in `products.ts`. A code that gives something **without a price**, like a free month for the first 100, isn't a discount and needs no Stripe: see campaigns in [access.md](access.md).
- **`STRIPE_KEY`** is a restricted key (`rk_…`): Checkout Sessions, Subscriptions, Customer portal and Refunds with *write*, Prices, Promotion Codes, Payment Intents, Charges, Invoices, Disputes and Events with *read*.
- **The address for events** is `/api/stripe`, with the kinds of `EVENTS` in `events.server.ts`. On your computer: `stripe listen --all-snapshot --forward-to localhost:<port>/api/stripe`. Without it everything still works, but up to an hour late: the clock asks which events there were. After an outage it goes on where it stopped, up to 30 days back, which is as far as Stripe can look. After a longer one it asks how each purchase is.
- **Cancelling, another card, invoices, a larger plan** are in the customer portal of Stripe. Switch on there what people may do. When all your plans are in it, somebody can change between them.
- **Under Billing, Subscriptions and emails** say what happens after the last failed try. "Cancel the subscription" is the simplest.
- `bun run preview` and the tests have a stand-in for Stripe (`scripts/stripe.ts`), so neither needs an account. It was compared with a test account of Stripe on 30 December 2026.
- **Before the first sale** buy something in a test account of your own (`stripe sandbox create`, card `4242 4242 4242 4242`), withdraw, and look at Stripe whether the money went back.

What the code takes care of:

- **An event says only where to look.** Events come late, twice and in any order. So each one becomes a job that asks Stripe how things are now. Every question has a number, and the answer to an older question is thrown away, or two answers could overtake each other.
- **Nobody pays twice for the same thing.** One open checkout for each person and thing, also in two tabs: the old one is closed at Stripe before a new one can be paid. Whoever has a plan is sent to it, also when their card has just failed.
- **A wrong discount code is said on your own page,** before the payment. Whoever has a checkout open and comes back with a code gets a new one. With 100 % off nothing is paid, and it works all the same.
- **Money that comes days later** gives nothing until it's here: a bank debit, or a voucher that somebody pays at a cash machine. Until it's paid or has run out, the same person can't buy the same thing again. Stripe has these ways to pay switched off at first.
- **A failed card isn't a paid month.** At Stripe the period goes on before the money is there. Here access ends three days after the last month that was paid, and comes back with the money. Stripe calls a new month active for about an hour before it tries the card. Its credits are here at once, and gone again when the card fails.
- **Without an account it works too.** Who paid gets a link by mail, and whoever opens it has it. The card, the invoices and cancelling open only for an account with the confirmed address that paid. A gift is the same: the link is for passing on.
- **Money back ends what it paid for,** and nothing else that somebody has. When a buyer asks their bank for the money you get an alarm. Something paid once ends by itself then, and comes back when you win. A subscription goes on until you cancel it at Stripe, because one month in dispute says nothing about the next.
- **Whoever deletes their account doesn't pay on.** The clock cancels subscriptions whose account is gone. They can't get the rest of the month back, so say it on the page.
- **A year is paid at once, its credits come every month,** each a month ahead with a first day of its own. So nobody is without any while the month turns.
- **The clock compares what was paid with what was given,** rights and credits, in both directions. You hear when it differs.

**Withdrawing within 14 days** is a right of private buyers in the EU, and since June 2026 it needs a button that is easy to find. `/withdraw` is in the footer and works without an account. When nothing of the credits was used, the money goes back by itself. Everything else goes to `SELLING_TO`, and a person decides. Each one is also a row in `withdrawals`, so none is lost when a mail is. When you have answered one and the purchase goes on, set its `state` to `done`, or you hear about it after a week. The row has a name and an address in it and stays for three years: your privacy notice has to say so. A film or a file can lose this right when the buyer agrees before it starts ([agreed.md](agreed.md)); for a subscription that is doubtful. Ask a lawyer before your first sale, also about your terms and who writes the invoice.

**Who is the seller?** You are, and taxes are yours. Or Stripe is ("Managed Payments", about 3.5 % more), for digital things only. That is one line in `products.ts`.

**In a page:** `<a href="/buy/pro">`, and for the content `may(db, me(user.id), "plan:pro")` as in [access.md](access.md).

## What is in it

| | |
| --- | --- |
| Brings along | [access](access.md), [jobs](jobs.md), [limits](limits.md), [watch](watch.md), [webhooks](webhooks.md) |
| Pages | `/bought/<number>`, `/buy/<product>`, `/open/<code>` (signed in), `/purchases` (signed in), `/withdraw` |
| Addresses | `/api/selling`, `/api/stripe` |
| Tables | `caught_up`, `purchases`, `withdrawals` |
| Settings | `SELLING_TO`, `STRIPE_KEY`, `STRIPE_URL`, `STRIPE_WEBHOOK_SECRET` |
| To call from your code | `buy`, `look`, `manage`, `open`, `purchaseOf`, `purchasesOf`, `stop`, `withdraw` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts`, `server/rounds.ts`, `server/watches.ts` |
| Tests | `src/features/selling/race.test.ts`, `src/features/selling/selling.test.ts`, `tests/e2e/selling.spec.ts` |

## Where it stops

- One thing for each purchase, and one seller. No cart, no stock, no shipping, no places for the partners of a marketplace.
- Payment runs through Stripe, and names, prices, discounts and invoices stay there when you leave it. What people may use is yours, in `access`.
- When a guest passes on the link to a plan, the payer has no page of their own for it. They withdraw at `/withdraw` or write to you.
- A plan can't be a gift, and nobody buys ten places for a team in one go.
- There are no prices for what was used, such as cents for each picture. Sell credits for that.
- The app gives money back in full. A part of it you give back at Stripe, and the access stays.
- A subscription is for cards and wallets, which say at once whether it worked. With a bank debit Stripe calls it active while the bank still works on it, so access begins some days before the money, and ends when it doesn't come. One that is paid by invoice (`collection_method=send_invoice`) is active until the invoice is due. Leave both off for subscriptions, or accept that.
- Not tried at the real Stripe yet: a debit from a bank account, and the restricted key.

## Build on it

- **Something new to sell** is a line in `products.ts`, its price at Stripe with a lookup key, and its words. Many of the [forty formats we looked at](https://github.com/gabros20/website-architecture-2027/blob/main/docs/selling.md) need nothing else.
- **A right that you add to something you have sold already** isn't there for the old buyers yet, and the watch says how many. `update purchases set ask_at = now() where product = 'pro' and state = 'paid'` gives it to them within a minute.
- **Something you don't sell any more** stays in `products.ts` with `prices: []`, for those who have it.
- **Something has to happen after a purchase,** such as a mail from a teacher or a parcel: plan a job with `later` in `settle`, where the rights are given. That code runs again with every question to Stripe, so note that it was done.
- **A date that belongs to it,** such as a webinar or an hour with you: sell the right, and let [booking.md](booking.md) ask for it with `may`.
- **Another provider** means new versions of `stripe.server.ts`, `ask.server.ts` and `events.server.ts`, and of the calls to Stripe in `store.server.ts`. `Facts` is the shape to give back. Table, rights and pages stay.
- **Keep:** an event only says where to look, and nobody gets anything because a page was opened. Give the stand-in in `scripts/stripe.ts` the new case first, and see the test fail.

## The code

```ts title="src/features/selling/products.ts"
/** What is for sale. A name here is the id of the product at Stripe. */
export interface Product {
  /** The lookup keys of its prices. One that comes back every month or year makes a subscription. */
  prices: readonly string[];
  /** What the buyer may use: for good, or as long as they pay. */
  gives?: readonly string[];
  /** Counted: once, or anew every month. */
  credits?: Readonly<Record<string, number>>;
  /** Of all products with the same word here somebody can have only one. */
  only?: string;
}

export const products = {
  course: { prices: ["course"], gives: ["course:first"] },
  pro: {
    prices: ["pro_monthly", "pro_yearly"],
    gives: ["plan:pro"],
    only: "plan",
  },
} as const satisfies Record<string, Product>;

export type ProductName = keyof typeof products;
export const isProduct = (name: string): name is ProductName => Object.hasOwn(products, name);
export const productOf = (name: ProductName): Product => products[name];

/** Goes with every checkout. */
export const checkout: Record<string, string> = {
  // A field for discount codes on Stripe's page. Whoever has none goes looking for one, so a link with ?code= is better:
  // allow_promotion_codes: "true",
  // Only one of the next two.
  // Stripe is the seller, and VAT and invoices are Stripe's:
  // "managed_payments[enabled]": "true",
  // You are the seller, and Stripe calculates the tax. First tell Stripe where you are registered:
  // "automatic_tax[enabled]": "true",
};

/** How long the money goes back by itself. */
export const DAYS_TO_WITHDRAW = 14;
```

```ts title="src/features/selling/selling.ts"
import { fallback, z } from "../../lib/zod.ts";
import { type Locale, locales } from "../../words/locales.ts";

/** The number of a purchase, without letters that look like digits. Nobody can guess one. */
export const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const groups = (text: string) => text.replace(/(.{4})(?=.)/g, "$1-");
export const numberFrom = (bytes: Iterable<number>) => groups([...bytes].map((one) => LETTERS[one % 32]).join(""));
/** As somebody types it: with small letters, with spaces or without anything between. */
export const Number12 = z.pipe(
  z.pipe(
    z.string().check(z.maxLength(40, "number")),
    z.transform((text: string) => groups(text.toUpperCase().replace(/[^0-9A-Z]/g, ""))),
  ),
  z.string().check(z.regex(new RegExp(`^[${LETTERS}]{4}(-[${LETTERS}]{4}){2}$`), "number")),
);

const language = fallback(z.enum(locales as [Locale, ...Locale[]]), "en");
const key = z.string().check(z.maxLength(60));

/** Everything a visitor can do, at /api/selling. */
export const Act = z.discriminatedUnion("act", [
  z.object({
    act: z.literal("buy"),
    locale: language,
    product: key,
    price: key,
    gift: z.optional(z.literal("on")),
    code: z.optional(key),
  }),
  z.object({ act: z.literal("open"), locale: language, code: key }),
  z.object({ act: z.literal("manage"), locale: language, number: Number12 }),
  z.object({
    act: z.literal("withdraw"),
    locale: language,
    number: Number12,
    name: z.string().check(z.trim(), z.minLength(2, "name"), z.maxLength(100, "longName")),
    email: z.email("email").check(z.maxLength(200, "email")),
  }),
]);
export type Act = z.infer<typeof Act>;

/** Something to pay, as the page needs it. */
export interface Offer {
  key: string;
  amount: number;
  currency: string;
  /** Null: once. */
  every: { unit: string; count: number } | null;
}

/** Stripe counts in the smallest coin, with a few exceptions: https://docs.stripe.com/currencies */
const DIGITS: Record<string, number> = { isk: 2, ugx: 2, mga: 0 };

/** "€9 / 1 month" */
export function priceOf({ amount, currency, every }: Offer, locale: string) {
  const money = new Intl.NumberFormat(locale, { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" });
  const sum = money.format(amount / 10 ** (DIGITS[currency] ?? money.resolvedOptions().maximumFractionDigits ?? 2));
  if (!every) return sum;
  const time = new Intl.NumberFormat(locale, { style: "unit", unit: every.unit, unitDisplay: "long" });
  return `${sum} / ${time.format(every.count)}`;
}

export const dayOf = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date);

/** The month of a paid period that `now` is in. A year is paid at once, and its credits come every month. */
export function monthOf(from: Date, to: Date, now: Date) {
  const months = Math.max(1, Math.round((to.getTime() - from.getTime()) / (30.44 * 86_400_000)));
  const after = (count: number) => {
    if (count >= months) return to;
    const at = new Date(from);
    at.setUTCMonth(at.getUTCMonth() + count);
    // The 31st of a month with 30 days is the 30th.
    if (at.getUTCDate() !== from.getUTCDate()) at.setUTCDate(0);
    return at;
  };
  let month = 0;
  while (month < months - 1 && after(month + 1) <= now) month++;
  return { from: after(month), to: after(month + 1) };
}

/** This month, and the next one when it is paid already. So nobody is without credits while the month turns. */
export function monthsOf(from: Date, to: Date, now: Date) {
  const month = monthOf(from, to, now);
  return month.to < to ? [month, monthOf(from, to, month.to)] : [month];
}
```

```ts title="src/features/selling/tables.server.ts"
import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

const time = (name: string) => timestamp(name, { withTimezone: true });

/** Something somebody buys: once, or for as long as they pay. What it gives is in `access`, with the source
 * bought:<number>. No name and no address is here, Stripe has them. */
export const purchases = pgTable(
  "purchases",
  {
    number: text().primaryKey(),
    /** user:…, or code:… until somebody opens the link. Null until a guest has paid. */
    owner: text(),
    /** The owner opened a link, and somebody else may have paid. Their card and invoices stay theirs. */
    byLink: boolean("by_link").default(false).notNull(),
    gift: boolean().default(false).notNull(),
    product: text().notNull(),
    /** Its lookup key, when they bought it. */
    price: text().notNull(),
    /** Somebody has one open checkout for each. */
    slot: text().notNull(),
    locale: text().notNull(),
    /** open: at the checkout. left: at another one by now. waiting: the money takes some days. late: the card failed. */
    state: text({ enum: ["open", "left", "waiting", "paid", "late", "over"] })
      .default("open")
      .notNull(),
    why: text(),
    /** The end of what is paid. Null: for good. */
    until: time("until"),
    renews: boolean().default(false).notNull(),
    /** Set when we end it ourselves. */
    stop: text({ enum: ["withdrawn", "account deleted"] }),
    /** What it is called at Stripe. */
    session: text(),
    subscription: text(),
    customer: text(),
    payment: text(),
    /** Every question to Stripe gets a number, and only the answer to the newest counts. */
    asked: integer().default(0).notNull(),
    heard: integer().default(0).notNull(),
    /** When to ask again, also when no event comes. */
    askAt: time("ask_at"),
    paidAt: time("paid_at"),
    createdAt: created,
  },
  (t) => [
    index().on(t.owner),
    index().on(t.payment),
    index().on(t.subscription),
    index().on(t.askAt),
    uniqueIndex("one_open_checkout")
      .on(t.owner, t.slot)
      .where(sql`${t.state} = 'open'`),
  ],
);

/** Every withdrawal, as it was sent. So none is lost when no mail arrives, and you can show when it came. */
export const withdrawals = pgTable("withdrawals", {
  id: uuid().primaryKey().defaultRandom(),
  /** What they typed. Maybe there is no such purchase. */
  number: text().notNull(),
  name: text().notNull(),
  email: text().notNull(),
  /** done: the purchase is over, or a person has answered. */
  state: text({ enum: ["asked", "done"] })
    .default("asked")
    .notNull(),
  createdAt: created,
});

/** Until when we know every event of Stripe. */
export const caughtUp = pgTable("caught_up", { who: text().primaryKey(), until: time("until").notNull() });
```

```ts title="src/features/selling/stripe.server.ts"
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../server/env.server.ts";

const VERSION = "2026-12-16.endive";

/** What Stripe says no with. Its sentence can name the person, so it stays out of the log. */
export class StripeError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`Stripe answered ${status} (${code})`);
  }
}

/** One call: stripe("POST", "refunds", { payment_intent }, "refund:pi_1"). Lists and objects are written as Stripe
 * wants them: "expand[0]". The same `key` again within a day does nothing new. */
export async function stripe(
  method: "GET" | "POST" | "DELETE",
  path: string,
  fields: Record<string, string | number> = {},
  key?: string,
): Promise<unknown> {
  const { STRIPE_KEY, STRIPE_URL = "https://api.stripe.com" } = env();
  if (!STRIPE_KEY) throw new Error("STRIPE_KEY is missing");
  const url = new URL(`/v1/${path}`, STRIPE_URL);
  const body = new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, String(value)]));
  if (method === "GET") url.search = String(body);
  const answer = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${STRIPE_KEY}`,
      "stripe-version": VERSION,
      ...(key && { "idempotency-key": key }),
    },
    ...(method === "POST" && { body }),
    signal: AbortSignal.timeout(10_000),
  });
  const said: unknown = await answer.json().catch(() => null);
  if (answer.ok) return said;
  const { code, type } = (said as { error?: { code?: unknown; type?: unknown } } | null)?.error ?? {};
  const words = [code, type].filter((one) => typeof one === "string");
  throw new StripeError(answer.status, words.find((word) => /^[a-z_]{1,60}$/.test(word)) ?? "unknown");
}

/** Everything in a list, page after page. */
export async function pages(path: string, fields: Record<string, string | number>) {
  const all: { id: string }[] = [];
  for (let page: Record<string, string> = {}; ;) {
    const said = await stripe("GET", path, { ...fields, limit: 100, ...page });
    const { data, has_more } = said as { data: { id: string }[]; has_more: boolean };
    all.push(...data);
    if (!has_more || !data.length) return all;
    page = { starting_after: data.at(-1)!.id };
  }
}

/** Does it, and is fine with one of these answers too. */
export const unless = (work: Promise<unknown>, ...codes: string[]) =>
  work.catch((error: unknown) => {
    if (!(error instanceof StripeError) || !codes.includes(error.code)) throw error;
  });

/** Whether this text really comes from Stripe, and was sent just now. */
export function fromStripe(header: string | null, text: string, secret: string | undefined) {
  const parts = (header ?? "").split(",").map((part) => part.trim().split("=") as [string, string?]);
  const at = Number(parts.find(([name]) => name === "t")?.[1]);
  if (!secret || !(Math.abs(Date.now() / 1000 - at) < 300)) return false;
  const wanted = createHmac("sha256", secret).update(`${at}.${text}`).digest();
  // Several while the secret changes.
  return parts.some(([name, value = ""]) => {
    const given = Buffer.from(value, "hex");
    return name === "v1" && given.length === wanted.length && timingSafeEqual(given, wanted);
  });
}
```

```ts title="src/features/selling/ask.server.ts"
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

function ofSubscription(row: Purchase, { id, status, customer, ...all }: z.infer<typeof Subscription>): Facts {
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
    const until = row.until && row.until < from ? row.until : from;
    // Stripe calls a new month active for an hour before it tries the card, so its credits may be here already.
    return { ...known, state: "late", until, renews: false, ends: new Date(until.getTime() + GRACE), months: [] };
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
  if (subscription) return { ...ofSubscription(row, subscription), email };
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
```

```ts title="src/features/selling/store.server.ts"
import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { type Locale, localize } from "../../words/locales.ts";
import { sellingMails } from "../../words/selling-mails.ts";
import { end, give, newCode, ownerOf, pass } from "../access/store.server.ts";
import { credits } from "../access/tables.server.ts";
import { user } from "../account/tables.server.ts";
import { later } from "../jobs/store.server.ts";
import { ask, codeOf, type Facts, offersOf, payerOf, paymentsOf, TAKEN } from "./ask.server.ts";
import { checkout, DAYS_TO_WITHDRAW, isProduct, type ProductName, productOf } from "./products.ts";
import { type Act, numberFrom } from "./selling.ts";
import { stripe, StripeError, unless } from "./stripe.server.ts";
import { purchases, withdrawals } from "./tables.server.ts";

type Purchase = typeof purchases.$inferSelect;
type Buy = Extract<Act, { act: "buy" }>;
interface Buyer {
  id: string;
  email: string;
}
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const Open = z.object({
  status: z.string(),
  url: z.nullable(z.string()),
  discounts: z.nullish(z.array(z.object({ promotion_code: z.nullish(z.string()) }))),
});
const sourceOf = (number: string) => `bought:${number}`;
const link = (path: string, locale: string) => env().SITE_URL + localize(path, locale as Locale);
const one = async (db: Db, number: string) =>
  (await db.select().from(purchases).where(eq(purchases.number, number)))[0];

/** Whether somebody has this already, or has something else of which there can be only one. */
const hasIt = async (db: Db, owner: string, name: ProductName) => {
  const { gives, only } = productOf(name);
  if (!gives && !only) return false;
  const here = and(eq(purchases.owner, owner), eq(purchases.slot, only ?? name));
  return (await db.$count(purchases, and(here, inArray(purchases.state, ["waiting", "paid", "late"])))) > 0;
};

/** Makes a checkout and gives its address. The same number again gives the same checkout. */
async function start(
  db: Db,
  row: Purchase,
  buyer: Buyer | null,
  { offer, code }: { offer: Awaited<ReturnType<typeof offersOf>>[number]; code: string | null },
) {
  const { allow_promotion_codes: field, ...always } = checkout;
  const [known] = await db
    .select({ customer: purchases.customer })
    .from(purchases)
    .where(
      and(
        eq(purchases.owner, buyer ? `user:${buyer.id}` : ""),
        isNotNull(purchases.customer),
        eq(purchases.byLink, false),
      ),
    )
    .orderBy(desc(purchases.createdAt))
    .limit(1);
  const asked = stripe(
    "POST",
    "checkout/sessions",
    {
      mode: offer.every ? "subscription" : "payment",
      "line_items[0][price]": offer.id,
      "line_items[0][quantity]": 1,
      client_reference_id: row.number,
      // Events about a payment or a subscription carry it too.
      [`${offer.every ? "subscription_data" : "payment_intent_data"}[metadata][number]`]: row.number,
      locale: row.locale,
      success_url: link(`/bought/${row.number}`, row.locale),
      cancel_url: link(`/buy/${row.product}`, row.locale),
      ...(known ? { customer: known.customer! } : buyer && { customer_email: buyer.email }),
      ...always,
      // Stripe takes one or the other.
      ...(code ? { "discounts[0][promotion_code]": code } : field && { allow_promotion_codes: field }),
    },
    row.number,
  );
  const made = (await asked.catch((error: unknown) => {
    // It exists, but it's for another product, or only from a sum on.
    if (error instanceof StripeError && /^(coupon|promotion_code)_/.test(error.code)) throw new Expected("badCode");
    throw error;
  })) as { id: string; url: string };
  const [now] = await db
    .update(purchases)
    .set({ session: made.id })
    .where(eq(purchases.number, row.number))
    .returning({ state: purchases.state });
  if (now?.state === "open") return made.url;
  // They began another one meanwhile, in another tab. Nobody should pay in both.
  await unless(stripe("POST", `checkout/sessions/${made.id}/expire`), "resource_missing");
  throw new Expected("failed");
}

/** Closes a checkout. False: it is over, or somebody has just paid there. */
const close = (session: string) =>
  stripe("POST", `checkout/sessions/${session}/expire`).then(
    () => true,
    (error: unknown) => {
      if (error instanceof StripeError && error.status === 400) return false;
      throw error;
    },
  );

/** The address of the checkout for something. Somebody with an account can't buy the same twice. */
export async function buy(db: Db, buyer: Buyer | null, wanted: Omit<Buy, "act">): Promise<string> {
  const { product: name, price, locale } = wanted;
  const offer = isProduct(name) && (await offersOf(name)).find(({ key }) => key === price);
  if (!offer) throw new Expected("notForSale");
  const code = wanted.code?.trim() ? await codeOf(wanted.code.trim()) : null;
  if (wanted.code?.trim() && !code) throw new Expected("badCode");
  // A plan can't be a gift: nobody could cancel it.
  const gift = wanted.gift === "on" && !offer.every;
  const owner = buyer && !gift ? `user:${buyer.id}` : null;
  const slot = productOf(name).only ?? name;
  const row = { owner, gift, slot, product: name, price, locale, askAt: new Date(Date.now() + 25 * HOUR) };
  for (let tries = 0; tries < 3; tries++) {
    const number = numberFrom(randomBytes(12));
    const [mine] = await db
      .insert(purchases)
      .values({ ...row, number })
      .onConflictDoNothing()
      .returning();
    // Only now, with ours in its place. Before that, the one that was open could be paid between question and answer.
    if (owner && (await hasIt(db, owner, name))) {
      if (mine) await db.delete(purchases).where(eq(purchases.number, number));
      throw new Expected("bought");
    }
    if (mine) return start(db, mine, buyer, { offer, code });
    const [old] = await db
      .select()
      .from(purchases)
      .where(and(eq(purchases.owner, owner!), eq(purchases.slot, slot), eq(purchases.state, "open")));
    if (!old) continue;
    if (old.session) {
      const { status, url, discounts } = Open.parse(await stripe("GET", `checkout/sessions/${old.session}`));
      const isSame = old.price === price && old.locale === locale && (!code || discounts?.[0]?.promotion_code === code);
      if (status === "open" && isSame) return url!;
      // First at Stripe and then here, or there could be two that can be paid.
      if (status !== "open" || !(await close(old.session))) {
        await look(db, old.number);
        continue;
      }
    }
    // It stays: when somebody has paid there after all, we still know who. If another click has got its checkout since
    // we looked, the next round sees it.
    const isStill = old.session ? eq(purchases.session, old.session) : isNull(purchases.session);
    await db
      .update(purchases)
      .set({ state: "left" })
      .where(and(eq(purchases.number, old.number), eq(purchases.state, "open"), isStill));
  }
  throw new Expected("failed");
}

/** The credits of a subscription, month by month. Another plan can begin a new month in the middle of an old one, and
 * only one of them counts. */
async function giveMonths(tx: Db, source: string, row: Purchase, months: NonNullable<Facts["months"]>) {
  const all = months.map((month) => ({ ...month, mine: `${source}/${month.from.toISOString().slice(0, 10)}` }));
  const isOther = and(
    sql`starts_with(${credits.source}, ${`${source}/`})`,
    notInArray(
      credits.source,
      all.map(({ mine }) => mine),
    ),
  );
  const old = await tx
    .selectDistinct({ source: credits.source })
    .from(credits)
    .where(and(isOther, gt(credits.ends, sql`now()`)));
  for (const { source: before } of old) await end(tx, before, "Another month");
  const { credits: counted = {} } = productOf(row.product as ProductName);
  // This month counts from now on, the next one from its first day.
  for (const [at, { mine, from, to }] of all.entries())
    await give(tx, mine, row.owner!, { credits: counted, ends: to, ...(at > 0 && { starts: from }) });
}

/** Gives what is paid, and ends what isn't. */
async function settle(tx: Db, row: Purchase, { state, ends = null, months, why }: Facts) {
  const source = sourceOf(row.number);
  // `stop`: Stripe doesn't know it yet, but it's over.
  if (state === "over" || row.stop) {
    const undo = row.stop === "withdrawn" || why === "refunded";
    await end(tx, source, row.stop ?? why ?? "over", { undo });
  } else if (state === "paid" || state === "late") {
    const { gives, credits: counted } = productOf(row.product as ProductName);
    // Those of a subscription come month by month.
    const once = row.subscription ? {} : { credits: counted ?? {} };
    await give(tx, source, row.owner!, { access: gives ?? [], ends, ...once });
    if (months) await giveMonths(tx, source, row, months);
  }
}

/** When nobody tells us anything, we ask by ourselves: at the next month, and every day while something is open. */
function nextLook({ state, until, months }: Facts) {
  if (state === "waiting" || state === "late") return new Date(Date.now() + 24 * HOUR);
  const next = [until, months?.[0]?.to].filter((time) => !!time).toSorted((a, b) => Number(a) - Number(b))[0];
  if (state !== "paid" || !next) return null;
  // At once when it turns. And when Stripe is a bit slower than the calendar, every hour.
  return new Date(next.getTime() > Date.now() ? next.getTime() + MINUTE : Date.now() + HOUR);
}

/** Asks Stripe how one purchase is now, and sets what it gives. As often as you like, and several at once. */
export async function look(db: Db, number: string) {
  const [row] = await db
    .update(purchases)
    .set({ asked: sql`${purchases.asked} + 1` })
    .where(eq(purchases.number, number))
    .returning();
  if (!row) return;
  const facts = await ask(row);
  await db.transaction(async (tx) => {
    const [was] = await tx.select().from(purchases).where(eq(purchases.number, number)).for("update");
    // Somebody asked after us and was faster.
    if (!was || was.heard >= row.asked) return;
    if (!facts || (facts.state === "over" && !was.paidAt && facts.why !== TAKEN)) {
      if (!was.paidAt) await tx.delete(purchases).where(eq(purchases.number, number));
      return;
    }
    const { email, ends: _, months: __, ...known } = facts;
    const isNew = facts.state === "paid" && !was.paidAt;
    const code = isNew && !was.owner ? newCode() : null;
    const [now] = await tx
      .update(purchases)
      .set({
        ...known,
        heard: row.asked,
        why: facts.why ?? null,
        askAt: facts.state ? nextLook(facts) : (row.askAt ?? new Date(Date.now() + 24 * HOUR)),
        ...(facts.product && { slot: productOf(facts.product).only ?? facts.product }),
        ...(isNew && { paidAt: sql`now()` }),
        ...(code && { owner: ownerOf(code) }),
      })
      .where(eq(purchases.number, number))
      .returning();
    await settle(tx, now!, facts);
    if (facts.state === "over")
      await tx.update(withdrawals).set({ state: "done" }).where(eq(withdrawals.number, number));
    if (!isNew || !email) return;
    const mails = sellingMails[now!.locale as Locale] ?? sellingMails.en;
    const mail = mails.bought({
      title: mails.titles[now!.product]!,
      number,
      open: code && link(`/open/${code}`, now!.locale),
      gift: now!.gift,
      withdraw: link(`/withdraw?number=${number}`, now!.locale),
      days: DAYS_TO_WITHDRAW,
    });
    await later(tx, "mail", { to: email, ...mail });
  });
}

/** Whoever has the link of a guest or a gift, and an account, gets what it stands for. */
export const open = (db: Db, userId: string, code: string) =>
  db.transaction(async (tx) => {
    const [from, to] = [ownerOf(code), `user:${userId}`];
    // This row first, like `look` does it, or the two could wait for each other.
    const [row] = await tx.select().from(purchases).where(eq(purchases.owner, from)).for("update");
    if (row && isProduct(row.product) && (await hasIt(tx, to, row.product))) throw new Expected("bought");
    if (!(await pass(tx, from, to))) throw new Expected("opened");
    // A gift stays with whoever paid it: only they can give it back.
    if (row && !row.gift)
      await tx.update(purchases).set({ owner: to, byLink: true }).where(eq(purchases.number, row.number));
  });

/** The link gives what was bought, and it can be passed on. The card behind it belongs to the address that paid. */
async function onlyPayer(db: Db, userId: string, { number, session }: Purchase) {
  const [person] = await db
    .select({ email: user.email })
    .from(user)
    .where(and(eq(user.id, userId), user.emailVerified));
  const payer = session && (await payerOf(session));
  if (!person || !payer || person.email.toLowerCase() !== payer.toLowerCase()) throw new Expected("notPayer");
  await db.update(purchases).set({ byLink: false }).where(eq(purchases.number, number));
}

/** The address of the customer portal: cancelling, another card, invoices, another plan. */
export async function manage(db: Db, userId: string, number: string, locale: Locale) {
  const row = await one(db, number);
  if (row?.owner !== `user:${userId}` || !row.customer) throw new Expected("failed");
  if (row.byLink) await onlyPayer(db, userId, row);
  const back = { customer: row.customer, return_url: link("/purchases", locale), locale };
  return ((await stripe("POST", "billing_portal/sessions", back)) as { url: string }).url;
}

/** A mail program makes a link out of this. No name needs it, and the mail can go to a stranger. */
const isLink = (name: string) => /[/:@<>]|\.[a-z]{2}/i.test(name);

const isFresh = ({ paidAt }: Purchase) =>
  // The last day counts to its end, wherever they are.
  !!paidAt && Date.now() - paidAt.getTime() < (DAYS_TO_WITHDRAW + 1) * 24 * HOUR;

/** Somebody withdraws. Whoever knows the number may: the money goes back to where it came from. When it's early and
 * nothing was used, that happens by itself. Otherwise a person decides. */
export const withdraw = (db: Db, { number, name, email, locale }: Extract<Act, { act: "withdraw" }>) =>
  db.transaction(async (tx) => {
    const [row] = await tx.select().from(purchases).where(eq(purchases.number, number)).for("update");
    await tx.insert(withdrawals).values({ number, name, email });
    const isPaid = row?.state === "paid" || row?.state === "late";
    const counted = sql`${credits.source} = ${sourceOf(number)} or starts_with(${credits.source}, ${`${sourceOf(number)}/`})`;
    // Locked: nobody spends one between this look and the end below.
    const isUsed = (await tx.select().from(credits).where(counted).for("update")).some(({ used }) => used > 0);
    const byItself = !!row && isPaid && !row.stop && isFresh(row) && !isUsed;
    if (byItself) {
      await tx.update(purchases).set({ stop: "withdrawn" }).where(eq(purchases.number, number));
      await end(tx, sourceOf(number), "withdrawn", { undo: true });
      await later(tx, "stopSelling", { number, refund: true });
    }
    const mails = sellingMails[locale];
    const time = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "long", timeZone: "UTC" }).format();
    // Anybody can type any address and any name, so a mail to a stranger says neither.
    const facts = { number, time, byItself, title: row && mails.titles[row.product], name: isLink(name) ? "" : name };
    await later(tx, "mail", { to: email, ...mails.withdrawn(facts) });
    const { SELLING_TO } = env();
    const staff = `${number}\n${name}\n${email}\n${time}\n\n`;
    const todo = byItself ? "The money goes back by itself." : "Please look at it: nothing has happened yet.";
    if (SELLING_TO)
      await later(tx, "mail", { to: SELLING_TO, replyTo: email, subject: `Withdrawal: ${number}`, text: staff + todo });
    else if (!byItself)
      await later(tx, "tell", {
        text: `Somebody withdraws from ${number}. SELLING_TO is empty, so look into the table "withdrawals".`,
      });
    return byItself;
  });

/** Ends a purchase at Stripe, and gives the money back if wanted. Works again after a crash in the middle. */
export async function stop(db: Db, { number, refund }: { number: string; refund: boolean }) {
  const row = await one(db, number);
  if (!row) return;
  if (row.subscription) await unless(stripe("DELETE", `subscriptions/${row.subscription}`), "resource_missing");
  if (refund)
    for (const payment of await paymentsOf(row))
      await unless(
        stripe("POST", "refunds", { payment_intent: payment, reason: "requested_by_customer" }, `refund:${payment}`),
        "charge_already_refunded",
      );
  await look(db, number);
}

const shown = (row: Purchase) => ({
  number: row.number,
  product: row.product as ProductName,
  state: row.state,
  until: row.until,
  renews: row.renews,
  gift: row.gift,
  isMine: !!row.owner?.startsWith("user:"),
  canManage: !!row.subscription && row.state !== "over",
  canWithdraw: (row.state === "paid" || row.state === "late") && !row.stop && isFresh(row),
});
export type Shown = ReturnType<typeof shown>;

/** What somebody bought with their account, the newest first. */
export const purchasesOf = async (db: Db, userId: string) =>
  (
    await db
      .select()
      .from(purchases)
      .where(and(eq(purchases.owner, `user:${userId}`), isNotNull(purchases.paidAt)))
      .orderBy(desc(purchases.createdAt))
  ).map(shown);

/** One purchase, for whoever knows its number. */
export const purchaseOf = async (db: Db, number: string) => {
  const row = await one(db, number);
  return row ? shown(row) : null;
};
```

```ts title="src/features/selling/events.server.ts"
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
```

```ts title="src/features/selling/jobs.server.ts"
import type { Db } from "../../server/db.server.ts";
import type { Job } from "../jobs/store.server.ts";
import { look, stop } from "./store.server.ts";

/** later(tx, "askStripe", { number }) */
export const askStripe = ({ data }: Job, db: Db) => look(db, (data as { number: string }).number);
askStripe.again = true;

/** later(tx, "stopSelling", { number, refund }). Money goes back here, so only a person starts it again. */
export const stopSelling = ({ data }: Job, db: Db) => stop(db, data as { number: string; refund: boolean });
```

```ts title="src/features/selling/rounds.server.ts"
export { selling } from "./events.server.ts";
```

```ts title="src/features/selling/keep.server.ts"
import { sql } from "drizzle-orm";
import { webhooks } from "../webhooks/tables.server.ts";
import { withdrawals } from "./tables.server.ts";

/** Stripe can show its events for 30 days. After that none of them comes again. What others sent isn't ours. */
export const oldEvents = { column: webhooks.createdAt, days: 40, only: sql`starts_with(${webhooks.id}, 'stripe:')` };
/** Three years, to show who withdrew and when. There is a name and an address in it, so your privacy notice has to say
 * the same. */
export const oldWithdrawals = { column: withdrawals.createdAt, days: 3 * 365 };
```

```ts title="src/features/selling/watches.server.ts"
import { and, eq, gt, inArray, isNull, lt, notExists, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { access, credits } from "../access/tables.server.ts";
import type { Watch } from "../watch/store.server.ts";
import { type Product, products } from "./products.ts";
import { purchases, withdrawals } from "./tables.server.ts";

const source = sql`'bought:' || ${purchases.number}`;
const now = sql`now()`;
const rights = (db: Db, what?: string) =>
  db
    .select({ one: sql`1` })
    .from(access)
    .where(
      and(
        eq(access.source, source),
        what ? eq(access.what, what) : undefined,
        or(isNull(access.ends), gt(access.ends, now)),
      ),
    );
/** `late`: so long they may be over already. */
const counted = (db: Db, { kind, late = "0" }: { kind?: string; late?: string } = {}) =>
  db
    .select({ one: sql`1` })
    .from(credits)
    .where(
      and(
        or(eq(credits.source, source), sql`starts_with(${credits.source}, ${source} || '/')`),
        kind ? eq(credits.kind, kind) : undefined,
        or(isNull(credits.ends), gt(credits.ends, sql`now() - ${late}::interval`)),
      ),
    );

/** Used up isn't missing: the row is still there. And a new month may take Stripe an hour. */
const lacks = (db: Db) =>
  Object.entries<Product>(products).flatMap(([name, { gives = [], credits: some = {} }]) => {
    const missing = [
      ...gives.map((what) => notExists(rights(db, what))),
      ...Object.keys(some).map((kind) => notExists(counted(db, { kind, late: "2 hours" }))),
    ];
    return missing.length ? [and(eq(purchases.product, name), or(...missing))] : [];
  });

/** A right that you add to a product later is missing for everybody who has it already. See "Build on it". */
export const paidWithoutAccess: Watch = {
  about: "Purchases that are paid and don't give what products.ts promises",
  ask: (db) =>
    db.$count(purchases, and(eq(purchases.state, "paid"), isNull(purchases.stop), or(sql`false`, ...lacks(db)))),
};

export const accessWithoutMoney: Watch = {
  about: "Purchases that are over and still give something",
  ask: (db) =>
    db.$count(purchases, and(eq(purchases.state, "over"), sql`(exists ${rights(db)} or exists ${counted(db)})`)),
};

export const unanswered: Watch = {
  about: "Withdrawals that nobody has answered for a week. The money has to be back within 14 days",
  ask: (db) =>
    db.$count(
      withdrawals,
      and(
        eq(withdrawals.state, "asked"),
        lt(withdrawals.createdAt, sql`now() - interval '7 days'`),
        inArray(
          withdrawals.number,
          db
            .select({ number: purchases.number })
            .from(purchases)
            .where(inArray(purchases.state, ["paid", "late"])),
        ),
      ),
    ),
};
```

```ts title="src/features/selling/answer.server.ts"
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { Act } from "./selling.ts";
import { buy, manage, open, withdraw } from "./store.server.ts";

interface Options {
  db: Db;
  user: { id: string; email: string } | null;
  wake: () => void;
}
interface Answer {
  /** Where to go now. */
  url?: string;
  /** Which of the texts to show. */
  done?: string;
  problem?: string;
  wrong?: Record<string, string[]>;
}

async function run(act: Act, { db, user, wake }: Options): Promise<Answer> {
  if (act.act === "buy") return { url: await buy(db, user, act) };
  if (act.act === "withdraw") {
    const byItself = await withdraw(db, act);
    wake();
    return { done: byItself ? "back" : "read" };
  }
  if (!user) return { problem: "signInFirst" };
  if (act.act === "manage") return { url: await manage(db, user.id, act.number, act.locale) };
  await open(db, user.id, act.code);
  return { done: "opened" };
}

const say = (status: number, answer: Answer) => Response.json(answer, { status });

/** Everything a visitor can do, at /api/selling. The answer says where to go, what to show or what went wrong. */
export async function answerSelling(request: Request, options: Options) {
  const checked = Act.safeParse(await request.json().catch(() => null));
  if (!checked.success) return say(422, { problem: "failed", wrong: z.flattenError(checked.error).fieldErrors });
  const visitor = visitorOf(request);
  if (visitor && !(await allow(options.db, `selling:${visitor}`, { most: 20, seconds: 600 })))
    return say(429, { problem: "tooMany" });
  // Anybody can type the address of somebody else, and each time a mail goes there.
  const to = checked.data.act === "withdraw" && checked.data.email.toLowerCase();
  if (to && !(await allow(options.db, `withdraw:${to}`, { most: 5, seconds: 86_400 })))
    return say(429, { problem: "tooMany" });
  try {
    const answer = await run(checked.data, options);
    return say(answer.problem ? 401 : 200, answer);
  } catch (error) {
    if (error instanceof Expected) return say(409, { problem: error.code });
    console.error(error);
    return say(500, { problem: "internal" });
  }
}
```

```ts title="src/features/selling/page.server.ts"
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { allow } from "../limits/store.server.ts";
import { offersOf } from "./ask.server.ts";
import { isProduct } from "./products.ts";
import { Number12, type Offer } from "./selling.ts";
import { look, purchaseOf } from "./store.server.ts";

/** What a product costs. Null: there is no such product. Without a key for Stripe nothing is for sale. */
export async function readProduct(name: string) {
  if (!isProduct(name)) return null;
  const offers = env().STRIPE_KEY ? await offersOf(name) : [];
  return {
    product: name,
    offers: offers.map(({ key, amount, currency, every }): Offer => ({ key, amount, currency, every })),
  };
}

/** After the payment. The event may not be here yet, so this asks Stripe too. */
export async function readBought(db: Db, typed: string) {
  const number = Number12.safeParse(typed);
  if (!number.success) return null;
  const found = await purchaseOf(db, number.data);
  if (!found || !["open", "left", "waiting"].includes(found.state)) return found;
  if (await allow(db, `look:${number.data}`, { most: 5, seconds: 60 }))
    await look(db, number.data).catch((error: unknown) => console.error(error));
  return purchaseOf(db, number.data);
}
```

```ts title="scripts/stripe.ts"
/** Stands in for Stripe in tests and in `bun run preview`: checkouts with a page to pay on, subscriptions, refunds,
 * disputes, events. The shapes are those of the API version in features/selling/stripe.server.ts. It keeps everything
 * in memory, and a test may change any of it: bank.subscriptions.get(id)!.status = "past_due". */
import { createHmac } from "node:crypto";
import { type Product, products } from "../src/features/selling/products.ts";

type Fields = Record<string, string>;
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
let last = 0;
const id = (kind: string) => `${kind}_${++last}${crypto.randomUUID().slice(0, 8)}`;

/** The price behind a lookup key. "…yearly" and "…monthly" come back. */
function priceOf(key: string) {
  const [product] = Object.entries<Product>(products).find(([, { prices }]) => prices.includes(key)) ?? [];
  if (!product) return undefined;
  const interval = /_(month|year)ly$/.exec(key)?.[1];
  return {
    id: `price_${key}`,
    lookup_key: key as string | null,
    product,
    currency: "eur",
    unit_amount: interval === "year" ? 9000 : 900,
    recurring: interval ? { interval, interval_count: 1 } : null,
  };
}

const newCharge = () => ({ id: id("ch"), refunded: false, disputed: false });
/** Without a number for a subscription: Stripe writes it only on the subscription itself. */
const newPayment = (number?: string) => ({
  id: id("pi"),
  status: "succeeded",
  latest_charge: newCharge() as ReturnType<typeof newCharge> | null,
  metadata: number ? { number } : {},
});
type Payment = ReturnType<typeof newPayment>;
const newSubscription = (key: string, number: string, customer: string, from = now()) => {
  const price = priceOf(key)!;
  const days = price.recurring?.interval === "year" ? 365 : 30;
  return {
    id: id("sub"),
    status: "active",
    customer,
    cancel_at: null as number | null,
    cancel_at_period_end: false,
    metadata: { number },
    items: { data: [{ current_period_start: from, current_period_end: from + days * DAY, price }] },
  };
};
type Subscription = ReturnType<typeof newSubscription>;
interface Session {
  id: string;
  url: string;
  status: string;
  payment_status: string;
  client_reference_id: string;
  customer: string | null;
  customer_details: { email: string } | null;
  subscription: string | null;
  payment_intent: string | null;
  discounts: { promotion_code: string }[];
  fields: Fields;
}
/** What a visitor can type, and how much it takes off. */
const CODES: Record<string, number> = { WELCOME: 20, FREE: 100 };
const codeOf = (session: Session) => session.discounts[0]?.promotion_code.replace("promo_", "") ?? "";

const page = (title: string, body: string) =>
  new Response(`<!doctype html><html lang="en"><title>${title}</title><h1>${title}</h1>${body}`, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
/** Three on a page, so that whoever reads only the first page is found out. */
function list<T extends { id: string }>(data: T[], { starting_after = "", limit = "10" }: Fields = {}) {
  const from = data.findIndex((one) => one.id === starting_after) + 1;
  const size = Math.min(Number(limit), 3);
  return { object: "list", data: data.slice(from, from + size), has_more: data.length > from + size };
}

export function stripeStandIn({ port = 0, site, secret }: { port?: number; site: string; secret: string }) {
  const sessions = new Map<string, Session>();
  const subscriptions = new Map<string, Subscription>();
  const payments = new Map<string, Payment>();
  const invoices: { id: string; subscription: string; amount_paid: number; payment?: string }[] = [];
  const disputes: { id: string; charge: string; status: string }[] = [];
  const events: { id: string; type: string; created: number; data: { object: unknown } }[] = [];
  const answers = new Map<string, unknown>();
  /** Codes that exist and that Stripe doesn't take from this buyer. */
  const refused = new Set<string>();
  /** Every call, like "POST refunds". */
  const calls: string[] = [];
  /** `before` runs before each answer. When it returns a number, that is the answer: hooks.before = () => 500. */
  const hooks: { before: (call: string) => unknown } = { before: () => undefined };

  /** Writes an event down, and sends it to the app. */
  async function send(type: string, object: unknown) {
    const event = { id: id("evt"), type, created: now(), data: { object } };
    events.unshift(event);
    const text = JSON.stringify(event);
    const signature = createHmac("sha256", secret).update(`${event.created}.${text}`).digest("hex");
    const headers = { "stripe-signature": `t=${event.created},v1=${signature},v0=0` };
    await fetch(`${site}/api/stripe`, { method: "POST", headers, body: text }).catch(() => null);
    return { headers, text };
  }

  /** The buyer presses "Pay". */
  async function pay(session: Session, email = "buyer@example.com") {
    const key = session.fields["line_items[0][price]"]!.replace("price_", "");
    const number = session.client_reference_id;
    const amount_paid = (priceOf(key)!.unit_amount * (100 - (CODES[codeOf(session)] ?? 0))) / 100;
    const payment = newPayment(session.fields.mode === "subscription" ? undefined : number);
    if (amount_paid) payments.set(payment.id, payment);
    session.status = "complete";
    session.payment_status = amount_paid ? "paid" : "no_payment_required";
    session.customer_details = { email: session.fields.customer_email ?? email };
    if (session.fields.mode === "subscription") {
      session.customer ??= id("cus");
      const subscription = newSubscription(key, number, session.customer);
      subscriptions.set(subscription.id, subscription);
      session.subscription = subscription.id;
      const paid = amount_paid ? { payment: payment.id } : {};
      invoices.push({ id: id("in"), subscription: subscription.id, amount_paid, ...paid });
    } else if (amount_paid) session.payment_intent = payment.id;
    await send("checkout.session.completed", session);
  }

  /** The next month begins and is paid. */
  function renew(subscription: Subscription) {
    const [period] = subscription.items.data;
    const long = period!.current_period_end - period!.current_period_start;
    period!.current_period_start += long;
    period!.current_period_end += long;
    const payment = newPayment();
    payments.set(payment.id, payment);
    invoices.push({ id: id("in"), subscription: subscription.id, amount_paid: 900, payment: payment.id });
  }

  function refund(payment: Payment) {
    payment.latest_charge!.refunded = true;
    return send("charge.refunded", {
      ...payment.latest_charge,
      payment_intent: payment.id,
      metadata: payment.metadata,
    });
  }

  async function dispute(payment: Payment, status = "needs_response") {
    payment.latest_charge!.disputed = true;
    disputes.push({ id: id("dp"), charge: payment.latest_charge!.id, status });
    await send("charge.dispute.created", { id: id("du"), payment_intent: payment.id, metadata: {} });
  }

  class No extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
    ) {
      super(code);
    }
  }
  const found = <T>(one: T | undefined) => {
    if (!one) throw new No(404, "resource_missing");
    return one;
  };

  function answer(method: string, path: string, fields: Fields): unknown {
    const [kind, one, act] = path.replace(/^checkout\//, "").split("/");
    if (kind === "prices") {
      const keys = Object.entries(fields).filter(([name]) => name.startsWith("lookup_keys"));
      // In no order that somebody could rely on.
      return list(keys.flatMap(([, key]) => priceOf(key) ?? []).toReversed());
    }
    if (kind === "events") {
      const all = events.filter(({ created }) => created >= Number(fields["created[gte]"]));
      return list(all, fields);
    }
    if (kind === "promotion_codes") {
      const code = fields.code!.toUpperCase();
      return list(code in CODES ? [{ id: `promo_${code}`, code, active: true, customer: null }] : []);
    }
    if (kind === "sessions" && !one) {
      const promotion_code = fields["discounts[0][promotion_code]"];
      // Stripe takes one or the other. And some codes are only from a sum on.
      if (promotion_code && fields.allow_promotion_codes) throw new No(400, "invalid_request_error");
      if (refused.has(promotion_code ?? "")) throw new No(400, "promotion_code_amount_insufficient");
      const session: Session = {
        id: id("cs"),
        url: "",
        status: "open",
        payment_status: "unpaid",
        client_reference_id: fields.client_reference_id!,
        customer: fields.customer ?? null,
        customer_details: null,
        subscription: null,
        payment_intent: null,
        discounts: promotion_code ? [{ promotion_code }] : [],
        fields,
      };
      session.url = `${server.url.origin}/pay/${session.id}`;
      sessions.set(session.id, session);
      return session;
    }
    if (kind === "sessions") {
      const session = found(sessions.get(one!));
      if (act === "expire") {
        if (session.status !== "open") throw new No(400, "invalid_request_error");
        session.status = "expired";
      }
      return {
        ...session,
        subscription: session.subscription && subscriptions.get(session.subscription),
        payment_intent: session.payment_intent && payments.get(session.payment_intent),
      };
    }
    if (kind === "subscriptions") {
      const subscription = found(subscriptions.get(one!));
      if (method === "DELETE") {
        if (subscription.status === "canceled") throw new No(404, "resource_missing");
        subscription.status = "canceled";
      }
      return subscription;
    }
    if (kind === "disputes")
      return list(
        disputes.filter(({ charge }) => charge === fields.charge),
        fields,
      );
    if (kind === "invoices")
      return list(
        invoices.filter(({ subscription }) => subscription === fields.subscription),
        fields,
      );
    if (kind === "invoice_payments")
      return list(
        invoices
          .filter((invoice) => invoice.id === fields.invoice)
          .map(({ id: name, payment }) => ({
            id: `inpay_${name}`,
            payment: { type: "payment_intent", payment_intent: payment },
          })),
      );
    if (kind === "refunds") {
      const payment = found(payments.get(fields.payment_intent!));
      if (payment.latest_charge!.refunded) throw new No(400, "charge_already_refunded");
      void refund(payment);
      return { id: id("re"), status: "succeeded" };
    }
    if (kind === "billing_portal") return { url: `${server.url.origin}/portal?back=${fields.return_url}` };
    throw new No(404, "resource_missing");
  }

  const server = Bun.serve({
    port,
    async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      const session = sessions.get(pathname.split("/")[2] ?? "");
      if (pathname.startsWith("/pay/") && session) {
        if (request.method === "GET")
          return page(
            "Pay",
            `<p>${codeOf(session)}</p><form method="post"><input name="email" aria-label="Email"><button>Pay</button></form>`,
          );
        const email = new URLSearchParams(await request.text()).get("email");
        await pay(session, email || undefined);
        return new Response(null, { status: 303, headers: { location: session.fields.success_url! } });
      }
      if (pathname === "/portal")
        return page("Customer portal", `<a href="${encodeURI(searchParams.get("back") ?? "")}">Back</a>`);
      const path = pathname.replace("/v1/", "");
      const sent = request.method === "POST" ? new URLSearchParams(await request.text()) : searchParams;
      const fields: Fields = Object.fromEntries(sent);
      const call = `${request.method} ${path}`;
      calls.push(call);
      const said = await hooks.before(call);
      if (typeof said === "number") return Response.json({ error: { type: "api_error" } }, { status: said });
      const key = request.headers.get("idempotency-key");
      if (key && answers.has(key)) return Response.json(answers.get(key));
      try {
        const done = answer(request.method, path, fields);
        if (key) answers.set(key, done);
        return Response.json(done);
      } catch (error) {
        if (!(error instanceof No)) throw error;
        return Response.json(
          { error: { code: error.code, message: "A sentence with a name" } },
          { status: error.status },
        );
      }
    },
  });

  return {
    url: server.url.origin,
    sessions,
    subscriptions,
    payments,
    invoices,
    disputes,
    refused,
    events,
    calls,
    hooks,
    send,
    pay,
    renew,
    refund,
    dispute,
    newSubscription,
    stop: () => server.stop(true),
  };
}
```

```ts into="scripts/preview.ts" after='import { mailbox } from "./mailbox.ts";'
import { stripeStandIn } from "./stripe.ts";
```

```ts into="scripts/preview.ts" after="const mail = mailbox(Number(port) + 10);"
// Fifty higher: ten to forty are the mailbox and what 7-ai-agents needs.
const bank = stripeStandIn({ port: Number(port) + 50, site: `http://localhost:${port}`, secret: "whsec_test" });
```

```ts into="scripts/preview.ts" after="    MAIL_URL: mail.url.href,"
    STRIPE_KEY: "rk_test_stand_in",
    STRIPE_WEBHOOK_SECRET: "whsec_test",
    STRIPE_URL: bank.url,
```

```sh into=".env.example"
# Selling, see src/features/selling/products.ts. A restricted key of Stripe, and the secret of the address for events.
STRIPE_KEY=
STRIPE_WEBHOOK_SECRET=
# Who decides about withdrawals that don't go by themselves.
SELLING_TO=
# STRIPE_URL=
```

```tsx title="src/features/selling/Go.tsx"
"use client";

import { type ReactNode, type SubmitEvent, useEffect, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";

type Wrong = Record<string, string[]>;
interface Answer {
  url?: string;
  done?: string;
  problem?: string;
  wrong?: Wrong;
}
interface Props {
  act: "buy" | "open" | "manage" | "withdraw";
  label: string;
  /** What goes with it and nobody has to type. */
  fields?: Record<string, string>;
  /** What to say afterwards, by the word the server answers with. */
  done?: Record<string, string>;
  /** What stands below that, such as where to go now. */
  after?: ReactNode;
  children?: (wrong: (name: string) => string | undefined) => ReactNode;
}

const send = async (body: object): Promise<Answer> => {
  const headers = { "content-type": "application/json" };
  const answer = await fetch("/api/selling", { method: "POST", headers, body: JSON.stringify(body) });
  return (await answer.json()) as Answer;
};

/** A button that asks our server and then goes where it says: to Stripe, or nowhere. */
export function Go({ act, label, fields, done = {}, after, children }: Props) {
  const { locale } = useLanguage();
  const say = useProblem();
  const isReady = useReady();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>({});

  // Whoever comes back from Stripe with "Back" finds this page as they left it.
  useEffect(() => {
    const back = ({ persisted }: PageTransitionEvent) => persisted && setBusy(false);
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const typed = Object.fromEntries(new FormData(form));
    setBusy(true);
    const said = await send({ ...typed, ...fields, act, locale }).catch((): Answer => ({ problem: "offline" }));
    // What is wrong stands under its field. One sentence for the whole form is for everything else.
    const first = form.querySelector<HTMLElement>(`[name=${Object.keys(said.wrong ?? {})[0] ?? "none"}]`);
    first?.focus();
    setAnswer(first ? { wrong: said.wrong! } : said);
    if (said.url) location.assign(said.url);
    else setBusy(false);
  }

  if (answer.done)
    return (
      <div className="stack">
        <p className="notice success" role="status">
          {done[answer.done]}
        </p>
        {after}
      </div>
    );
  return (
    <form className="stack" method="post" onSubmit={(event) => void submit(event)} noValidate={!!children}>
      {busy && <Progress leaving={!children} />}
      {children?.((name) => answer.wrong?.[name] && say(answer.wrong[name][0]!))}
      {answer.problem && (
        <p className="notice danger" role="alert">
          {say(answer.problem)}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={busy || !isReady}>
          {label}
        </button>
      </div>
    </form>
  );
}

interface WithdrawalProps {
  number: string;
  t: { number: string; name: string; email: string; send: string; back: string; read: string };
}
export const Withdrawal = ({ number, t }: WithdrawalProps) => (
  <Go act="withdraw" label={t.send} done={{ back: t.back, read: t.read }}>
    {(wrong) => (
      <>
        <Field label={t.number} wrong={wrong("number")}>
          {(props) => (
            <input className="input" name="number" defaultValue={number} maxLength={40} autoComplete="off" {...props} />
          )}
        </Field>
        <Field label={t.name} wrong={wrong("name")}>
          {(props) => <input className="input" name="name" autoComplete="name" maxLength={100} {...props} />}
        </Field>
        <Field label={t.email} wrong={wrong("email")}>
          {(props) => (
            <input className="input" name="email" type="email" autoComplete="email" maxLength={200} {...props} />
          )}
        </Field>
      </>
    )}
  </Go>
);
```

```tsx title="src/features/selling/To.tsx"
"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../words/client.tsx";
import { localize } from "../../words/locales.ts";

/** A link to a page of selling, in the language of the visitor. */
export const To = ({ path, className, children }: { path: string; className?: string; children: ReactNode }) => (
  <a href={localize(path, useLanguage().locale)} className={className}>
    {children}
  </a>
);
```

```tsx title="src/features/selling/Buy.tsx"
"use client";

import { useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { Go } from "./Go.tsx";
import type { ProductName } from "./products.ts";
import { type Offer, priceOf } from "./selling.ts";

interface Props {
  product: ProductName;
  offers: Offer[];
  /** From a link with ?code=. Without it nobody is asked for one. */
  code: string;
  t: Words["selling"]["buy"];
}

export function Buy({ product, offers, code, t }: Props) {
  const { locale } = useLanguage();
  const [chosen, choose] = useState(offers[0]?.key);
  const offer = offers.find(({ key }) => key === chosen);
  if (!offer) return <p className="empty">{t.closed}</p>;
  return (
    <div className="card stack">
      {offers.length > 1 ? (
        <fieldset className="offers">
          <legend>{t.which}</legend>
          {offers.map((one) => (
            <label className="offer" key={one.key}>
              <input type="radio" name="price" checked={one === offer} onChange={() => choose(one.key)} />
              {priceOf(one, locale)}
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="lead">{priceOf(offer, locale)}</p>
      )}
      <Go act="buy" label={t.send} fields={{ product, price: offer.key }}>
        {() => (
          <>
            {code && (
              <Field label={t.code}>
                {(props) => (
                  <input
                    className="input"
                    name="code"
                    defaultValue={code}
                    maxLength={60}
                    autoComplete="off"
                    {...props}
                  />
                )}
              </Field>
            )}
            {!offer.every && (
              <label className="offer">
                <input type="checkbox" name="gift" />
                {t.gift}
              </label>
            )}
          </>
        )}
      </Go>
      <p className="muted small">{offer.every ? t.monthly : t.once}</p>
    </div>
  );
}
```

```css title="src/features/selling/selling.css"
/* One of several prices. */
.offers {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
}
.offers legend {
  margin-block-end: var(--space-2);
  padding: 0;
  font-weight: 550;
}
.offer {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--measure-control);
}
.offer input {
  flex: none;
  accent-color: var(--color-accent);
}
```

```tsx title="src/features/selling/Purchase.tsx"
"use client";

import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { Go } from "./Go.tsx";
import { dayOf } from "./selling.ts";
import type { Shown } from "./store.server.ts";
import { To } from "./To.tsx";

const COLORS = { open: "", left: "", waiting: "warning", paid: "success", late: "danger", over: "" };

/** One purchase: what it is, how it is, and what somebody can do with it. */
export function Purchase({ one, isOwn, t }: { one: Shown; isOwn: boolean; t: Words["selling"] }) {
  const { locale } = useLanguage();
  const { number, product, state, until, renews } = one;
  return (
    <article className="card stack">
      <h2>{t.products[product].title}</h2>
      <p className="cluster">
        <span className={`badge ${COLORS[state]}`}>{t.states[state]}</span>
        {until && state !== "over" && (
          <span className="muted">
            {renews ? t.renews : t.ends} {dayOf(until, locale)}
          </span>
        )}
      </p>
      {state === "late" && <p>{t.late}</p>}
      <p className="muted small">
        {t.number} {number}
      </p>
      {isOwn && one.canManage && <Go act="manage" label={t.manage} fields={{ number }} />}
      {one.canWithdraw && (
        <p>
          <To path={`/withdraw?number=${number}`}>{t.withdraw.title}</To>
        </p>
      )}
    </article>
  );
}

/** What comes after the payment, and what somebody finds there much later. */
export function Bought({ one, t }: { one: Shown; t: Words["selling"] }) {
  const isPaid = one.state === "paid";
  if (one.state === "over" || one.state === "late")
    return (
      <>
        <h1>{one.state === "over" ? t.bought.ended : t.states.late}</h1>
        <Purchase one={one} isOwn={false} t={t} />
      </>
    );
  const text = isPaid
    ? one.isMine
      ? "mine"
      : one.gift
        ? "gift"
        : "guest"
    : one.state === "waiting"
      ? "waiting"
      : "open";
  return (
    <>
      <h1>{isPaid ? t.bought.title : t.bought.notYet}</h1>
      <p className="lead">{t.bought[text]}</p>
      <Purchase one={one} isOwn={false} t={t} />
      {isPaid && one.isMine && (
        <p>
          <To path="/purchases" className="button">
            {t.mine.title}
          </To>
        </p>
      )}
    </>
  );
}

export const Purchases = ({ all, t }: { all: Shown[]; t: Words["selling"] }) =>
  all.length ? (
    all.map((one) => <Purchase one={one} isOwn t={t} key={one.number} />)
  ) : (
    <p className="empty">{t.mine.none}</p>
  );
```

```ts title="src/features/selling/functions.ts" only="tanstack"
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { readBought, readProduct } from "./page.server.ts";
import { purchasesOf } from "./store.server.ts";

/** For everybody. */
export const productPage = createServerFn()
  .validator(z.object({ product: z.string() }))
  .handler(async ({ data }) => {
    const found = await readProduct(data.product);
    if (!found) throw notFound();
    return found;
  });

/** For whoever knows the number. */
export const boughtPage = createServerFn()
  .validator(z.object({ number: z.string() }))
  .handler(async ({ data }) => {
    const found = await readBought(await getDb(), data.number);
    if (!found) throw notFound();
    return found;
  });

export const myPurchases = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => purchasesOf(await getDb(), context.user.id));
```

```tsx title="src/routes/buy/$product.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { Buy } from "../../features/selling/Buy.tsx";
import { productPage } from "../../features/selling/functions.ts";
import { seo } from "../../lib/seo.ts";
import { fallback, z } from "../../lib/zod.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/buy/$product")({
  validateSearch: z.object({ code: fallback(z.optional(z.string().check(z.maxLength(60))), undefined) }),
  loader: ({ params }) => productPage({ data: { product: params.product } }),
  head: ({ loaderData, matches, match }) =>
    loaderData
      ? seo({
          matches,
          match,
          path: `/buy/${loaderData.product}`,
          ...match.context.words.selling.products[loaderData.product],
        })
      : {},
  component: BuyPage,
});

function BuyPage() {
  const { product, offers } = Route.useLoaderData();
  const t = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.products[product].title}</h1>
      <p className="muted lead">{t.products[product].description}</p>
      <Buy product={product} offers={offers} code={Route.useSearch().code ?? ""} t={t.buy} />
    </div>
  );
}
```

```tsx title="src/routes/bought/$number.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { boughtPage } from "../../features/selling/functions.ts";
import { Bought } from "../../features/selling/Purchase.tsx";
import { unlisted } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** Where Stripe sends somebody after the payment. */
export const Route = createFileRoute("/bought/$number")({
  loader: ({ params }) => boughtPage({ data: { number: params.number } }),
  head: ({ match }) => unlisted(match.context.words.selling.bought.title),
  component: BoughtPage,
});

function BoughtPage() {
  return (
    <div className="page section stack">
      <Bought one={Route.useLoaderData()} t={useWords().selling} />
    </div>
  );
}
```

```tsx title="src/routes/_signed-in/open.$code.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { Go } from "../../features/selling/Go.tsx";
import { To } from "../../features/selling/To.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** For whoever has the link in the mail. Only the button opens it: programs that check mail open every link. */
export const Route = createFileRoute("/_signed-in/open/$code")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.selling.open.title) }] }),
  component: OpenPage,
});

function OpenPage() {
  const { code } = Route.useParams();
  const { open: t, mine } = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="lead">{t.text}</p>
      <Go
        act="open"
        label={t.send}
        fields={{ code }}
        done={{ opened: t.done }}
        after={<To path="/purchases">{mine.title}</To>}
      />
    </div>
  );
}
```

```tsx title="src/routes/_signed-in/purchases.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { myPurchases } from "../../features/selling/functions.ts";
import { Purchases } from "../../features/selling/Purchase.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/purchases")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.selling.mine.title) }] }),
  loader: () => myPurchases(),
  component: PurchasesPage,
});

function PurchasesPage() {
  const t = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.mine.title}</h1>
      <Purchases all={Route.useLoaderData()} t={t} />
    </div>
  );
}
```

```tsx title="src/routes/withdraw.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { Withdrawal } from "../features/selling/Go.tsx";
import { seo } from "../lib/seo.ts";
import { fallback, z } from "../lib/zod.ts";
import { useWords } from "../words/index.ts";

/** The law wants this to be easy to find, and to work without an account. */
export const Route = createFileRoute("/withdraw")({
  validateSearch: z.object({ number: fallback(z.optional(z.string().check(z.maxLength(40))), undefined) }),
  head: ({ matches, match }) => {
    const { title, text: description } = match.context.words.selling.withdraw;
    return seo({ matches, match, path: "/withdraw", title, description });
  },
  component: WithdrawPage,
});

function WithdrawPage() {
  const t = useWords().selling.withdraw;
  return (
    <div className="page section narrow">
      <div className="card stack">
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <Withdrawal number={Route.useSearch().number ?? ""} t={t} />
      </div>
    </div>
  );
}
```

```ts title="src/routes/api/selling.ts"
import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerSelling } from "../../features/selling/answer.server.ts";
import { getDb } from "../../server/db.server.ts";

/** Buying, opening, managing and withdrawing. */
export const Route = createFileRoute("/api/selling")({
  server: {
    handlers: {
      POST: async ({ request }) => answerSelling(request, { db: await getDb(), user: await currentUser(), wake }),
    },
  },
});
```

```ts title="src/routes/api/stripe.ts"
import { createFileRoute } from "@tanstack/react-router";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerStripe } from "../../features/selling/events.server.ts";
import { getDb } from "../../server/db.server.ts";

/** Where Stripe tells us that something happened. */
export const Route = createFileRoute("/api/stripe")({
  server: { handlers: { POST: async ({ request }) => answerStripe(request, { db: await getDb(), wake }) } },
});
```

```tsx title="src/app/[lang]/buy/[product]/page.tsx"
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Buy } from "../../../../features/selling/Buy.tsx";
import { readProduct } from "../../../../features/selling/page.server.ts";
import { isProduct } from "../../../../features/selling/products.ts";
import { seo } from "../../../../lib/seo.ts";
import { getWords } from "../../../../words/index.ts";

type Props = PageProps<"/[lang]/buy/[product]">;

export async function generateMetadata({ params }: Props) {
  const [{ product }, words] = await Promise.all([params, getWords()]);
  return isProduct(product) ? seo({ path: `/buy/${product}`, ...words.selling.products[product] }) : {};
}

export default async function BuyPage({ params, searchParams }: Props) {
  await connection();
  const [{ product: name }, { code }, words] = await Promise.all([params, searchParams, getWords()]);
  const found = await readProduct(name);
  if (!found) notFound();
  const { products, buy } = words.selling;
  return (
    <div className="page section stack">
      <h1>{products[found.product].title}</h1>
      <p className="muted lead">{products[found.product].description}</p>
      <Buy {...found} code={typeof code === "string" ? code.slice(0, 60) : ""} t={buy} />
    </div>
  );
}
```

```tsx title="src/app/[lang]/bought/[number]/page.tsx"
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { readBought } from "../../../../features/selling/page.server.ts";
import { Bought } from "../../../../features/selling/Purchase.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.bought.title);

/** Where Stripe sends somebody after the payment. */
export default async function BoughtPage({ params }: PageProps<"/[lang]/bought/[number]">) {
  await connection();
  const [{ number }, words, db] = await Promise.all([params, getWords(), getDb()]);
  const one = await readBought(db, number);
  if (!one) notFound();
  return (
    <div className="page section stack">
      <Bought one={one} t={words.selling} />
    </div>
  );
}
```

```tsx title="src/app/[lang]/open/[code]/page.tsx"
import { visitor } from "../../../../features/account/page.server.ts";
import { Go } from "../../../../features/selling/Go.tsx";
import { To } from "../../../../features/selling/To.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.open.title);

/** For whoever has the link in the mail. Only the button opens it: programs that check mail open every link. */
export default async function OpenPage({ params }: PageProps<"/[lang]/open/[code]">) {
  const { code } = await params;
  await visitor(`/open/${encodeURIComponent(code)}`);
  const { open: t, mine } = (await getWords()).selling;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="lead">{t.text}</p>
      <Go
        act="open"
        label={t.send}
        fields={{ code }}
        done={{ opened: t.done }}
        after={<To path="/purchases">{mine.title}</To>}
      />
    </div>
  );
}
```

```tsx title="src/app/[lang]/purchases/page.tsx"
import { visitor } from "../../../features/account/page.server.ts";
import { Purchases } from "../../../features/selling/Purchase.tsx";
import { purchasesOf } from "../../../features/selling/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.mine.title);

export default async function PurchasesPage() {
  const [user, words, db] = await Promise.all([visitor("/purchases"), getWords(), getDb()]);
  const t = words.selling;
  return (
    <div className="page section stack">
      <h1>{t.mine.title}</h1>
      <Purchases all={await purchasesOf(db, user.id)} t={t} />
    </div>
  );
}
```

```tsx title="src/app/[lang]/withdraw/page.tsx"
import { connection } from "next/server";
import { Withdrawal } from "../../../features/selling/Go.tsx";
import { seo } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, text: description } = (await getWords()).selling.withdraw;
  return seo({ path: "/withdraw", title, description });
}

/** The law wants this to be easy to find, and to work without an account. */
export default async function WithdrawPage({ searchParams }: PageProps<"/[lang]/withdraw">) {
  await connection();
  const [{ number }, words] = await Promise.all([searchParams, getWords()]);
  const t = words.selling.withdraw;
  return (
    <div className="page section narrow">
      <div className="card stack">
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <Withdrawal number={typeof number === "string" ? number.slice(0, 40) : ""} t={t} />
      </div>
    </div>
  );
}
```

```ts title="src/app/api/selling/route.ts"
import { getUser } from "../../../features/account/user.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { answerSelling } from "../../../features/selling/answer.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Buying, opening, managing and withdrawing. */
export const POST = async (request: Request) =>
  answerSelling(request, { db: await getDb(), user: await getUser(), wake });
```

```ts title="src/app/api/stripe/route.ts"
import { wake } from "../../../features/jobs/wake.server.ts";
import { answerStripe } from "../../../features/selling/events.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Where Stripe tells us that something happened. */
export const POST = async (request: Request) => answerStripe(request, { db: await getDb(), wake });
```

```ts title="src/words/selling.en.ts"
// Buying something, what somebody has bought, and withdrawing.
export const selling = {
  /** One for each product in features/selling/products.ts. The mails and the pages use them, not the checkout. */
  products: {
    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },
  },
  buy: {
    which: "How do you want to pay?",
    gift: "It's a gift. I'll get a link to pass on.",
    code: "Discount code, taken off on the next page",
    send: "Continue to payment",
    once: "You pay once, on the page of Stripe. We never see your card.",
    monthly: "It renews by itself until you cancel. You can do that at any time under Your purchases.",
    closed: "This isn't for sale at the moment.",
  },
  bought: {
    title: "Thank you",
    notYet: "Not paid yet",
    ended: "This purchase has ended",
    mine: "It's yours, and you can start right away.",
    guest: "We've sent you a mail with a link. Open it to use what you bought.",
    gift: "We've sent you a mail with a link. Pass it on to whoever gets the gift.",
    waiting:
      "The money isn't here yet. A bank can take a few days, and a voucher waits until you've paid it. We'll write to you as soon as it's here.",
    open: "Nothing has arrived here yet. If you have just paid, load this page again in a minute.",
  },
  open: {
    title: "This is yours",
    text: "Put it into your account. The link works once.",
    send: "Put it into my account",
    done: "Done. It's in your account now.",
  },
  mine: { title: "Your purchases", none: "You haven't bought anything yet." },
  states: {
    open: "Not paid",
    left: "Not paid",
    waiting: "On its way",
    paid: "Paid",
    late: "Payment failed",
    over: "Over",
  },
  renews: "Renews on",
  ends: "Ends on",
  late: "Your last payment didn't go through. Choose another card, or this ends in a few days.",
  number: "Number:",
  manage: "Cancel, change the card, invoices",
  withdraw: {
    title: "Withdraw from the contract",
    text: "You can withdraw within 14 days, without a reason. You'll get a confirmation by mail right away.",
    number: "Number of the purchase, from our mail",
    name: "Your name",
    email: "Email for the confirmation",
    send: "Confirm withdrawal",
    back: "You have withdrawn. Your money is on its way back, and a confirmation is on its way to you.",
    read: "We've got your withdrawal, and a confirmation is on its way to you. We'll look at it and write to you.",
  },
};

export const sellingProblems = {
  bought: "You have this already. Look under Your purchases.",
  notForSale: "This isn't for sale any more.",
  badCode: "This code doesn't work for this, or not any more. Check it, or leave the field empty.",
  opened: "Somebody has used this link already, or it isn't complete.",
  notPayer:
    "The card and the invoices belong to whoever paid. Sign in with the email address from the payment, or write to us.",
  number: "The number has twelve letters and digits, like K7QX-M2PD-9FRT.",
};
```

```ts title="src/words/selling.hu.ts"
// Vásárlás, a megvett dolgok és az elállás.
import type { selling as en } from "./selling.en.ts";

export const selling: typeof en = {
  products: {
    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },
  },
  buy: {
    which: "Hogyan szeretnél fizetni?",
    gift: "Ajándékba veszem. Kapok egy linket, amit továbbadhatok.",
    code: "Kedvezménykód, a következő oldalon vonjuk le",
    send: "Tovább a fizetéshez",
    once: "Egyszer fizetsz, a Stripe oldalán. A kártyád adatait mi nem látjuk.",
    monthly: "Magától megújul, amíg le nem mondod. Ezt bármikor megteheted a Vásárlásaid oldalon.",
    closed: "Ez most nem kapható.",
  },
  bought: {
    title: "Köszönjük!",
    notYet: "Még nincs kifizetve",
    ended: "Ez a vásárlás lezárult",
    mine: "A tiéd, már használhatod is.",
    guest: "Küldtünk egy e-mailt egy linkkel. Nyisd meg, és használhatod, amit vettél.",
    gift: "Küldtünk egy e-mailt egy linkkel. Add tovább annak, akinek az ajándékot szánod.",
    waiting:
      "A pénz még nincs itt. A banknál ez pár nap is lehet, a befizetési kód pedig addig vár, amíg be nem fizeted. Írunk, amint megjött.",
    open: "Még nem érkezett meg a fizetés. Ha most fizettél, egy perc múlva töltsd be újra az oldalt.",
  },
  open: {
    title: "Ez a tiéd",
    text: "Tedd be a fiókodba. A link egyszer használható.",
    send: "Beteszem a fiókomba",
    done: "Kész, már a fiókodban van.",
  },
  mine: { title: "Vásárlásaid", none: "Még nem vettél semmit." },
  states: {
    open: "Nincs kifizetve",
    left: "Nincs kifizetve",
    waiting: "Úton van",
    paid: "Kifizetve",
    late: "Sikertelen fizetés",
    over: "Lejárt",
  },
  renews: "Megújul:",
  ends: "Eddig tart:",
  late: "Az utolsó fizetésed nem sikerült. Adj meg másik kártyát, különben pár nap múlva megszűnik.",
  number: "Azonosító:",
  manage: "Lemondás, kártyacsere, számlák",
  withdraw: {
    title: "Elállás a szerződéstől",
    text: "14 napon belül indoklás nélkül elállhatsz. A visszaigazolást azonnal küldjük e-mailben.",
    number: "A vásárlás azonosítója a levelünkből",
    name: "Neved",
    email: "Erre az e-mail-címre küldjük a visszaigazolást",
    send: "Elállás megerősítése",
    back: "Elálltál a szerződéstől. A pénzed már úton van vissza hozzád, a visszaigazolást pedig e-mailben küldjük.",
    read: "Megkaptuk az elállásodat, a visszaigazolást e-mailben küldjük. Megnézzük, és írunk neked.",
  },
};

export const sellingProblems = {
  bought: "Ez már megvan neked. Nézd meg a Vásárlásaid oldalon.",
  notForSale: "Ez már nem kapható.",
  badCode: "Ez a kód erre nem érvényes, vagy már lejárt. Nézd meg újra, vagy hagyd üresen a mezőt.",
  opened: "Ezt a linket már felhasználta valaki, vagy hiányos.",
  notPayer:
    "A kártyát és a számlákat csak az kezelheti, aki fizetett. Lépj be azzal az e-mail-címmel, amellyel a fizetés történt, vagy írj nekünk.",
  number: "Az azonosító tizenkét betűből és számjegyből áll, például K7QX-M2PD-9FRT.",
};
```

```ts title="src/words/selling-mails.ts"
// The mails about a purchase. Anybody can type any address into the form for withdrawing, so a mail about a number that
// we don't know says nothing that somebody typed.
import { selling as en } from "./selling.en.ts";
import { selling as hu } from "./selling.hu.ts"; // hungarian

interface Bought {
  title: string;
  number: string;
  /** For whoever bought without an account, or as a gift. */
  open: string | null;
  gift: boolean;
  withdraw: string;
  days: number;
}
interface Withdrawn {
  number: string;
  time: string;
  byItself: boolean;
  /** Undefined: we don't know the number. */
  title: string | undefined;
  name: string;
}
const titles = (products: Record<string, { title: string }>): Record<string, string> =>
  Object.fromEntries(Object.entries(products).map(([name, { title }]) => [name, title]));
const lines = (...parts: (string | null | false | undefined)[]) => parts.filter((part) => !!part).join("\n\n");

const english = {
  titles: titles(en.products),
  bought: ({ title, number, open, gift, withdraw, days }: Bought) => ({
    subject: `Thank you: ${title}`,
    text: lines(
      `We've got your payment. You bought: ${title}\nNumber: ${number}`,
      open && (gift ? `Pass this link on to whoever gets it:\n${open}` : `Put it into your account:\n${open}`),
      `Changed your mind? You can withdraw within ${days} days, without a reason:\n${withdraw}`,
      "The receipt comes from Stripe.",
    ),
  }),
  withdrawn: ({ number, time, byItself, title, name }: Withdrawn) => ({
    subject: `Your withdrawal: ${number}`,
    text: lines(
      `This confirms that we received a withdrawal from the contract with the number ${number} on ${time}.`,
      title && `${title}\n${name}`.trim(),
      byItself
        ? "The money goes back the way you paid. Most banks need five to ten days."
        : "We'll look at it and write to you.",
    ),
  }),
};

export const sellingMails = {
  en: english,
  // hungarian:start
  hu: {
    titles: titles(hu.products),
    bought: ({ title, number, open, gift, withdraw, days }) => ({
      subject: `Köszönjük: ${title}`,
      text: lines(
        `Megérkezett a fizetésed. Ezt vetted: ${title}\nAzonosító: ${number}`,
        open &&
          (gift ? `Ezt a linket add tovább annak, akinek szánod:\n${open}` : `Itt teheted be a fiókodba:\n${open}`),
        `Meggondoltad magad? ${days} napon belül indoklás nélkül elállhatsz a szerződéstől:\n${withdraw}`,
        "A bizonylatot a Stripe küldi.",
      ),
    }),
    withdrawn: ({ number, time, byItself, title, name }) => ({
      subject: `Elállás: ${number}`,
      text: lines(
        `Visszaigazoljuk, hogy megkaptuk az elállásodat a ${number} azonosítójú szerződéstől. Időpont: ${time}.`,
        title && `${title}\n${name}`.trim(),
        byItself
          ? "A pénzt ugyanoda küldjük vissza, ahonnan fizettél. A legtöbb banknál ez öt–tíz nap."
          : "Megnézzük, és írunk neked.",
      ),
    }),
  } satisfies typeof english,
  // hungarian:end
};
```

In the chat and the agents a plan raises the limits in `src/features/usage/limits.ts`, and nothing there reads credits of the kind `answer`. So these are only for the other templates:

```ts into="src/features/selling/products.ts" after='    gives: ["plan:pro"],' when="!src/features/usage/limits.ts"
    credits: { answer: 500 },
```

```ts into="src/features/selling/products.ts" before="} as const satisfies Record<string, Product>;" when="!src/features/usage/limits.ts"
  answers: { prices: ["answers"], credits: { answer: 500 } },
```

```ts into="src/words/selling.en.ts" after='    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },' when="!src/features/usage/limits.ts"
    pro: { title: "Pro", description: "Everything, and 500 answers every month." },
    answers: { title: "500 answers", description: "For the months when you need more. They don't run out." },
```

```ts into="src/words/selling.en.ts" after='    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },' when="src/features/usage/limits.ts"
    pro: { title: "Pro", description: "Five times as much as without a plan." },
```

```ts into="src/words/selling.hu.ts" after='    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },' when="!src/features/usage/limits.ts"
    pro: { title: "Pro", description: "Minden funkció, és havonta 500 válasz." },
    answers: { title: "500 válasz", description: "Azokra a hónapokra, amikor több kell. Nem jár le." },
```

```ts into="src/words/selling.hu.ts" after='    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },' when="src/features/usage/limits.ts"
    pro: { title: "Pro", description: "Ötször annyi, mint előfizetés nélkül." },
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { selling, sellingProblems } from "./selling.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  selling,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...sellingProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { selling, sellingProblems } from "./selling.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  selling,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...sellingProblems,
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/selling/selling.css";
```

```tsx into="src/routes/__root.tsx" after='import { getUser } from "../features/account/functions.ts";'
import { To } from "../features/selling/To.tsx";
```

```tsx into="src/routes/__root.tsx" after="          <p>{words.footer}</p>"
          <p>
            <To path="/withdraw">{words.selling.withdraw.title}</To>
          </p>
```

```tsx into="src/app/[lang]/layout.tsx" after='import { Header } from "../../features/account/Header.tsx";'
import { To } from "../../features/selling/To.tsx";
```

```tsx into="src/app/[lang]/layout.tsx" after="            <p>{words.footer}</p>"
            <p>
              <To path="/withdraw">{words.selling.withdraw.title}</To>
            </p>
```

```tsx into="src/routes/_signed-in/account.tsx" after='import { connected, ownPassword } from "../../features/account/functions.ts";'
import { To } from "../../features/selling/To.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" before="      <DeleteAccount"
      <p>
        <To path="/purchases">{words.selling.mine.title}</To>
      </p>
```

```tsx into="src/app/[lang]/account/page.tsx" after='import { ownPassword } from "../../../features/account/user.server.ts";'
import { To } from "../../../features/selling/To.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" before="      <DeleteAccount"
      <p>
        <To path="/purchases">{words.selling.mine.title}</To>
      </p>
```

```ts into="src/routes/sitemap[.]xml.ts" only="tanstack" after='sitemap(["/"'
, "/buy/course", "/buy/pro", "/buy/answers", "/withdraw"
```

```ts into="src/app/sitemap.ts" only="nextjs" after='const pages = ["/"'
, "/buy/course", "/buy/pro", "/buy/answers", "/withdraw"
```

```json into="package.json"
{
  "config": {
    "pages": ["/buy/pro", "/withdraw", "/hu/buy/pro", "/hu/withdraw"]
  }
}
```

```ts title="src/features/selling/selling.test.ts"
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { and, eq, sql } from "drizzle-orm";
import { stripeStandIn } from "../../../scripts/stripe.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { give, has, left, me, spend } from "../access/store.server.ts";
import { access, credits } from "../access/tables.server.ts";
import { user } from "../account/tables.server.ts";
import { forget } from "../jobs/http.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { webhooks } from "../webhooks/tables.server.ts";
import { answerSelling } from "./answer.server.ts";
import { answerStripe, missed, selling } from "./events.server.ts";
import * as work from "./jobs.server.ts";
import { oldEvents } from "./keep.server.ts";
import { readProduct } from "./page.server.ts";
import { checkout, products } from "./products.ts";
import { Act, monthOf, Number12, priceOf } from "./selling.ts";
import { buy, look, manage, open, purchaseOf, purchasesOf, stop, withdraw } from "./store.server.ts";
import { caughtUp, purchases, withdrawals } from "./tables.server.ts";
import { accessWithoutMoney, paidWithoutAccess, unanswered } from "./watches.server.ts";

const DAY = 86_400;
const secret = "whsec_test";
let db: Db;
const app = Bun.serve({ port: 0, fetch: (request) => answerStripe(request, { db, wake: () => {} }) });
const bank = stripeStandIn({ site: app.url.origin, secret });
Object.assign(process.env, {
  STRIPE_KEY: "rk_test",
  STRIPE_URL: bank.url,
  STRIPE_WEBHOOK_SECRET: secret,
  SELLING_TO: "staff@example.com",
});

// Products of its own, so that these tests still say something when you sell other things.
const yours = { ...products };
const swap = (some: object) => {
  for (const name of Object.keys(products)) Reflect.deleteProperty(products, name);
  Object.assign(products, some);
};
beforeAll(async () => {
  swap({
    course: { prices: ["course"], gives: ["course:first"] },
    pro: { prices: ["pro_monthly", "pro_yearly"], gives: ["plan:pro"], credits: { answer: 500 }, only: "plan" },
    answers: { prices: ["answers"], credits: { answer: 500 } },
  });
  db = await openPglite("memory");
});
afterAll(async () => {
  swap(yours);
  await bank.stop();
  await app.stop(true);
});
const ada = { id: "ada", email: "ada@example.com" };
beforeEach(async () => {
  for (const table of [purchases, withdrawals, caughtUp, access, credits, jobs, webhooks, limits, user])
    await db.delete(table);
  bank.hooks.before = () => undefined;
  await db.insert(user).values({ ...ada, name: "Ada" });
  bank.events.length = 0;
  bank.calls.length = 0;
  bank.refused.clear();
});

const mails = async () =>
  (await db.select({ data: jobs.data }).from(jobs).where(eq(jobs.kind, "mail"))).map(
    ({ data }) => data as { to: string; subject: string; text: string },
  );
const alarms = () => db.$count(jobs, eq(jobs.kind, "tell"));
/** Does what the clock does, without sending mails. */
const run = () => runJobs(db, work);
const wants = (product: string, price: string, gift = false) => ({
  product,
  price,
  locale: "en" as const,
  ...(gift && { gift: "on" as const }),
});
const sessionAt = (url: string) => bank.sessions.get(url.split("/").at(-1)!)!;
interface How {
  buyer?: typeof ada | null;
  gift?: boolean;
}
async function bought(product: string, price: string, { buyer = ada, gift = false }: How = {}) {
  const session = sessionAt(await buy(db, buyer, wants(product, price, gift)));
  await bank.pay(session);
  await run();
  const number = session.client_reference_id;
  const subscription = bank.subscriptions.get(session.subscription ?? "")!;
  return { number, session, subscription, payment: bank.payments.get(session.payment_intent ?? "")! };
}
const may = (what: string, id = "ada") => has(db, me(id), what);
const answersOf = (id = "ada") => left(db, `user:${id}`, "answer");

test("something paid once gives its right and one mail, however often the event comes", async () => {
  const { number, session } = await bought("course", "course");
  expect(await may("course:first")).toBe(true);
  for (let i = 0; i < 3; i++) await bank.send("checkout.session.completed", session);
  await run();
  await look(db, number);
  expect(await mails()).toMatchObject([{ to: ada.email, subject: "Thank you: The course" }]);
  expect(await purchasesOf(db, "ada")).toMatchObject([
    { number, state: "paid", until: null, canManage: false, canWithdraw: true },
  ]);
  await expect(buy(db, ada, wants("course", "course"))).rejects.toThrow("bought");
});

test.each([
  ["a debit that the bank works on", "processing"],
  ["a voucher that they pay at a cash machine", "requires_action"],
])("nothing is given before the money is there, and that can take days: %s", async (_, status) => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  await look(db, session.client_reference_id);
  expect([await may("course:first"), (await mails()).length]).toEqual([false, 0]);
  await bank.pay(session);
  session.payment_status = "unpaid";
  const payment = bank.payments.get(session.payment_intent!)!;
  const charge = payment.latest_charge;
  Object.assign(payment, { status, latest_charge: null });
  await run();
  expect(await purchaseOf(db, session.client_reference_id)).toMatchObject({ state: "waiting" });
  expect(await may("course:first")).toBe(false);
  await expect(buy(db, ada, wants("course", "course"))).rejects.toThrow("bought");
  session.payment_status = "paid";
  Object.assign(payment, { status: "succeeded", latest_charge: charge });
  await bank.send("checkout.session.async_payment_succeeded", session);
  await run();
  expect([await may("course:first"), (await mails()).length]).toEqual([true, 1]);
});

test("a debit that fails in the end leaves nothing", async () => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  await bank.pay(session);
  session.payment_status = "unpaid";
  bank.payments.get(session.payment_intent!)!.status = "requires_payment_method";
  await run();
  expect([await purchaseOf(db, session.client_reference_id), await may("course:first")]).toEqual([null, false]);
});

test("somebody has one checkout for the same thing, also in two tabs", async () => {
  const first = await buy(db, ada, wants("pro", "pro_monthly"));
  expect(await buy(db, ada, wants("pro", "pro_monthly"))).toBe(first);
  const second = await buy(db, ada, wants("pro", "pro_yearly"));
  expect([sessionAt(first).status, sessionAt(second).status]).toEqual(["expired", "open"]);
  const both = await Promise.allSettled([
    buy(db, ada, wants("course", "course")),
    buy(db, ada, wants("course", "course")),
  ]);
  expect(both.some(({ status }) => status === "fulfilled")).toBe(true);
  const isOpen = [...bank.sessions.values()].filter(
    ({ status, fields }) => status === "open" && fields["line_items[0][price]"] === "price_course",
  );
  expect(isOpen.length).toBeLessThanOrEqual(3);
});

/** Once, when the old checkout is about to be closed. */
const whenClosing = (does: () => unknown) => {
  bank.hooks.before = (call) => {
    if (!call.endsWith("/expire")) return undefined;
    bank.hooks.before = () => undefined;
    return does();
  };
};
const openFor = (key: string) =>
  [...bank.sessions.values()].filter((one) => one.status === "open" && one.fields["line_items[0][price]"] === key);

test("whoever pays in one tab while the other one begins has paid once", async () => {
  const session = sessionAt(await buy(db, ada, wants("pro", "pro_monthly")));
  whenClosing(() => bank.pay(session));
  const before = openFor("price_pro_yearly").length;
  await expect(buy(db, ada, wants("pro", "pro_yearly"))).rejects.toThrow("bought");
  expect(openFor("price_pro_yearly")).toHaveLength(before);
  expect(await may("plan:pro")).toBe(true);
  expect(await db.$count(purchases)).toBe(1);
});

test("a payment that arrives between the question and the new checkout counts", async () => {
  await buy(db, ada, wants("pro", "pro_monthly"));
  // The last moment before the new row: the other tab has paid.
  let isPaid = false;
  const racing = new Proxy(db, {
    get(target, key) {
      if (key === "insert" && !isPaid) {
        isPaid = true;
        void target.update(purchases).set({ state: "paid" }).execute();
      }
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function" ? (value.bind(target) as unknown) : value;
    },
  });
  await expect(buy(racing, ada, wants("pro", "pro_yearly"))).rejects.toThrow("bought");
  expect((await db.select().from(purchases)).map(({ state }) => state)).toEqual(["paid"]);
});

test("a checkout that can't be closed stays the only one", async () => {
  const first = await buy(db, ada, wants("pro", "pro_monthly"));
  whenClosing(() => 500);
  await expect(buy(db, ada, wants("pro", "pro_yearly"))).rejects.toThrow("500");
  expect(await buy(db, ada, wants("pro", "pro_monthly"))).toBe(first);
  const second = await buy(db, ada, wants("pro", "pro_yearly"));
  expect([sessionAt(first).status, sessionAt(second).status]).toEqual(["expired", "open"]);
});

test("whoever pays at the checkout they left still gets it", async () => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  await db.update(purchases).set({ state: "left", session: null });
  await bank.pay(session);
  await run();
  expect(await may("course:first")).toBe(true);
});

test("a plan goes on while it is paid, and three days more", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const [period] = subscription.items.data;
  const end = async () =>
    (await db.select({ ends: access.ends }).from(access).where(eq(access.what, "plan:pro"))).at(-1)!.ends!;
  expect((await end()).getTime() / 1000).toBe(period!.current_period_end + 3 * DAY);
  expect(await answersOf()).toBe(500);
  expect(await purchasesOf(db, "ada")).toMatchObject([{ state: "paid", renews: true, canManage: true }]);
  // Cancelled for the end of the month: until then it stays, and not a day longer.
  subscription.cancel_at = period!.current_period_end;
  await bank.send("customer.subscription.updated", subscription);
  await run();
  expect((await end()).getTime() / 1000).toBe(period!.current_period_end);
  expect(await purchaseOf(db, number)).toMatchObject({ state: "paid", renews: false });
  // The same, said in the older way.
  Object.assign(subscription, { cancel_at: null, cancel_at_period_end: true });
  await look(db, number);
  expect(await purchaseOf(db, number)).toMatchObject({ state: "paid", renews: false });
  subscription.status = "canceled";
  await bank.send("customer.subscription.deleted", subscription);
  await run();
  expect([await may("plan:pro"), await answersOf()]).toEqual([false, 0]);
  expect(await purchaseOf(db, number)).toMatchObject({ state: "over", canManage: false, canWithdraw: false });
});

test("a failed card gives no new month, and nobody gets a second plan because of it", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const [period] = subscription.items.data;
  const move = (days: number) => {
    period!.current_period_start -= days * DAY;
    period!.current_period_end -= days * DAY;
  };
  // Two days into a month that isn't paid.
  Object.assign(period!, {
    current_period_start: period!.current_period_end,
    current_period_end: period!.current_period_end + 30 * DAY,
  });
  move(32);
  subscription.status = "past_due";
  await db.update(purchases).set({ until: new Date(period!.current_period_start * 1000) });
  await look(db, number);
  expect([await may("plan:pro"), (await purchaseOf(db, number))!.state]).toEqual([true, "late"]);
  expect(await db.$count(credits)).toBe(1);
  await expect(buy(db, ada, wants("pro", "pro_yearly"))).rejects.toThrow("bought");
  // Four days: over. And another month that begins without money gives no days either.
  move(2);
  await db.update(purchases).set({ until: new Date(period!.current_period_start * 1000) });
  await look(db, number);
  expect(await may("plan:pro")).toBe(false);
  move(-30);
  await look(db, number);
  expect(await may("plan:pro")).toBe(false);
  subscription.status = "active";
  await look(db, number);
  expect([await may("plan:pro"), await answersOf()]).toEqual([true, 500]);
});

test("Stripe calls a new month active for an hour before it tries the card, and a failed card takes its credits back", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const [period] = subscription.items.data;
  Object.assign(period!, {
    current_period_start: period!.current_period_start - 31 * DAY,
    current_period_end: period!.current_period_end - 31 * DAY,
  });
  await look(db, number);
  bank.renew(subscription);
  await look(db, number);
  expect(await answersOf()).toBe(500);
  await spend(db, crypto.randomUUID(), "user:ada", "answer", 100, null);
  subscription.status = "past_due";
  await look(db, number);
  expect([await may("plan:pro"), await answersOf()]).toEqual([true, 0]);
  // The second try works, and what was used stays used.
  subscription.status = "active";
  await look(db, number);
  expect(await answersOf()).toBe(400);
});

test("a yearly plan has the credits of one month in every minute, also when the month turns", async () => {
  await bought("pro", "pro_yearly");
  const rows = await db.select().from(credits);
  const turn = Math.min(...rows.map(({ ends }) => Number(ends)));
  for (let minute = -90; minute <= 90; minute++) {
    const at = turn + minute * 60_000;
    const valid = rows.filter(({ starts, ends }) => Number(starts) <= at && at < Number(ends));
    expect([minute, valid.reduce((sum, { amount }) => sum + amount, 0)]).toEqual([minute, 500]);
  }
  expect(await answersOf()).toBe(500);
});

test("a new month brings new credits, what was left is gone, and asking again adds nothing", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  await spend(db, crypto.randomUUID(), "user:ada", "answer", 100, null);
  await look(db, number);
  expect(await answersOf()).toBe(400);
  const [period] = subscription.items.data;
  period!.current_period_start -= 2 * DAY;
  period!.current_period_end += 28 * DAY;
  await look(db, number);
  expect(await answersOf()).toBe(500);
});

test("the clock asks by itself when a month is over, without any event", async () => {
  const { number } = await bought("pro", "pro_yearly");
  const row = async () => (await db.select().from(purchases).where(eq(purchases.number, number)))[0]!;
  // A year is paid, and its credits come every month.
  expect(Number((await row()).askAt) - Date.now()).toBeLessThan(32 * DAY * 1000);
  await db.update(purchases).set({ askAt: sql`now() - interval '1 minute'` });
  bank.calls.length = 0;
  await selling(db, async () => {});
  await run();
  expect(bank.calls.some((call) => call.startsWith("GET subscriptions/"))).toBe(true);
  expect((await row()).askAt).not.toBeNull();
  // Also when the job comes to nothing: tomorrow the clock asks again.
  await db.update(purchases).set({ askAt: sql`now() - interval '1 minute'` });
  await selling(db, async () => {});
  await db.delete(jobs);
  expect(Number((await row()).askAt)).toBeGreaterThan(Date.now());
});

test("a late answer to an old question changes nothing", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const before = subscription.status;
  const slow = Promise.withResolvers<void>();
  const real = globalThis.fetch;
  const fetches = spyOn(globalThis, "fetch").mockImplementationOnce((async (...input: Parameters<typeof fetch>) => {
    const answer = await (await real(...input)).text();
    await slow.promise;
    return new Response(answer);
  }) as typeof fetch);
  const old = look(db, number); // hears "active"
  await Bun.sleep(50);
  subscription.status = "canceled";
  await look(db, number);
  slow.resolve();
  await old;
  fetches.mockRestore();
  expect([before, await may("plan:pro"), (await purchaseOf(db, number))!.state]).toEqual(["active", false, "over"]);
});

test("money back ends what it paid for and nothing else", async () => {
  await give(db, "staff:sorry", "user:ada", { access: ["course:first"] });
  const { number, payment } = await bought("course", "course");
  await bank.refund(payment);
  await run();
  expect((await purchaseOf(db, number))!.state).toBe("over");
  expect(await may("course:first")).toBe(true);
  const [row] = await db
    .select()
    .from(access)
    .where(eq(access.source, `bought:${number}`));
  expect([row!.why, Number(row!.ends)]).toEqual(["refunded", Number(row!.starts)]);
});

test("when a bank takes money back access ends and somebody hears of it, and winning brings it back", async () => {
  const { number, payment } = await bought("course", "course");
  await bank.dispute(payment, "warning_needs_response");
  await run();
  expect([await may("course:first"), await alarms()]).toEqual([true, 1]); // only a question so far
  bank.disputes.length = 0;
  await bank.dispute(payment);
  await run();
  expect(await may("course:first")).toBe(false);
  // Until then they had it, and that stays true.
  const [row] = await db.select().from(access);
  expect(Number(row!.ends)).toBeGreaterThan(Number(row!.starts));
  bank.disputes[0]!.status = "won";
  await look(db, number);
  expect(await may("course:first")).toBe(true);
});

test("a bank that is faster than we are leaves the purchase, and winning gives it", async () => {
  const session = sessionAt(await buy(db, null, wants("course", "course")));
  await bank.pay(session);
  const payment = bank.payments.get(session.payment_intent!)!;
  await bank.dispute(payment);
  await run();
  const number = session.client_reference_id;
  expect(await purchaseOf(db, number)).toMatchObject({ state: "over", canWithdraw: false });
  expect([await db.$count(access), (await mails()).length]).toEqual([0, 0]);
  bank.disputes.at(-1)!.status = "won";
  await bank.send("charge.dispute.closed", { id: "du_1", payment_intent: payment.id, metadata: {} });
  await run();
  expect(await purchaseOf(db, number)).toMatchObject({ state: "paid" });
  expect((await mails())[0]!.text).toContain("/open/");
});

const withCode = (code: string, price = "course", product = "course") => ({ ...wants(product, price), code });

test("a code goes with the checkout, however it is typed, and a wrong one is said before the payment", async () => {
  for (const wrong of ["NOPE", "constructor"]) await expect(buy(db, ada, withCode(wrong))).rejects.toThrow("badCode");
  expect(await db.$count(purchases)).toBe(0);
  expect(sessionAt(await buy(db, ada, withCode(" welcome "))).discounts).toEqual([{ promotion_code: "promo_WELCOME" }]);
  expect(sessionAt(await buy(db, null, withCode(""))).discounts).toEqual([]);
});

test("whoever comes back with a code doesn't land in the checkout without it", async () => {
  const before = await buy(db, ada, wants("course", "course"));
  const after = await buy(db, ada, withCode("WELCOME"));
  expect([sessionAt(before).status, sessionAt(after).status]).toEqual(["expired", "open"]);
  expect(await buy(db, ada, withCode("welcome"))).toBe(after);
});

test("a code that Stripe doesn't take from this buyer is said, and without it they can buy", async () => {
  bank.refused.add("promo_WELCOME");
  await expect(buy(db, ada, withCode("WELCOME"))).rejects.toThrow("badCode");
  await bank.pay(sessionAt(await buy(db, ada, wants("course", "course"))));
  await run();
  expect(await may("course:first")).toBe(true);
});

test("with a code for everything nothing is paid, it works all the same, and nothing goes back", async () => {
  for (const [product, price, right] of [
    ["course", "course", "course:first"],
    ["pro", "pro_monthly", "plan:pro"],
  ] as const) {
    const session = sessionAt(await buy(db, ada, withCode("FREE", price, product)));
    await bank.pay(session);
    await run();
    const number = session.client_reference_id;
    expect([session.payment_status, session.payment_intent, await may(right)]).toEqual([
      "no_payment_required",
      null,
      true,
    ]);
    await withdraw(db, { act: "withdraw", number, name: "Ada", email: ada.email, locale: "en" });
    await run();
    expect([await may(right), (await purchaseOf(db, number))?.state]).toEqual([false, "over"]);
  }
  expect(bank.calls).not.toContain("POST refunds");
});

test("the field on Stripe's page and a code from a link exclude each other", async () => {
  checkout.allow_promotion_codes = "true";
  try {
    expect(sessionAt(await buy(db, null, wants("course", "course"))).fields.allow_promotion_codes).toBe("true");
    expect(sessionAt(await buy(db, null, withCode("WELCOME"))).discounts).toHaveLength(1);
  } finally {
    delete checkout.allow_promotion_codes;
  }
});

test("a guest gets a link that works once, for one account", async () => {
  const { number } = await bought("pro", "pro_monthly", { buyer: null });
  expect(await purchaseOf(db, number)).toMatchObject({ state: "paid", isMine: false });
  const [mail] = await mails();
  expect(mail).toMatchObject({ to: "buyer@example.com" });
  const code = /\/open\/([\w-]+)/.exec(mail!.text)![1]!;
  await open(db, "ada", code);
  await expect(open(db, "ben", code)).rejects.toThrow("opened");
  await look(db, number);
  expect([await may("plan:pro"), await answersOf(), await may("plan:pro", "ben")]).toEqual([true, 500, false]);
  expect(await purchasesOf(db, "ada")).toMatchObject([{ number, canManage: true }]);
  const dump = JSON.stringify([await db.select().from(purchases), await db.select().from(access)]);
  expect(dump).not.toContain(code);
});

test("whoever opened a link may use it, and the card of the guest stays out of reach", async () => {
  await db.insert(user).values({ id: "ben", name: "Ben", email: "buyer@example.com" });
  const opened = async (by: string) => {
    const { number, session } = await bought("pro", "pro_monthly", { buyer: null });
    const code = /\/open\/([\w-]+)/.exec((await mails()).find(({ text }) => text.includes(number))!.text)![1]!;
    await open(db, by, code);
    return { number, customer: session.customer! };
  };
  const mine = await opened("ada");
  expect(await may("plan:pro")).toBe(true);
  await expect(manage(db, "ada", mine.number, "en")).rejects.toThrow("notPayer");
  // The next thing that Ada buys isn't paid with that card either.
  expect(sessionAt(await buy(db, ada, wants("course", "course"))).fields.customer).toBeUndefined();

  // The address from the payment is what counts, once it's confirmed.
  const theirs = await opened("ben");
  await expect(manage(db, "ben", theirs.number, "en")).rejects.toThrow("notPayer");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, "ben"));
  expect(await manage(db, "ben", theirs.number, "en")).toContain("/portal");
  const again = sessionAt(await buy(db, { id: "ben", email: "buyer@example.com" }, wants("course", "course")));
  expect(again.fields.customer).toBe(theirs.customer);
});

test("a gift goes to whoever opens it, stays with the buyer, and money back ends it", async () => {
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ben@example.com" });
  const { payment } = await bought("course", "course", { gift: true });
  expect(await may("course:first")).toBe(false);
  const code = /\/open\/([\w-]+)/.exec((await mails())[0]!.text)![1]!;
  // Buying it for somebody else doesn't stop anybody from buying it for themselves.
  await bought("course", "course");
  await expect(open(db, "ada", code)).rejects.toThrow("bought");
  await open(db, "ben", code);
  expect([await may("course:first", "ben"), (await purchasesOf(db, "ben")).length]).toEqual([true, 0]);
  await bank.refund(payment);
  await run();
  expect([await may("course:first", "ben"), await may("course:first")]).toEqual([false, true]);
  // A plan can't be one: nobody could cancel it.
  await bought("pro", "pro_monthly", { gift: true });
  expect(await may("plan:pro")).toBe(true);
});

const wish = (number: string) => ({
  act: "withdraw" as const,
  number,
  name: "Ada Kern",
  email: ada.email,
  locale: "en" as const,
});

test("withdrawing early gives everything back by itself, once, and confirms it", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  expect(await withdraw(db, wish(number))).toBe(true);
  expect(await withdraw(db, wish(number))).toBe(false);
  await run();
  expect(subscription.status).toBe("canceled");
  expect(bank.calls.filter((call) => call === "POST refunds")).toHaveLength(1);
  expect([await may("plan:pro"), await answersOf()]).toEqual([false, 0]);
  await stop(db, { number, refund: true }); // the same job again, after a crash
  const confirmed = (await mails()).filter(({ subject }) => subject === `Your withdrawal: ${number}`);
  expect(confirmed[0]!.text).toMatch(/\d{4} at \d+:\d\d:\d\d.*UTC[^]*Ada Kern[^]*money goes back/);
  expect((await mails()).filter(({ to }) => to === "staff@example.com")).toHaveLength(2);
});

test("money that a person has given back already is no reason to fail", async () => {
  const { number, payment } = await bought("course", "course");
  payment.latest_charge!.refunded = true;
  await stop(db, { number, refund: true });
  expect((await purchaseOf(db, number))!.state).toBe("over");
});

test("money that can't be found to give it back is an error, never silence", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const invoice = bank.invoices.find((one) => one.subscription === subscription.id)!;
  const { payment } = invoice;
  delete invoice.payment;
  await expect(stop(db, { number, refund: true })).rejects.toThrow("no payment");
  // The job tries again.
  invoice.payment = payment!;
  await stop(db, { number, refund: true });
  expect(bank.payments.get(payment!)!.latest_charge!.refunded).toBe(true);
  // Nothing was paid, for example in a month with a full discount.
  Object.assign(invoice, { amount_paid: 0, payment: undefined });
  await stop(db, { number, refund: true });
});

test("after a year all twelve payments go back, and not only the first page of them", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  for (let month = 0; month < 11; month++) bank.renew(subscription);
  await stop(db, { number, refund: true });
  const paid = bank.invoices.filter((one) => one.subscription === subscription.id);
  expect(paid.map(({ payment }) => bank.payments.get(payment!)!.latest_charge!.refunded)).toEqual(
    Array.from({ length: 12 }, () => true),
  );
});

test("a withdrawal is written down, also when nobody gets a mail", async () => {
  delete process.env.SELLING_TO;
  try {
    const { number } = await bought("course", "course");
    await withdraw(db, wish("AAAA-BBBB-CCCC"));
    await withdraw(db, wish(number));
    const rows = () => db.select().from(withdrawals).orderBy(withdrawals.createdAt);
    expect(await rows()).toMatchObject([
      { number: "AAAA-BBBB-CCCC", name: "Ada Kern", email: ada.email, state: "asked" },
      { number, state: "asked" },
    ]);
    await run();
    expect((await rows()).map(({ state }) => state)).toEqual(["asked", "done"]);
  } finally {
    process.env.SELLING_TO = "staff@example.com";
  }
});

test("somebody hears when a withdrawal has no answer for a week", async () => {
  const { number } = await bought("answers", "answers");
  await spend(db, crypto.randomUUID(), "user:ada", "answer", 1, null);
  for (const one of [number, "AAAA-BBBB-CCCC"]) await withdraw(db, wish(one));
  expect(await unanswered.ask(db)).toBe(0);
  await db.update(withdrawals).set({ createdAt: sql`now() - interval '8 days'` });
  // Whoever typed a number that isn't there can't raise an alarm.
  expect(await unanswered.ask(db)).toBe(1);
  await stop(db, { number, refund: true });
  expect(await unanswered.ask(db)).toBe(0);
});

test("nobody can send a link to a stranger in the name of the shop", async () => {
  const { number } = await bought("course", "course");
  for (const name of ["Win at evil.example", "https://evil", "EVIL.COM"])
    await withdraw(db, { ...wish(number), name, email: "stranger@example.com" });
  const sent = (await mails()).filter(({ to }) => to === "stranger@example.com");
  expect(sent).toHaveLength(3);
  for (const { text } of sent) expect(text).not.toMatch(/evil/i);
});

test("whoever withdraws can't use it any more, also when Stripe doesn't answer for a while", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  expect(await withdraw(db, wish(number))).toBe(true);
  expect([await may("plan:pro"), await answersOf()]).toEqual([false, 0]);
  // The job hasn't run yet, and other news of this purchase arrives.
  await look(db, number);
  expect([subscription.status, await may("plan:pro"), await answersOf()]).toEqual(["active", false, 0]);
  await expect(spend(db, crypto.randomUUID(), "user:ada", "answer", 1, null)).rejects.toThrow("credits");
  expect(await paidWithoutAccess.ask(db)).toBe(0);
});

test("nobody can fill the mailbox of a stranger", async () => {
  const form = { act: "withdraw", number: "AAAA-BBBB-CCCC", name: "Ada", email: "Stranger@example.com" };
  const said = [];
  for (let i = 0; i < 7; i++) said.push((await act(form))[0]);
  expect(said).toEqual([200, 200, 200, 200, 200, 429, 429]);
  expect((await mails()).filter(({ to }) => to !== "staff@example.com")).toHaveLength(5);
});

test("a person decides when it is too late, when something was used, or when nobody knows the number", async () => {
  const pack = await bought("answers", "answers");
  await spend(db, crypto.randomUUID(), "user:ada", "answer", 1, null);
  const course = await bought("course", "course");
  await db
    .update(purchases)
    .set({ paidAt: sql`now() - interval '16 days'` })
    .where(eq(purchases.number, course.number));
  for (const number of [pack.number, course.number, "AAAA-BBBB-CCCC"])
    expect(await withdraw(db, wish(number))).toBe(false);
  await run();
  expect(bank.calls).not.toContain("POST refunds");
  expect(await may("course:first")).toBe(true);
  // Nothing that a stranger typed goes to an address that a stranger typed.
  const unknown = (await mails()).find(({ to, text }) => to === ada.email && text.includes("AAAA-BBBB-CCCC"))!;
  expect(unknown.text).not.toContain("Ada");
});

test("whoever deletes their account pays no more", async () => {
  const { subscription } = await bought("pro", "pro_monthly");
  await selling(db, async () => {});
  await db.delete(user);
  for (let i = 0; i < 2; i++) {
    await db.delete(limits);
    await selling(db, async () => {});
  }
  expect(await db.$count(jobs, eq(jobs.kind, "stopSelling"))).toBe(1);
  await run();
  expect(subscription.status).toBe("canceled");
  expect(bank.calls).not.toContain("POST refunds");
});

test("events that never came are found, and somebody hears of it", async () => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  await bank.pay(session);
  for (let i = 0; i < 7; i++) await bank.send("customer.subscription.updated", { id: `sub_other_${i}`, metadata: {} });
  await db.delete(jobs);
  await db.delete(webhooks);
  for (const event of bank.events) event.created -= 3600;
  // This one may still be on its way.
  bank.events.unshift({
    id: "evt_new",
    type: "charge.refunded",
    created: Date.now() / 1000,
    data: { object: { id: "ch_new" } },
  });
  const told: string[] = [];
  await selling(db, (text) => Promise.resolve(void told.push(text)));
  await run();
  expect(await may("course:first")).toBe(true);
  expect(told.join()).toContain("never came here: 8.");
  expect(await missed(db, new Date(Date.now() - 3 * DAY * 1000))).toBe(0);
});

const daysAgo = (days: number) => new Date(Date.now() - days * DAY * 1000);

test("after four days without a clock and without events everything is caught up", async () => {
  const { number, payment } = await bought("course", "course");
  await bank.refund(payment);
  await db.delete(jobs);
  await db.delete(webhooks);
  for (const event of bank.events) event.created -= 3.9 * DAY;
  await db.insert(caughtUp).values({ who: "stripe", until: daysAgo(4) });
  expect(await may("course:first")).toBe(true);
  await selling(db, async () => {});
  await run();
  expect([await may("course:first"), (await purchaseOf(db, number))!.state]).toEqual([false, "over"]);
  const [known] = await db.select().from(caughtUp);
  expect(Date.now() - Number(known!.until)).toBeLessThan(60_000);
});

test("while Stripe doesn't answer, nobody says that everything is known", async () => {
  await db.insert(caughtUp).values({ who: "stripe", until: daysAgo(4) });
  bank.hooks.before = () => 500;
  await expect(selling(db, async () => {})).rejects.toThrow("500");
  expect(Date.now() - Number((await db.select().from(caughtUp))[0]!.until)).toBeGreaterThan(3 * DAY * 1000);
});

test("after more than 30 days Stripe has no events any more, so every purchase is asked for", async () => {
  const { payment } = await bought("course", "course");
  payment.latest_charge!.refunded = true;
  await db.insert(caughtUp).values({ who: "stripe", until: daysAgo(40) });
  await selling(db, async () => {});
  await run();
  expect(await may("course:first")).toBe(false);
});

test("old events of Stripe go, and what others have sent stays", async () => {
  const createdAt = daysAgo(50);
  await db.insert(webhooks).values(["stripe:evt_1", "shop:1"].map((id) => ({ id, createdAt })));
  await forget(db, { oldEvents });
  expect((await db.select().from(webhooks)).map(({ id }) => id)).toEqual(["shop:1"]);
});

test("what the same account sells elsewhere touches nothing here", async () => {
  await bought("course", "course");
  await db.delete(jobs);
  await db.update(purchases).set({ session: null });
  await bank.send("checkout.session.completed", { id: "cs_other", client_reference_id: null, metadata: {} });
  await bank.send("checkout.session.completed", { id: "cs_other", client_reference_id: "4711", metadata: {} });
  await bank.send("charge.refunded", { id: "ch_other", payment_intent: "pi_other", metadata: {} });
  expect(await db.$count(jobs)).toBe(0);
  expect((await db.select().from(purchases))[0]!.session).toBeNull();
});

test("only Stripe can send events", async () => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  const { headers, text } = await bank.send("checkout.session.completed", session);
  const status = async (sent: string, signature: string) =>
    (
      await answerStripe(
        new Request("https://site.example", { method: "POST", body: sent, headers: { "stripe-signature": signature } }),
        { db, wake: () => {} },
      )
    ).status;
  const good = headers["stripe-signature"];
  expect(await status(text, good)).toBe(204);
  expect(await status(text.replace("open", "paid"), good)).toBe(401);
  expect(await status(text, good.replace("v1=", "v0="))).toBe(401);
  expect(await status(text, good.replace(/t=\d+/, "t=1000000000"))).toBe(401);
  expect(await status(text, "")).toBe(401);
});

test("the watches see a purchase without rights, and rights without a purchase", async () => {
  const { number } = await bought("course", "course");
  await bought("answers", "answers");
  await bought("pro", "pro_monthly");
  const ask = async () => [await paidWithoutAccess.ask(db), await accessWithoutMoney.ask(db)];
  expect(await ask()).toEqual([0, 0]);
  await db.update(purchases).set({ state: "over" }).where(eq(purchases.number, number));
  expect(await ask()).toEqual([0, 1]);
  await db.update(purchases).set({ state: "paid" }).where(eq(purchases.number, number));
  await db.delete(access).where(and(eq(access.source, `bought:${number}`)));
  expect(await ask()).toEqual([1, 0]);
});

test("the watches ask for everything that was promised, credits too", async () => {
  const lacking = async (change: () => Promise<unknown>) => {
    await db.delete(purchases);
    await bought("pro", "pro_monthly");
    await bought("answers", "answers");
    expect(await paidWithoutAccess.ask(db)).toBe(0);
    await change();
    return paidWithoutAccess.ask(db);
  };
  // The credits are there and the right isn't. The right is there and the credits are over. And used up isn't over.
  expect(await lacking(() => db.delete(access))).toBe(1);
  const past = sql`now() - interval '3 hours'`;
  expect(await lacking(() => db.update(credits).set({ starts: past, ends: past }))).toBe(2);
  expect(await lacking(() => db.update(credits).set({ used: 500 }))).toBe(0);
  await db.update(purchases).set({ state: "over" }).where(eq(purchases.product, "answers"));
  expect(await accessWithoutMoney.ask(db)).toBe(1);
});

const act = async (body: object, buyer: typeof ada | null = ada) => {
  const request = new Request("https://site.example/api/selling", { method: "POST", body: JSON.stringify(body) });
  const answer = await answerSelling(request, { db, user: buyer, wake: () => {} });
  return [answer.status, (await answer.json()) as unknown];
};

test("the page hears where to go, or what is wrong", async () => {
  const { number } = await bought("pro", "pro_monthly");
  expect(JSON.stringify(await act({ act: "manage", number }))).toContain(`[200,{"url":"${bank.url}/portal`);
  expect(await act({ act: "manage", number }, { id: "ben", email: "" })).toEqual([409, { problem: "failed" }]);
  expect(await act({ act: "manage", number }, null)).toEqual([401, { problem: "signInFirst" }]);
  expect(await act({ act: "open", code: "x" }, null)).toEqual([401, { problem: "signInFirst" }]);
  expect(await act({ act: "buy", product: "pro", price: "pro_yearly" })).toEqual([409, { problem: "bought" }]);
  expect(await act({ act: "buy", product: "constructor", price: "course" })).toEqual([409, { problem: "notForSale" }]);
  expect(await act({ act: "buy", product: "course", price: "pro_monthly" })).toEqual([409, { problem: "notForSale" }]);
  expect(await act({ act: "withdraw", number: "x", name: "", email: "y" })).toEqual([
    422,
    { problem: "failed", wrong: { number: ["number"], name: ["name"], email: ["email"] } },
  ]);
});

test("a page shows each price under its own name", async () => {
  expect(await readProduct("pro")).toEqual({
    product: "pro",
    offers: [
      { key: "pro_monthly", amount: 900, currency: "eur", every: { unit: "month", count: 1 } },
      { key: "pro_yearly", amount: 9000, currency: "eur", every: { unit: "year", count: 1 } },
    ],
  });
  expect(await readProduct("nothing")).toBeNull();
});

test("when Stripe is down nobody sees why, and nothing is lost", async () => {
  const session = sessionAt(await buy(db, ada, wants("course", "course")));
  await bank.pay(session);
  const down = spyOn(globalThis, "fetch").mockImplementation((() =>
    Promise.resolve(new Response("no", { status: 503 }))) as unknown as typeof fetch);
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  expect(await act({ act: "buy", product: "pro", price: "pro_monthly" })).toEqual([500, { problem: "internal" }]);
  await run();
  down.mockRestore();
  quiet.mockRestore();
  expect(await may("course:first")).toBe(false);
  await db.update(jobs).set({ runAt: sql`now()` });
  await run();
  expect(await may("course:first")).toBe(true);
});

const read = (number: string) => Number12.safeParse(number).data;
test("a number can be typed in any way, and only the right letters", () => {
  expect(["k7qx m2pd 9frt", "K7QXM2PD9FRT", " k7qx-m2pd-9frt "].map(read)).toEqual([
    "K7QX-M2PD-9FRT",
    "K7QX-M2PD-9FRT",
    "K7QX-M2PD-9FRT",
  ]);
  expect(["", "K7QX-M2PD", "K7QX-M2PD-9FRTX", "IIII-LLLL-OOOO"].map(read)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(Act.parse({ act: "open", code: "x", locale: "xx" }).locale).toBe("en");
});

const price = (amount: number, currency: string, every: { unit: string; count: number } | null, locale: string) =>
  priceOf({ key: "", amount, currency, every }, locale).replace(/\s/g, " ");
test("prices are written as people read them", () => {
  expect(price(900, "eur", null, "en-GB")).toBe("€9");
  expect(price(999, "eur", { unit: "month", count: 1 }, "en-GB")).toBe("€9.99 / 1 month");
  expect(price(299_000, "huf", { unit: "month", count: 3 }, "hu")).toBe("2990 Ft / 3 hónap");
  expect(price(500, "jpy", null, "en-GB")).toBe("JP¥500");
});

const day = (text: string) => new Date(`${text}T10:00:00Z`);
const monthAt = (from: string, to: string, now: string) => {
  const month = monthOf(day(from), day(to), day(now));
  return [month.from, month.to].map((date) => date.toISOString().slice(0, 10));
};
test("the months of a year have no gap and no thirteenth, also from the 31st", () => {
  expect(monthAt("2027-01-31", "2028-01-31", "2027-02-01")).toEqual(["2027-01-31", "2027-02-28"]);
  expect(monthAt("2027-01-31", "2028-01-31", "2027-03-15")).toEqual(["2027-02-28", "2027-03-31"]);
  expect(monthAt("2027-01-31", "2028-01-31", "2028-01-30")).toEqual(["2027-12-31", "2028-01-31"]);
  expect(monthAt("2027-02-28", "2027-03-31", "2027-03-29")).toEqual(["2027-02-28", "2027-03-31"]);
  expect(monthAt("2027-01-01", "2027-01-08", "2027-01-07")).toEqual(["2027-01-01", "2027-01-08"]);
});
```

```ts title="src/features/selling/race.test.ts"
// Everybody at once. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test selling/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { stripeStandIn } from "../../../scripts/stripe.ts";
import * as schema from "../../server/schema.ts";
import { has, me } from "../access/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { buy, look, open, purchaseOf, stop, withdraw } from "./store.server.ts";
import { purchases } from "./tables.server.ts";
import { accessWithoutMoney, paidWithoutAccess } from "./watches.server.ts";

const url = process.env.RACE_URL;
const times = <T>(count: number, work: (at: number) => Promise<T>) =>
  Promise.allSettled(Array.from({ length: count }, (_, at) => work(at)));
const fine = (all: PromiseSettledResult<unknown>[]) => all.filter(({ status }) => status === "fulfilled").length;

test.skipIf(!url)(
  "nobody pays twice, and what somebody has is what Stripe says in the end",
  async () => {
    const bank = stripeStandIn({ site: "http://localhost:1", secret: "" });
    Object.assign(process.env, { STRIPE_KEY: "rk_test", STRIPE_URL: bank.url });
    const client = postgres(url!, { max: 40, onnotice: () => {} });
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    const run = crypto.randomUUID().slice(0, 8);
    const buyer = (at: number) => ({ id: `${run}-${at}`, email: `${at}@example.com` });
    const pro = { product: "pro", price: "pro_monthly", locale: "en" } as const;
    const sessionOf = (at: string) => bank.sessions.get(at.split("/").at(-1)!)!;

    // Ten clicks of one person. Whatever they get to see, only one checkout can be paid.
    await times(10, () => buy(db, buyer(0), pro));
    expect([...bank.sessions.values()].filter(({ status }) => status === "open").length).toBeLessThanOrEqual(1);

    // Twenty people pay in one tab while they begin something else in another one. Nobody can pay twice.
    const payers = await times(20, async (at) => {
      const who = buyer(100 + at);
      const first = sessionOf(await buy(db, who, pro));
      const paying = async () => {
        await Bun.sleep(Math.random() * 12);
        if (first.status !== "open") return;
        await bank.pay(first);
        await look(db, first.client_reference_id);
      };
      const begins = [1, 2, 3].map(() => buy(db, who, { ...pro, price: "pro_yearly" }));
      await Promise.allSettled([paying(), ...begins]);
      const isPaid = first.status === "complete";
      const numbers = new Set(
        (
          await db
            .select()
            .from(purchases)
            .where(eq(purchases.owner, `user:${who.id}`))
        ).map(({ number }) => number),
      );
      const still = [...bank.sessions.values()].filter(
        (one) => one.status === "open" && numbers.has(one.client_reference_id),
      );
      if (still.length > (isPaid ? 0 : 1)) throw new Error(`${who.id} can pay twice`);
    });
    expect(payers.filter(({ status }) => status === "rejected")).toEqual([]);
    for (const table of [purchases, jobs]) await db.delete(table);

    // Forty people, whose card fails, works again and who cancel, while everything asks at the same time.
    const all = await Promise.all(
      Array.from({ length: 40 }, async (_, at) => {
        const session = sessionOf(await buy(db, buyer(at + 1), pro));
        await bank.pay(session);
        await look(db, session.client_reference_id);
        return { number: session.client_reference_id, subscription: bank.subscriptions.get(session.subscription!)! };
      }),
    );
    const odd: string[] = [];
    await times(all.length, async (at) => {
      const { number, subscription } = all[at]!;
      const looks = [];
      for (let n = 0; n < 12; n++) {
        subscription.status = ["active", "past_due", "canceled", "active"][Math.floor(Math.random() * 4)]!;
        looks.push(look(db, number).catch((error: unknown) => odd.push(String(error))));
        await Bun.sleep(Math.random() * 4);
      }
      await Promise.all(looks);
    });
    expect(odd).toEqual([]);
    const words = { active: "paid", past_due: "late", canceled: "over" } as Record<string, string>;
    for (const { number, subscription } of all)
      expect([number, (await purchaseOf(db, number))!.state]).toEqual([number, words[subscription.status]!]);
    expect([await paidWithoutAccess.ask(db), await accessWithoutMoney.ask(db)]).toEqual([0, 0]);
    const numbers = all.map(({ number }) => number);
    const mails = sql`${jobs.data} ->> 'subject' = 'Thank you: Pro'`;
    expect(await db.$count(jobs, mails)).toBe(numbers.length);

    // Ten people open one link, while Stripe is asked again and again.
    const guest = sessionOf(await buy(db, null, pro));
    await bank.pay(guest);
    await look(db, guest.client_reference_id);
    const [{ text }] = (await db
      .select({ text: sql<string>`${jobs.data} ->> 'text'` })
      .from(jobs)
      .where(sql`${jobs.data} ->> 'text' like '%/open/%'`)
      .orderBy(sql`${jobs.due} desc`)
      .limit(1)) as [{ text: string }];
    const code = /\/open\/([\w-]+)/.exec(text)![1]!;
    const [opened] = await Promise.all([
      times(10, (at) => open(db, `${run}-guest-${at}`, code)),
      times(10, () => look(db, guest.client_reference_id)),
    ]);
    expect(fine(opened)).toBe(1);
    const owners = await Promise.all(
      Array.from({ length: 10 }, (_, at) => has(db, me(`${run}-guest-${at}`), "plan:pro")),
    );
    expect(owners.filter(Boolean)).toHaveLength(1);

    // Ten times "withdraw", and the job runs three times at once.
    const { client_reference_id: number } = guest;
    const wish = { act: "withdraw", number, name: "Ada", email: "ada@example.com", locale: "en" } as const;
    const said = await times(10, () => withdraw(db, wish));
    expect(said.filter((one) => one.status === "fulfilled" && one.value)).toHaveLength(1);
    await times(3, () => stop(db, { number, refund: true }));
    expect((await purchaseOf(db, number))!.state).toBe("over");
    expect([...bank.payments.values()].filter(({ latest_charge: charge }) => charge!.refunded)).toHaveLength(1);

    await db.delete(purchases).where(inArray(purchases.number, [...numbers, number]));
    await db.delete(jobs).where(eq(jobs.kind, "mail"));
    await client.end();
    await bank.stop();
  },
  60_000,
);
```

```ts title="tests/e2e/selling.spec.ts"
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, linkFor, open, signUp, test } from "./person.ts";

/** The page of the stand-in, scripts/stripe.ts. */
async function pay(page: Page, email = "") {
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Pay" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}
const isFine = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

test("somebody buys a plan, manages it and withdraws", async ({ page, person }) => {
  test.slow();
  await open(page, "/sign-in?next=/buy/pro");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Pro" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByLabel("€90 / 1 year").check();
  await pay(page);
  await expect(page.getByText("It's yours")).toBeVisible();
  await isFine(page);
  const thanks = page.url();

  await open(page, "/account");
  await page.getByRole("link", { name: "Your purchases" }).click();
  await expect(page.getByText("Renews on")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByRole("button", { name: "Cancel, change the card, invoices" }).click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL("/purchases");

  await open(page, "/buy/pro");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(alert(page)).toContainText("You have this already.");

  await open(page, "/purchases");
  await page.getByRole("article").getByRole("link", { name: "Withdraw from the contract" }).click();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByText("Write your name.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();
  await expect(alert(page)).toHaveCount(0);
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Email for the confirmation").fill(person.email);
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByRole("status")).toContainText("Your money is on its way back");
  await expect(async () => {
    await open(page, "/purchases");
    await expect(page.getByText("Over", { exact: true })).toBeVisible({ timeout: 500 });
  }).toPass();
  await open(page, thanks);
  await expect(page.getByRole("heading", { name: "This purchase has ended" })).toBeVisible();
  await expect(page.getByText("Not paid")).toHaveCount(0);
});

test("without an account the link in the mail opens it", async ({ page, person }) => {
  test.slow();
  await open(page, "/buy/course");
  await pay(page, person.email);
  await expect(page.getByText("We've sent you a mail")).toBeVisible();
  const link = await linkFor(page, person);
  await open(page, link);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  // The account's own mail is the second one.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await open(page, `/sign-in?next=${encodeURIComponent(new URL(link).pathname)}`);
  const buyer = { ...person, email: `${crypto.randomUUID()}@example.com` };
  await signUp(page, buyer);
  await page.getByRole("button", { name: "Put it into my account" }).click();
  await expect(page.getByRole("status")).toContainText("Done.");
  await page.getByRole("main").getByRole("link", { name: "Your purchases" }).click();
  await expect(page.getByRole("heading", { name: "The course" })).toBeVisible();
  await open(page, link);
  await page.getByRole("button", { name: "Put it into my account" }).click();
  await expect(alert(page)).toContainText("Somebody has used this link already");
});

test("somebody who comes back without paying finds the page as it was", async ({ page }) => {
  await open(page, "/buy/course");
  await page.getByLabel("It's a gift.").check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Pay" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Continue to payment" })).toBeEnabled();
});

test("a link brings a code, and a wrong one can be mended before the payment", async ({ page }) => {
  await open(page, "/buy/course");
  await expect(page.getByLabel("Discount code")).toHaveCount(0);
  await open(page, "/buy/course?code=OLD");
  const code = page.getByLabel("Discount code");
  await expect(code).toHaveValue("OLD");
  await isFine(page);
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(alert(page)).toContainText("This code doesn't work");
  await code.fill("welcome");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("WELCOME")).toBeVisible();
});
```
