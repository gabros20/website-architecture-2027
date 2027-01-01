import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { allow, visitorOf } from "./store.server.ts";
import { limits } from "./tables.server.ts";

process.env.TRUSTED_PROXIES = "10.0.0.0/8";
let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});

test("a limit holds for clicks at the same moment, and opens again", async () => {
  const limit = { most: 3, seconds: 60 };
  const ask = () => allow(db, "ask:ada", limit);
  expect((await Promise.all(Array.from({ length: 10 }, ask))).filter(Boolean)).toHaveLength(3);
  expect(await allow(db, "ask:ben", limit)).toBe(true);
  await db.update(limits).set({ until: sql`now()` });
  expect(await ask()).toBe(true);
});

test("a visitor is the same one again, and their address stays out of the database", () => {
  const [ada, again, ben] = ["203.0.113.7", "198.51.100.1, 203.0.113.7, 10.0.0.2", "203.0.113.8"].map((ip) =>
    visitorOf(new Request("https://site.example", { headers: { "x-forwarded-for": ip } })),
  );
  expect(ada).toBe(again);
  expect(ada).not.toBe(ben);
  expect(ada).not.toContain("203.0");
});
