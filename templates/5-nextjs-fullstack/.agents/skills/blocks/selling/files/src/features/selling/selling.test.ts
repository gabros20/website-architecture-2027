import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { and, eq, sql } from "drizzle-orm";
import { stripeStandIn } from "../../../scripts/stripe.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { give, has, left, me, newCode, ownerOf, spend } from "../access/store.server.ts";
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
import { buy, refresh, manage, openCode, purchaseOf, purchasesOf, stop, withdraw } from "./store.server.ts";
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
    max: { prices: ["max_yearly"], gives: ["plan:max"], credits: { answer: 2000 }, only: "plan" },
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
  await refresh(db, number);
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
  await refresh(db, session.client_reference_id);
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
  await refresh(db, number);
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
  const paid = bank.invoices.at(-1)!.lines.data[0]!.period;
  const move = (days: number) => {
    period!.current_period_start -= days * DAY;
    period!.current_period_end -= days * DAY;
    if (days > 0) paid.end -= days * DAY;
  };
  // Two days into a month that isn't paid.
  Object.assign(period!, {
    current_period_start: period!.current_period_end,
    current_period_end: period!.current_period_end + 30 * DAY,
  });
  move(32);
  subscription.status = "past_due";
  await refresh(db, number);
  expect([await may("plan:pro"), (await purchaseOf(db, number))!.state]).toEqual([true, "late"]);
  expect(await db.$count(credits)).toBe(1);
  await expect(buy(db, ada, wants("pro", "pro_yearly"))).rejects.toThrow("bought");
  // Four days: over. And another month that begins without money gives no days either.
  move(2);
  await refresh(db, number);
  expect(await may("plan:pro")).toBe(false);
  move(-30);
  await refresh(db, number);
  expect(await may("plan:pro")).toBe(false);
  subscription.status = "active";
  await refresh(db, number);
  expect([await may("plan:pro"), await answersOf()]).toEqual([true, 500]);
});

test("Stripe calls a new month active for an hour before it tries the card, and a failed card takes its credits back", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  const [period] = subscription.items.data;
  Object.assign(period!, {
    current_period_start: period!.current_period_start - 31 * DAY,
    current_period_end: period!.current_period_end - 31 * DAY,
  });
  await refresh(db, number);
  bank.renew(subscription);
  const unpaid = bank.invoices.pop()!;
  for (const { period: paid } of bank.invoices.at(-1)!.lines.data) paid.end -= 31 * DAY;
  await refresh(db, number);
  expect(await answersOf()).toBe(500);
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer", amount: 100 }, null);
  subscription.status = "past_due";
  await refresh(db, number);
  expect([await may("plan:pro"), await answersOf()]).toEqual([true, 0]);
  // The second try works, and what was used stays used.
  bank.invoices.push(unpaid);
  subscription.status = "active";
  await refresh(db, number);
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
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer", amount: 100 }, null);
  await refresh(db, number);
  expect(await answersOf()).toBe(400);
  // A month goes by.
  const [period] = subscription.items.data;
  const before = await db.select().from(credits);
  for (const { source } of before)
    await db
      .update(credits)
      .set({
        source: `bought:${number}/2026-01-01`,
        starts: sql`${credits.starts} - interval '30 days'`,
        ends: sql`now()`,
      })
      .where(eq(credits.source, source));
  period!.current_period_end += 1 * DAY;
  await refresh(db, number);
  expect(await answersOf()).toBe(500);
});

/** As if everything of this purchase had happened so many days earlier. */
async function daysPass(number: string, subscription: { items: { data: object[] } }, days: number) {
  const [period] = subscription.items.data as [{ current_period_start: number; current_period_end: number }];
  period.current_period_start -= days * DAY;
  period.current_period_end -= days * DAY;
  for (const { lines } of bank.invoices)
    for (const line of lines.data) {
      line.period.start -= days * DAY;
      line.period.end -= days * DAY;
    }
  const before = (column: typeof credits.starts | typeof credits.ends) => sql`${column} - interval '1 day' * ${days}`;
  const day = sql`to_char(split_part(${credits.source}, '/', 2)::date - ${days}::int, 'YYYY-MM-DD')`;
  await db.update(credits).set({
    source: sql`split_part(${credits.source}, '/', 1) || '/' || ${day}`,
    starts: before(credits.starts),
    ends: before(credits.ends),
  });
  await refresh(db, number);
}

test("another plan in the middle of a month isn't a second month: what was used too early comes along", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  await daysPass(number, subscription, 3);
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer", amount: 500 }, null);
  // A tenth of the month has gone by, so 50 were due, and 450 were used ahead of their time.
  bank.change(subscription, "pro_yearly");
  await refresh(db, number);
  expect(await answersOf()).toBe(50);
  for (let i = 0; i < 2; i++) await refresh(db, number);
  expect(await answersOf()).toBe(50);
  // A larger plan has more, and the same are missing.
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer", amount: 50 }, null);
  bank.change(subscription, "max_yearly");
  await refresh(db, number);
  expect(await answersOf()).toBe(1500);
});

