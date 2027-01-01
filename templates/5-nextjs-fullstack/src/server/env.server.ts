import "server-only";
import { z } from "../lib/zod.ts";
import { SiteUrl } from "./site-url.ts";

const Env = z.object({
  DATABASE_URL: z.string().check(z.minLength(1)),
  SITE_URL: SiteUrl,
  BETTER_AUTH_SECRET: z.string().check(z.minLength(32)),
  SIGN_UP: z.optional(z.string()),
  MAIL_KEY: z.optional(z.string()),
  MAIL_FROM: z.optional(z.string()),
  MAIL_URL: z.optional(z.url()),
  GOOGLE_ID: z.optional(z.string()),
  GOOGLE_SECRET: z.optional(z.string()),
  DATABASE_CONNECTIONS: z.optional(z.coerce.number().check(z.multipleOf(1), z.gte(1))),
  TRUSTED_PROXIES: z.optional(z.string()),
});

const development = {
  DATABASE_URL: "pglite:.data/db",
  SITE_URL: "http://localhost:4406",
  BETTER_AUTH_SECRET: "development-only-secret-not-for-production",
};

let cached: z.infer<typeof Env> | undefined;

/** The settings, checked once. In production a missing one stops the app with its name instead of failing later. */
export function env() {
  if (cached) return cached;
  const given = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value));
  const result = Env.safeParse(process.env.NODE_ENV === "production" ? given : { ...development, ...given });
  if (!result.success)
    throw new Error(`Missing or wrong settings: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  // A key without a sender would only fail with the first mail.
  if (result.data.MAIL_KEY && !result.data.MAIL_FROM) throw new Error("MAIL_KEY needs MAIL_FROM");
  if (!result.data.GOOGLE_ID !== !result.data.GOOGLE_SECRET) throw new Error("GOOGLE_ID and GOOGLE_SECRET go together");
  cached = result.data;
  return cached;
}
