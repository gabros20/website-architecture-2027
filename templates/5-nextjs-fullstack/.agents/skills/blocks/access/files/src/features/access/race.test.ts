// Everybody at once. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test access/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { end, give, giveBack, has, left, ownerOf, pass, spend } from "./store.server.ts";
import { access } from "./tables.server.ts";

const url = process.env.RACE_URL;
const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const later = (days: number) => new Date(Date.now() + days * 86_400_000);

test.skipIf(!url)(
  "nothing is given or spent twice, and nobody waits for ever",
  async () => {
    const client = postgres(url!, { max: 40, onnotice: () => {} });
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    const run = crypto.randomUUID().slice(0, 8);

    // The first news of a purchase, ten times.
    const first = { access: ["course:astro"], credits: { picture: 50 } };
    await Promise.all(Array.from({ length: 10 }, () => give(db, `${run}:a`, `user:${run}`, first)));
    expect(await db.$count(access, sql`${access.source} = ${`${run}:a`}`)).toBe(1);
    // 30 clicks for three credits each, on 57.
    await give(db, `${run}:b`, `user:${run}`, { credits: { picture: 7 }, ends: later(1) });
    const clicks = Array.from({ length: 30 }, () =>
      spend(db, { id: crypto.randomUUID(), owner: `user:${run}`, kind: "picture", amount: 3 }, null),
    );
    const said = await Promise.allSettled(clicks);
    expect(said.filter((one) => one.status === "fulfilled")).toHaveLength(19);
    expect(await left(db, `user:${run}`, "picture")).toBe(0);
    // Ten clicks with the same id.
    await give(db, `${run}:c`, `user:${run}`, { credits: { film: 9 } });
    const same = crypto.randomUUID();
    const again = await Promise.all(
      Array.from({ length: 10 }, () => spend(db, { id: same, owner: `user:${run}`, kind: "film", amount: 2 }, null)),
    );
    expect(again.filter(Boolean)).toHaveLength(1);
    // The same id at once for two things, from two owners. Each time one of them wins.
    await give(db, `${run}:e`, `user:${run}`, { credits: { a: 50, b: 50 } });
    await give(db, `${run}:f`, `user:${run}x`, { credits: { a: 50 } });
    for (let n = 0; n < 20; n++) {
      const one = crypto.randomUUID();
      const both = [
        spend(db, { id: one, owner: `user:${run}`, kind: "a" }, null),
        spend(db, { id: one, owner: `user:${run}`, kind: "b" }, null),
        spend(db, { id: one, owner: `user:${run}x`, kind: "a" }, null),
      ];
      expect((await Promise.all(both)).filter(Boolean)).toHaveLength(1);
    }
    // Money goes back while somebody takes something out of what it paid for. Either there was nothing left to take, or
    // it ends as well.
    for (let n = 0; n < 20; n++) {
      const source = `${run}:g${n}`;
      await give(db, source, `user:${source}`, { credits: { rent: 1 } });
      const rent = spend(db, { id: crypto.randomUUID(), owner: `user:${source}`, kind: "rent" }, async (tx, from) => {
        await tx.execute(sql`select pg_sleep(0.02)`);
        await give(tx, `${from}/film`, `user:${source}`, { access: ["film"], ends: later(2) });
      });
      await Promise.allSettled([rent, Bun.sleep(5 * (n % 5)).then(() => end(db, source, "Refunded", { undo: true }))]);
      expect(await has(db, [`user:${source}`], "film")).toBe(false);
    }
    // Ten people open the same gift.
    await give(db, `${run}:d`, ownerOf(run), first);
    const opened = await Promise.all(Array.from({ length: 10 }, (_, n) => pass(db, ownerOf(run), `user:${run}${n}`)));
    expect(opened.filter(Boolean)).toHaveLength(1);

    // Then everything together, on a few sources and owners.
    const [sources, names, ids, odd] = [
      Array.from({ length: 12 }, (_, n) => `${run}:s${n}`),
      Array.from({ length: 6 }, (_, n) => `user:${run}-${n}`),
      Array.from({ length: 80 }, () => crypto.randomUUID()),
      [] as string[],
    ];
    const visitor = async () => {
      for (let n = 0; n < 40; n++) {
        const [source, name, dice] = [some(sources), some(names), Math.random()];
        const change =
          dice < 0.4
            ? give(db, source, name, {
                access: ["a", "b"].filter(() => Math.random() < 0.7),
                credits: Math.random() < 0.8 ? { picture: 20, film: 5 } : {},
                ends: some([null, later(1), later(30)]),
              })
            : dice < 0.7
              ? spend(
                  db,
                  { id: some(ids), owner: name, kind: some(["picture", "film"]), amount: some([1, 3, 8]) },
                  null,
                )
              : dice < 0.85
                ? giveBack(db, some(ids), { used: some([0, 1, 2]) })
                : dice < 0.95
                  ? pass(db, name, some(names))
                  : end(db, source, "no", { undo: Math.random() < 0.5 });
        await change.catch((error: Error) => {
          const reason = String((error.cause as Error | undefined) ?? error);
          // Two who hand over to each other at the same moment: Postgres stops one of them, and it can try again.
          if (error.message !== "credits" && !reason.includes("deadlock")) odd.push(reason);
        });
      }
    };
    await Promise.all(Array.from({ length: 40 }, visitor));
    expect(odd).toEqual([]);
    const twice = await db.execute(sql`select 1 from access where ends is null or ends > now()
    group by source, what having count(*) > 1`);
    expect(twice).toHaveLength(0);
    const wrong = await db.execute(sql`select 1 from credits c where used <>
    (select coalesce(sum(t.amount), 0) from taken t join spent s using (id) where t.source = c.source and s.kind = c.kind)`);
    expect(wrong).toHaveLength(0);
    await client.end();
  },
  60_000,
);
