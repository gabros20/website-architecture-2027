import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import type { Mail } from "../../server/mail.server.ts";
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

/** A plugin for the login. Somebody was in the account of another person and asked for a new address. When the owner then
 * sets a new password, the two links in the mails would still work for an hour, and the second one gives the account
 * away. The service doesn't keep these links anywhere, so nothing can delete them: each one that is older than the
 * password is refused. */
export const freshLinks = () =>
  ({
    id: "fresh-links",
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
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;

/** For `user.changeEmail` of the login service. This mail goes to the address of today. After a click on its page the
 * service writes to the new one, with the mail that every new account gets. */
export const movable = (send: (mail: Mail) => Promise<void>) => ({
  enabled: true,
  sendChangeEmailConfirmation: ({ user: { email }, token }: { user: { email: string }; token: string }) =>
    send({
      to: email,
      subject: "Do you want to change your email address?",
      text: `Somebody asked to use another email address for your account. If it was you, go on here:\n\n${env().SITE_URL}/confirm-email?${new URLSearchParams({ token })}\n\nIf it wasn't you, change your password. Nothing has changed yet.`,
    }),
});
