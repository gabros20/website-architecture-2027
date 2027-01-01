import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { and, eq, inArray, like, lt } from "drizzle-orm";
import { SignUp } from "../features/account/account.ts";
import { leave } from "../features/account/acting.server.ts";
import { mayJoin } from "../features/account/may-join.server.ts";
import { Expected } from "../lib/expected.ts";
import { localeOf, localize } from "../words/locales.ts";
import { mails } from "../words/mails.ts";
import type { Db } from "./db.server.ts";
import { env } from "./env.server.ts";
import type { Mail } from "./mail.server.ts";
import { trustedProxies } from "./proxies.server.ts";
import * as schema from "./schema.ts";

const tries = { window: 60, max: 5 };

/** Google is connected when both of its settings are there. */
export function googleKeys() {
  const { GOOGLE_ID: clientId, GOOGLE_SECRET: clientSecret } = env();
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

/** A name from Google never went through our form. A strange one must not keep anybody out, so it is only cut. */
const cutName = <U extends { name: string }>(user: U) =>
  Promise.resolve({ data: { ...user, name: user.name.trim().slice(0, 100) } });

interface Connected {
  send?: ((mail: Mail) => Promise<void>) | undefined;
  /** From GOOGLE_ID and GOOGLE_SECRET. With them, people can also come in with their Google account. */
  google?: { clientId: string; clientSecret: string } | undefined;
}

/** The code for an address that SIGN_UP does not let in. */
const CLOSED = "signUpClosed";

/** So many seconds after a login somebody may do what needs a fresh one. */
export const FRESH = 300;

/**
 * How accounts work here. With `send`, an address has to be confirmed before its account opens, and a lost password can
 * be replaced. Without it anybody can sign up with an address that isn't theirs, so never give rights by address.
 */
export function authOptions(db: Db, { send, google }: Connected = {}) {
  if (env().SIGN_UP && !send)
    throw new Error("SIGN_UP needs a mail service. Without one nobody has to own their address");
  /** Writes in the language of the page that asked, with a link to a page of ours. The link in the mail only opens that
   * page. What it is for happens when a person presses the button there: programs that check mail open every link. */
  const write = async (kind: keyof typeof mails.en, to: string, path: string, request?: Request) => {
    const page = request?.headers.get("referer") ?? "";
    const locale = URL.canParse(page) ? localeOf(new URL(page).pathname) : "en";
    await send?.({ to, ...mails[locale][kind](env().SITE_URL + localize(path, locale)) });
  };

  /** After a new address or a new password. A link that somebody asked for before may lie in a mailbox that others read,
   * and the login service would still take it for an hour. */
  const dropLinks = async (userId?: string) => {
    if (!userId) return;
    const { verification } = schema;
    await db
      .delete(verification)
      .where(and(eq(verification.value, userId), like(verification.identifier, "reset-password:%")));
  };

  /** The login service deletes a session that is over only when somebody comes back with it. The others would stay for
   * ever, each with an address on the internet and a browser. So every login takes some of them along. */
  const clearSessions = async () => {
    const { session } = schema;
    const over = db
      .select({ id: session.id })
      .from(session)
      .where(lt(session.expiresAt, new Date()))
      .limit(100)
      .for("update", { skipLocked: true });
    await db.delete(session).where(inArray(session.id, over)).catch(console.error);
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
          await dropLinks(user.id);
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
    hooks: {
      // Before the login service looks for the address, so the answer doesn't tell whether it has an account.
      before: createAuthMiddleware((ctx) => {
        if (ctx.path !== "/sign-up/email") return Promise.resolve();
        const { data } = SignUp.safeParse(ctx.body);
        if (!data) return Promise.reject(new APIError("BAD_REQUEST", { code: "failed", message: "failed" }));
        return mayJoin(data.email)
          ? Promise.resolve()
          : Promise.reject(new APIError("FORBIDDEN", { code: CLOSED, message: CLOSED }));
      }),
    },
    databaseHooks: {
      user: { create: { before: cutName }, update: { after: ({ id }) => dropLinks(id) } },
      session: { create: { after: clearSessions } },
      // After a reset the service says only how many it changed, not whose. `onPasswordReset` does it then.
      account: { update: { after: ({ userId }: { userId?: string }) => dropLinks(userId) } },
    },
    ...(google && {
      // Asks which account, because somebody at a shared computer is often still signed in at Google.
      socialProviders: { google: { ...google, prompt: "select_account" } },
      // Nothing here uses the tokens of Google. A copy of the database shouldn't open anything there either.
      account: { encryptOAuthTokens: true },
      // When not even the way back is known any more, for example after ten minutes at Google.
      onAPIError: { errorURL: `${env().SITE_URL}/sign-in` },
    }),
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async ({ id }) => {
          await leave(db, id).catch((error: unknown) => {
            if (!(error instanceof Expected)) throw error;
            throw new APIError("CONFLICT", { code: error.code, message: error.code });
          });
        },
      },
      // An account counts as proof of its address, so one that Google never confirmed doesn't open any.
      // Every new account comes through here, also one that a way to sign in of yours makes.
      validateUserInfo: ({ user, source }) => {
        if (source.method === "oauth" && !user.emailVerified) return { error: "email_not_verified" };
        return source.action === "create-user" && !mayJoin(user.email ?? "") ? { error: CLOSED } : undefined;
      },
    },
    // For five minutes after signing in, deleting the account doesn't need the password again.
    session: { freshAge: FRESH },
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
    advanced: {
      ipAddress: { trustedProxies: trustedProxies() },
      // Said aloud: the service stops asking where a request comes from when it finds a setting with the name TEST.
      disableOriginCheck: false,
    },
    telemetry: { enabled: false },
  } satisfies BetterAuthOptions;
}
