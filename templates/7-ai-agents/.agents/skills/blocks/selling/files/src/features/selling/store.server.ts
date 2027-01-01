import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { type Locale, localize } from "../../words/locales.ts";
import { sellingMails } from "../../words/selling-mails.ts";
import { end, give, isSecret, newCode, ownerOf, pass, under } from "../access/store.server.ts";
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
        await refresh(db, old.number);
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
 * only one of them counts. What somebody has used of the old one ahead of its days is used in the new one too, or
 * changing plans would fill it up again. */
async function giveMonths(tx: Tx, source: string, row: Purchase, months: NonNullable<Facts["months"]>) {
  const all = months.map((month) => ({ ...month, mine: `${source}/${month.from.toISOString().slice(0, 10)}` }));
  const kept = [source, ...all.map(({ mine }) => mine)];
  const isOther = and(under(credits.source, source), notInArray(credits.source, kept));
  const old = await tx
    .select({
      source: credits.source,
      kind: credits.kind,
      due: sql<number>`greatest(0, ${credits.amount} * extract(epoch from now() - ${credits.starts}) / extract(epoch from ${credits.ends} - ${credits.starts}))::float`,
    })
    .from(credits)
    .where(and(isOther, gt(credits.ends, sql`now()`)));
  for (const before of new Set(old.map((month) => month.source))) await end(tx, before, "Another month");
  // Read after the end: now nobody spends from them any more.
  const ahead = new Map<string, number>();
  for (const { source: before, kind, due } of old) {
    const [now] = await tx
      .select({ used: credits.used })
      .from(credits)
      .where(and(eq(credits.source, before), eq(credits.kind, kind)));
    ahead.set(kind, (ahead.get(kind) ?? 0) + Math.max(0, Math.round((now?.used ?? 0) - due)));
  }
  const { credits: counted = {} } = productOf(row.product as ProductName);
  // This month counts from now on, the next one from its first day.
  for (const [at, { mine, from, to }] of all.entries()) {
    await give(tx, mine, row.owner!, { credits: counted, ends: to, ...(at > 0 && { starts: from }) });
    if (at > 0) continue;
    for (const [kind, used] of ahead)
      await tx
        .update(credits)
        .set({ used: sql`least(${credits.amount}, ${credits.used} + ${used}::int)` })
        .where(and(eq(credits.source, mine), eq(credits.kind, kind)));
  }
}

/** Gives what is paid, and ends what isn't. */
async function settle(tx: Tx, row: Purchase, { state, ends = null, months, why }: Facts) {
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

const answered = (db: Db, number: string) =>
  db.update(withdrawals).set({ state: "done" }).where(eq(withdrawals.number, number));

/** Asks Stripe how one purchase is now, and sets what it gives. As often as you like, and several at once. */
export async function refresh(db: Db, number: string) {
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
    // Over alone isn't enough: a subscription is cancelled first, and its money may still be here.
    if (facts.why === "refunded") await answered(tx, number);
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
export const openCode = (db: Db, userId: string, code: string) =>
  db.transaction(async (tx) => {
    // A word that many people know, like that of a campaign, owns what is for all of them.
    if (!isSecret(code)) throw new Expected("opened");
    const [from, to] = [ownerOf(code), `user:${userId}`];
    // This row first, like `refresh` does it, or the two could wait for each other.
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
    // Once more, after the money went back.
    const isAnswered = and(eq(withdrawals.number, number), eq(withdrawals.state, "done"));
    const isBack = row?.state === "over" && (await tx.$count(withdrawals, isAnswered)) > 0;
    await tx.insert(withdrawals).values({ number, name, email, ...(isBack && { state: "done" }) });
    const isPaid = row?.state === "paid" || row?.state === "late";
    // Locked: nobody spends one between this look and the end below.
    const isUsed = (
      await tx
        .select()
        .from(credits)
        .where(under(credits.source, sourceOf(number)))
        .for("update")
    ).some(({ used }) => used > 0);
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

/** Ends a purchase at Stripe, and gives the money back if wanted. First the end: when the money can't go back, at least no
 * more is taken. Works again after a crash in the middle. */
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
  await refresh(db, number);
  if (refund) await answered(db, number);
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
