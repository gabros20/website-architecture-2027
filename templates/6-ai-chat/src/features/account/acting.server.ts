import type { Db } from "../../server/db.server.ts";
import * as halts from "../../server/halts.ts";
import * as leaving from "../../server/leaving.ts";
import * as stops from "../../server/stops.ts";

/** Whether this person may act at the moment. Ask it wherever something works in their name without their login: for an
 * API key, a connected app, a schedule. A login asks by itself. */
export async function mayAct(db: Db, userId: string) {
  for (const hasToStop of Object.values<stops.Stop>(stops)) if (await hasToStop(db, userId)) return false;
  return true;
}

/** For whoever stops somebody, in the same transaction: their work that runs somewhere else ends too. */
export async function halt(db: Db, userId: string) {
  for (const end of Object.values<halts.Halt>(halts)) await end(db, userId);
}

/** Runs before an account is deleted. All of it or nothing: when one feature says no, the others keep what they had. */
export const leave = (db: Db, userId: string) =>
  db.transaction(async (tx) => {
    for (const go of Object.values<leaving.Leaving>(leaving)) await go(tx, userId);
  });
