// What happens before an account is deleted. Every features/<name>/leaving.server.ts has a line here, and each of its
// exports is a Leaving. What goes with the account by itself needs none: the database deletes it.
import type { Db } from "./db.server.ts";

/** An Expected problem keeps the account, and the page says why. */
export type Leaving = (db: Db, userId: string) => Promise<void>;
export * from "../features/reservations/leaving.server.ts"; // example
