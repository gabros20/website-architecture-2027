import type { Db, Tx } from "../../server/db.server.ts";
import { webhooks } from "./tables.server.ts";

/** Does the work once for each id, which begins with the name of the service. It writes with `tx`, so the work and the id are saved together or not at all. */
export const once = (db: Db, id: string, work: (tx: Tx) => Promise<void>) =>
  db.transaction(async (tx) => {
    const fresh = await tx.insert(webhooks).values({ id }).onConflictDoNothing().returning();
    if (fresh.length) await work(tx);
  });
