import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as everything from "../../server/watches.ts";
import { askWatches, troubles, type Watch } from "./store.server.ts";
import { watches } from "./tables.server.ts";

let db: Db;
let [told, asked, count]: [string[], number, number] = [[], 0, 0];
const all = {
  unsent: {
    about: "Paid and not sent",
    ask: () => {
      asked++;
      return Promise.resolve(count);
    },
  },
} satisfies Record<string, Watch>;
const tell = (text: string) => Promise.resolve(void told.push(text));
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  [told, asked, count] = [[], 0, 0];
  await db.delete(watches);
});
afterAll(() => quiet.mockRestore());
/** As if so much time had gone by. */
const pass = (time: string) =>
  db.update(watches).set({
    askedAt: sql`${watches.askedAt} - ${time}::interval`,
    since: sql`${watches.since} - ${time}::interval`,
    toldAt: sql`${watches.toldAt} - ${time}::interval`,
  });

test("it says when something begins to be wrong, once a day while it lasts, and when it is over", async () => {
  await askWatches(db, all, tell);
  expect([asked, told]).toEqual([1, []]);
  count = 2;
  await askWatches(db, all, tell);
  // Not yet: it was asked just now.
  expect(asked).toBe(1);
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 2"]);
  expect(await troubles(db, all)).toMatchObject([{ name: "unsent", about: "Paid and not sent", count: 2 }]);
  // Mended, and seen at once.
  count = 0;
  expect(await troubles(db, all)).toEqual([]);
  count = 2;
  for (let hour = 0; hour < 23; hour++) {
    await pass("1 hour");
    await askWatches(db, all, tell);
  }
  expect(told).toHaveLength(1);
  count = 3;
  await pass("2 hours");
  await askWatches(db, all, tell);
  expect(told.at(-1)).toBe("Paid and not sent: 3");
  count = 0;
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 2", "Paid and not sent: 3", "Fine again. Paid and not sent: 0"]);
  expect(await db.$count(watches, isNotNull(watches.since))).toBe(0);
});

test("of several servers one asks", async () => {
  await Promise.all(Array.from({ length: 5 }, () => askWatches(db, all, tell)));
  expect(asked).toBe(1);
});

test("what couldn't be told is told the next time", async () => {
  count = 1;
  await expect(askWatches(db, all, () => Promise.reject(new Error("no chat")))).rejects.toThrow("no chat");
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 1"]);
});

test("a new question is asked at once, also when others are gone", async () => {
  await askWatches(db, { old: all.unsent, older: all.unsent }, tell);
  asked = 0;
  await askWatches(db, all, tell);
  expect(asked).toBe(1);
});

const some = (text: string) => (text.startsWith("Second") ? tell(text) : Promise.reject(new Error("no chat")));
test("one that can't be told doesn't stop the others", async () => {
  count = 1;
  const about = "Second";
  const both = { first: all.unsent, second: { ...all.unsent, about } };
  await expect(askWatches(db, both, some)).rejects.toThrow("no chat");
  expect(told).toEqual(["Second: 1"]);
});

test("a slow old answer doesn't replace a newer one", async () => {
  const slow: Watch = {
    about: "Paid and not sent",
    ask: () => {
      // Another server asks after us and is faster. This Postgres has one connection, so it gets its turn right after
      // the question and before our answer is written.
      const askedAt = sql`now() + interval '1 second'`;
      void db.update(watches).set({ askedAt, count: 0 }).execute();
      return Promise.resolve(5);
    },
  };
  await askWatches(db, { unsent: slow }, tell);
  expect(await db.select().from(watches)).toMatchObject([{ count: 0, since: null }]);
  expect(told).toEqual([]);
});

test("a question that fails is no good news, and one that changes something is refused", async () => {
  const change: Watch = {
    about: "Sneaky",
    ask: async (tx) => {
      await tx.delete(watches);
      return 0;
    },
  };
  await askWatches(db, { change, unsent: all.unsent }, tell);
  expect(told).toEqual(["Sneaky: the question failed, see the log"]);
  expect(await db.$count(watches)).toBe(2);
});

test("every question of this project can be asked, and nothing is wrong in an empty database", async () => {
  await askWatches(db, everything, tell);
  expect(told).toEqual([]);
});
