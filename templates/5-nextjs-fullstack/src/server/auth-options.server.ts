import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { localeOf, localize } from "../words/locales.ts";
import { mails } from "../words/mails.ts";
import type { Db } from "./db.server.ts";
import { env } from "./env.server.ts";
import type { Mail } from "./mail.server.ts";
import * as schema from "./schema.ts";

const tries = { window: 60, max: 5 };

/**
 * How accounts work here. With `send`, an address has to be confirmed before its account opens, and a lost password can
 * be replaced. Without it anybody can sign up with an address that isn't theirs, so never give rights by address.
 */
export function authOptions(db: Db, send?: (mail: Mail) => Promise<void>) {
  /** Writes in the language of the page that asked, with a link to a page of ours. The link in the mail only opens that
   * page. What it is for happens when a person presses the button there: programs that check mail open every link. */
  const write = async (kind: keyof typeof mails.en, to: string, path: string, request?: Request) => {
    const page = request?.headers.get("referer") ?? "";
    const locale = URL.canParse(page) ? localeOf(new URL(page).pathname) : "en";
    await send?.({ to, ...mails[locale][kind](env().SITE_URL + localize(path, locale)) });
  };

  return {
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    baseURL: env().SITE_URL,
    secret: env().BETTER_AUTH_SECRET,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      ...(send && {
        requireEmailVerification: true,
        sendResetPassword: ({ user, token }, request) =>
          write("reset", user.email, `/new-password?${new URLSearchParams({ token })}`, request),
        // The form gives everybody the same answer. Only the owner of the address learns that there is an account.
        onExistingUserSignUp: ({ user }, request) => write("known", user.email, "/forgot-password", request),
        // Whoever opened the link reads the mail of this address.
        onPasswordReset: async ({ user }) => {
          await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, user.id));
        },
      }),
    },
    ...(send && {
      emailVerification: {
        sendOnSignIn: true,
        sendVerificationEmail: ({ user, token, url }, request) => {
          const next = new URL(url).searchParams.get("callbackURL") ?? "/";
          const query = new URLSearchParams({ token, ...(next !== "/" && { next }) });
          return write("confirm", user.email, `/confirm-email?${query}`, request);
        },
      },
    }),
    user: { deleteUser: { enabled: true } },
    // For five minutes after signing in, deleting the account doesn't need the password again.
    session: { freshAge: 300 },
    // Counted in the database, so the limit holds across several servers.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": tries,
        "/sign-up/email": tries,
        "/change-password": tries,
        "/delete-user": tries,
      },
    },
    telemetry: { enabled: false },
  } satisfies BetterAuthOptions;
}
