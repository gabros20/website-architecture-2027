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
