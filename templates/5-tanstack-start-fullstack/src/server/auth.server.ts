import { getRequest } from "@tanstack/react-start/server";
import { betterAuth } from "better-auth";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { authOptions, googleKeys } from "./auth-options.server.ts";
import { type Db, getDb } from "./db.server.ts";
import { mailWorks, sendMail } from "./mail.server.ts";
import { letGo } from "../features/reservations/store.server.ts"; // example

const create = (db: Db) =>
  betterAuth({
    ...authOptions(db, {
      send: mailWorks() ? sendMail : undefined,
      google: googleKeys(),
      beforeLeaving: (userId) => letGo(db, userId), // example
    }),
    // Mail goes out after the answer. Waiting for it would show who has an account: only they get one.
    advanced: {
      backgroundTasks: {
        handler: (work) => (getRequest() as { waitUntil?: (work: Promise<unknown>) => void }).waitUntil?.(work),
      },
    },
    plugins: [tanstackStartCookies()], // has to stay last
  });

let current: { db: Db; auth: ReturnType<typeof create> } | undefined;

/** The login, on the database connection of the moment. */
export async function getAuth() {
  const db = await getDb();
  if (current?.db !== db) current = { db, auth: create(db) };
  return current.auth;
}
