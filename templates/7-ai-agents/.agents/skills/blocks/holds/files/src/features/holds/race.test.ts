// Everybody at once. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test holds/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { hold, letGo, type Need } from "./store.server.ts";
import { claims } from "./tables.server.ts";

const url = process.env.RACE_URL;
const at = (minutes: number) => new Date(Date.UTC(2027, 4, 3, 8) + minutes * 60_000);
const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const needs: Need[] = [{ key: "person:anna" }, { key: "room:1" }, { key: "drill", units: 3 }, { key: "room:2" }];

test.skipIf(!url)(
  "nothing is given twice, and nobody waits for ever",
  async () => {
    const client = postgres(url!, { max: 40, onnotice: () => {} });
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "drizzle" });

    const same = Array.from({ length: 50 }, (_, i) =>
      hold(db, crypto.randomUUID(), [needs[0]!], { starts: at((i % 5) * 10), ends: at((i % 5) * 10 + 60) }),
    );
    const said = (await Promise.allSettled(same)).filter((one) => one.status === "rejected");
    expect(said).toHaveLength(49);
    expect(new Set(said.map((one) => (one.reason as Error).message))).toEqual(new Set(["taken"]));

    // One holder, two wishes at once. It ends up with one of them and not with both.
    for (let n = 0; n < 20; n++) {
      const one = crypto.randomUUID();
      const period = { starts: at(6000 + n * 60), ends: at(6060 + n * 60) };
      await Promise.all([needs[0]!, needs[1]!].map((need) => hold(db, one, [need], period)));
      expect(await db.$count(claims, sql`${claims.holder} = ${one}`)).toBe(1);
    }

    const holders = Array.from({ length: 60 }, () => crypto.randomUUID());
    const odd: string[] = [];
    const visitor = async () => {
      for (let i = 0; i < 40; i++) {
        const starts = Math.floor(Math.random() * 60) * 15;
        const wanted = needs.filter(() => Math.random() < 0.5).toSorted(() => Math.random() - 0.5);
        const until = Math.random() < 0.3 ? new Date(Date.now() + Math.random() * 300) : undefined;
        const period = { starts: at(starts), ends: at(starts + some([15, 30, 60, 90])), ...(until && { until }) };
        const change = Math.random() < 0.2 ? letGo(db, some(holders)) : hold(db, some(holders), wanted, period);
        await change.catch(
          (error: Error) => error.message !== "taken" && odd.push(String((error.cause as Error | undefined) ?? error)),
        );
      }
    };
    await Promise.all(Array.from({ length: 40 }, visitor));
    expect(odd).toEqual([]);
    expect(await db.$count(claims)).toBeGreaterThan(10);
    const twice = await db.execute(sql`select 1 from claims a join claims b on a.ctid < b.ctid
    and a.thing_id = b.thing_id and a.unit = b.unit and tstzrange(a.starts, a.ends) && tstzrange(b.starts, b.ends)`);
    expect(twice).toHaveLength(0);
    await client.end();
  },
  60_000,
);
