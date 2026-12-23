import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { type Db, getDb } from "./db.server.ts";
import { env } from "./env.server.ts";
import * as schema from "./schema.ts";

function create(db: Db) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    baseURL: env().SITE_URL,
    secret: env().BETTER_AUTH_SECRET,
    // Before a real launch, connect a mail provider: sendResetPassword and requireEmailVerification here, and
    // emailVerification beside it. Until then anyone can sign up with anyone's address, so never give rights by address,
    // and the form tells whether an address has an account.
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    // Counted in the database, so the limit holds across several servers.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: { "/sign-in/email": { window: 60, max: 5 }, "/sign-up/email": { window: 60, max: 5 } },
    },
    telemetry: { enabled: false },
    plugins: [tanstackStartCookies()], // has to stay last
  });
}

let current: { db: Db; auth: ReturnType<typeof create> } | undefined;

/** The login, on the database connection of the moment. */
export async function getAuth() {
  const db = await getDb();
  if (current?.db !== db) current = { db, auth: create(db) };
  return current.auth;
}
