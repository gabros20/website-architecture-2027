import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { getDb } from "./db.server.ts";
import { env } from "./env.server.ts";
import * as schema from "./schema.ts";

async function create() {
  return betterAuth({
    database: drizzleAdapter(await getDb(), { provider: "pg", schema }),
    baseURL: env().SITE_URL,
    secret: env().BETTER_AUTH_SECRET,
    // Before a real launch, connect a mail provider: sendResetPassword here, and emailVerification beside it.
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

let auth: ReturnType<typeof create> | undefined;
export const getAuth = () => (auth ??= create());