test("whoever used no more than their days gets a whole new month with another plan", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  await daysPass(number, subscription, 15);
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer", amount: 200 }, null);
  bank.change(subscription, "pro_yearly");
  await refresh(db, number);
  expect(await answersOf()).toBe(500);
});

test("a larger plan that the card doesn't pay takes nothing from the year that is paid, and isn't given", async () => {
  const { number, subscription } = await bought("pro", "pro_yearly");
  await daysPass(number, subscription, 100);
  const paidTo = subscription.items.data[0]!.current_period_end;
  bank.change(subscription, "max_yearly", { isPaid: false });
  await refresh(db, number);
  expect([await may("plan:pro"), await may("plan:max"), await answersOf()]).toEqual([true, false, 500]);
  const row = (await purchaseOf(db, number))!;
  expect([row.state, Number(row.until) / 1000]).toEqual(["late", paidTo]);
  subscription.status = "active";
  await refresh(db, number);
  expect([await may("plan:pro"), await may("plan:max")]).toEqual([false, true]);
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
  const old = refresh(db, number); // hears "active"
  await Bun.sleep(50);
  subscription.status = "canceled";
  await refresh(db, number);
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
  await refresh(db, number);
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
  await openCode(db, "ada", code);
  await expect(openCode(db, "ben", code)).rejects.toThrow("opened");
  await refresh(db, number);
  expect([await may("plan:pro"), await answersOf(), await may("plan:pro", "ben")]).toEqual([true, 500, false]);
  expect(await purchasesOf(db, "ada")).toMatchObject([{ number, canManage: true }]);
  const dump = JSON.stringify([await db.select().from(purchases), await db.select().from(access)]);
  expect(dump).not.toContain(code);
});

test("a word that many people know opens nothing, whatever it owns", async () => {
  await give(db, "campaign:launch", ownerOf("LAUNCH"), { credits: { month: 100 } });
  await expect(openCode(db, "ada", "LAUNCH")).rejects.toThrow("opened");
  expect([await left(db, ownerOf("LAUNCH"), "month"), await left(db, "user:ada", "month")]).toEqual([100, 0]);
  // What you hand out yourself has a secret of its own, and opens without a purchase.
  const code = newCode();
  await give(db, "gift:1", ownerOf(code), { access: ["course:first"] });
  await openCode(db, "ada", code);
  expect(await may("course:first")).toBe(true);
});

test("whoever opened a link may use it, and the card of the guest stays out of reach", async () => {
  await db.insert(user).values({ id: "ben", name: "Ben", email: "buyer@example.com" });
  const opened = async (by: string) => {
    const { number, session } = await bought("pro", "pro_monthly", { buyer: null });
    const code = /\/open\/([\w-]+)/.exec((await mails()).find(({ text }) => text.includes(number))!.text)![1]!;
    await openCode(db, by, code);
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
  await expect(openCode(db, "ada", code)).rejects.toThrow("bought");
  await openCode(db, "ben", code);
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
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer" }, null);
  for (const one of [number, "AAAA-BBBB-CCCC"]) await withdraw(db, wish(one));
  expect(await unanswered.ask(db)).toBe(0);
  await db.update(withdrawals).set({ createdAt: sql`now() - interval '8 days'` });
  // Whoever typed a number that isn't there can't raise an alarm.
  expect(await unanswered.ask(db)).toBe(1);
  await stop(db, { number, refund: true });
  expect(await unanswered.ask(db)).toBe(0);
});

test("somebody hears when the money for a subscription never went back, although it is over", async () => {
  const { number } = await bought("pro", "pro_monthly");
  expect(await withdraw(db, wish(number))).toBe(true);
  bank.hooks.before = (call) => (call === "POST refunds" ? 402 : undefined);
  await expect(stop(db, { number, refund: true })).rejects.toThrow("402");
  await refresh(db, number);
  expect((await purchaseOf(db, number))!.state).toBe("over");
  await db.update(withdrawals).set({ createdAt: sql`now() - interval '8 days'` });
  expect(await unanswered.ask(db)).toBe(1);
  // A person mends it and starts the job again.
  bank.hooks.before = () => undefined;
  await stop(db, { number, refund: true });
  expect(await unanswered.ask(db)).toBe(0);
});

test("a withdrawal that waits for a person still waits when the buyer cancels in the portal", async () => {
  const { number, subscription } = await bought("pro", "pro_monthly");
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer" }, null);
  expect(await withdraw(db, wish(number))).toBe(false);
  subscription.status = "canceled";
  await refresh(db, number);
  await db.update(withdrawals).set({ createdAt: sql`now() - interval '8 days'` });
  expect(await unanswered.ask(db)).toBe(1);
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
  await refresh(db, number);
  expect([subscription.status, await may("plan:pro"), await answersOf()]).toEqual(["active", false, 0]);
  await expect(spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer" }, null)).rejects.toThrow(
    "credits",
  );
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
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer" }, null);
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
  expect(price(999, "eur", { unit: "month", count: 1 }, "en-GB")).toBe("€9.99 / month");
  expect(price(900, "eur", { unit: "year", count: 1 }, "hu")).toBe("9 EUR / év");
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
