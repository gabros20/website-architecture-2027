import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { user } from "../account/tables.server.ts";

/** `userId` is whoever asks, never something from the form. */
export const rename = (db: Db, userId: string, name: string) =>
  db.update(user).set({ name }).where(eq(user.id, userId));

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
