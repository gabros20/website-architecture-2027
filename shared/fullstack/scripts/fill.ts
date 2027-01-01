// What the browser tests find in the database when they begin. Only `bun run preview` calls it: see database.ts.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { betterAuth } from "better-auth";
import { authOptions } from "../src/server/auth-options.server.ts";
import type { Db } from "../src/server/db.server.ts";
import { openPglite } from "../src/server/pglite.server.ts";

/** Written out and not taken from the tests: an image is built without them, and Next.js checks this file there. */
type Person = { name: string; email: string; password: string };
/** A file in tests/e2e/seeds/ has one of these as its default. `register` makes an account and gives its id. */
export type Seed = (db: Db, register: (person: Person) => Promise<string>) => Promise<unknown>;

const db = await openPglite(process.argv[2]!);
const auth = betterAuth(authOptions(db));
const register = async (body: Person) => (await auth.api.signUpEmail({ body })).user.id;
const seeds = join(import.meta.dirname, "../tests/e2e/seeds");
for (const file of await readdir(seeds)) {
  const { default: fill } = (await import(join(seeds, file))) as { default: Seed };
  // One after another: the accounts share one connection.
  // oxlint-disable-next-line no-await-in-loop
  await fill(db, register);
}
await db.execute(`update "user" set email_verified = true`);
process.exit();
