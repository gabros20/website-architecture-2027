// bun run db:seed: puts the sample machines into the database in DATABASE_URL. Once, by hand. A deployment never does it.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/server/schema.ts";
import { seed } from "../src/features/catalogue/seed.server.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL. The development database has the sample machines already.");

const client = postgres(url, { max: 1 });
try {
  await seed(drizzle({ client, schema }));
  console.log("✔ the sample machines are there");
} finally {
  await client.end();
}
