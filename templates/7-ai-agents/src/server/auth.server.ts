import { getRequest } from "@tanstack/react-start/server";
import { betterAuth } from "better-auth";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { appLogin } from "../features/apps/login.server.ts";
import { disconnectApps } from "../features/apps/store.server.ts";
import { authOptions, googleKeys } from "./auth-options.server.ts";
import { type Db, getDb } from "./db.server.ts";
import { mailWorks, sendMail } from "./mail.server.ts";

const create = (db: Db) => {
  const options = authOptions(db, { send: mailWorks() ? sendMail : undefined, google: googleKeys() });
  const { emailAndPassword } = options;
  return betterAuth({
    ...options,
    emailAndPassword: {
      ...emailAndPassword,
      // Whoever gets their account back also throws out the apps that somebody else let in.
      onPasswordReset: async (data) => {
        await emailAndPassword.onPasswordReset?.(data);
        await disconnectApps(db, data.user.id);
      },
    },
    // Mail goes out after the answer. Waiting for it would show who has an account: only they get one.
    advanced: {
      ...options.advanced,
      backgroundTasks: {
        handler: (work) => (getRequest() as { waitUntil?: (work: Promise<unknown>) => void }).waitUntil?.(work),
      },
    },
    plugins: [
      ...appLogin(),
      tanstackStartCookies(), // has to stay last
    ],
  });
};

let current: { db: Db; auth: ReturnType<typeof create> } | undefined;

/** The login, on the database connection of the moment. */
export async function getAuth() {
  const db = await getDb();
  if (current?.db !== db) current = { db, auth: create(db) };
  return current.auth;
}
