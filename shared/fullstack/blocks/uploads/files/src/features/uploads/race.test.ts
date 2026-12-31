// Many uploads at once for the last free place, and two servers that clear up at the same moment. The Postgres inside the
// tests has one connection, so this needs a real, empty one: RACE_URL=postgres://… bun test uploads/race
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { begin, clearUploads, MOST } from "./store.server.ts";
import { uploads } from "./tables.server.ts";

const url = process.env.RACE_URL;

test.skipIf(!url)("one place is given once, and each file is deleted by one server", async () => {
  const asked: string[] = [];
  const shop = Bun.serve({
    port: 0,
    fetch: ({ url: at }) => {
      asked.push(new URL(at).pathname);
      return new Response(null, { status: 204 });
    },
  });
  Object.assign(process.env, {
    FILES_ADDRESS: `http://localhost:${shop.port}/b`,
    FILES_KEY_ID: "id",
    FILES_KEY: "secret",
  });
  const client = postgres(url!, { max: 20, onnotice: () => {} });
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  const file = { name: "a.png", type: "image/png" as const, size: 10 };
  await db.insert(uploads).values({ ...file, owner: "user:ada", size: MOST - 25, state: "kept", due: null });
  const said = await Promise.allSettled(Array.from({ length: 12 }, () => begin(db, "user:ada", file)));
  expect(said.filter(({ status }) => status === "fulfilled")).toHaveLength(2);

  await db.delete(uploads);
  await db
    .insert(uploads)
    .values(
      Array.from({ length: 50 }, () => ({ ...file, owner: "user:ada", state: "gone" as const, due: sql`now()` })),
    );
  await Promise.all(Array.from({ length: 6 }, () => clearUploads(db)));
  expect(await db.$count(uploads)).toBe(0);
  // new/ and kept/ of each, and nothing twice.
  expect([asked.length, new Set(asked).size]).toEqual([100, 100]);
  await client.end();
  await shop.stop(true);
});
