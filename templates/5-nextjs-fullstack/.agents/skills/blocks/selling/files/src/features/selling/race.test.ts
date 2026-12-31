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
import { buy, refresh, openCode, purchaseOf, stop, withdraw } from "./store.server.ts";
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
        await refresh(db, first.client_reference_id);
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
        await refresh(db, session.client_reference_id);
        return { number: session.client_reference_id, subscription: bank.subscriptions.get(session.subscription!)! };
      }),
    );
    const odd: string[] = [];
    await times(all.length, async (at) => {
      const { number, subscription } = all[at]!;
      const looks = [];
      for (let n = 0; n < 12; n++) {
        subscription.status = ["active", "past_due", "canceled", "active"][Math.floor(Math.random() * 4)]!;
        looks.push(refresh(db, number).catch((error: unknown) => odd.push(String(error))));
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
    await refresh(db, guest.client_reference_id);
    const [{ text }] = (await db
      .select({ text: sql<string>`${jobs.data} ->> 'text'` })
      .from(jobs)
      .where(sql`${jobs.data} ->> 'text' like '%/open/%'`)
      .orderBy(sql`${jobs.due} desc`)
      .limit(1)) as [{ text: string }];
    const code = /\/open\/([\w-]+)/.exec(text)![1]!;
    const [opened] = await Promise.all([
      times(10, (at) => openCode(db, `${run}-guest-${at}`, code)),
      times(10, () => refresh(db, guest.client_reference_id)),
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
