import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { localeOf, localize } from "../../words/locales.ts";
import { profileMails } from "../../words/profile-mails.ts";
import { user } from "../account/tables.server.ts";

/** `userId` is whoever asks, never something from the form. */
export const rename = (db: Db, userId: string, name: string) =>
  db.update(user).set({ name }).where(eq(user.id, userId));

const Change = z.object({ updateTo: z.string(), userId: z.string(), iat: z.number() });
/** What a link for another address says. Nobody has checked yet who wrote it: the login service does that after us. */
function changeIn(token: unknown) {
  try {
    const [, said] = String(token).split(".");
    return Change.safeParse(JSON.parse(Buffer.from(said ?? "", "base64url").toString())).data;
  } catch {
    return undefined;
  }
}

/**
 * A plugin for the login: an address may change, five times in a minute at most, because each try sends a mail. The first
 * mail goes to the address of today. After a click on its page the service writes to the new one, with the mail that
 * every new account gets.
 *
 * It also refuses each link that is older than the password. Somebody was in the account of another person and asked for a
 * new address. When the owner then sets a new password, the two links would still work for an hour, and the second one
 * gives the account away. The service doesn't keep these links anywhere, so nothing can delete them.
 */
export const newAddress = (send: (mail: Mail) => Promise<void>) =>
  ({
    id: "new-address",
    init: () => ({
      options: {
        user: {
          changeEmail: {
            enabled: true,
            sendChangeEmailConfirmation: ({ user: { email }, newEmail, token }, request) => {
              // In the language of the page that asked.
              const locale = localeOf(URL.parse(request?.headers.get("referer") ?? "")?.pathname ?? "/");
              const link = `${env().SITE_URL}${localize("/new-email", locale)}?${new URLSearchParams({ token })}`;
              return send({ to: email, ...profileMails[locale].move(link, newEmail) });
            },
          },
        },
      },
    }),
    rateLimit: [{ pathMatcher: (path) => path === "/change-email", window: 60, max: 5 }],
    hooks: {
      before: [
        {
          matcher: ({ path }) => path === "/verify-email",
          handler: createAuthMiddleware(async ({ query, context }) => {
            const change = changeIn((query as { token?: unknown } | undefined)?.token);
            if (!change) return;
            const accounts = await context.internalAdapter.findAccounts(change.userId);
            const password = accounts.find(({ providerId }) => providerId === "credential");
            // A link knows whole seconds only.
            if (password && change.iat < Math.floor(Number(password.updatedAt) / 1000))
              throw new APIError("UNAUTHORIZED", { code: "INVALID_TOKEN", message: "Older than the password" });
            // Two people can ask for the same address. The database keeps it for the first, and the other hears so here.
            const holder = await context.internalAdapter.findUserByEmail(change.updateTo);
            if (holder && holder.user.id !== change.userId)
              throw new APIError("UNAUTHORIZED", { code: "INVALID_TOKEN", message: "The address has an account" });
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
