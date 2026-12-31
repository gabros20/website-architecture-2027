import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { later } from "../jobs/store.server.ts";

/** What somebody said to an agent is in another database, so it doesn't go with the account by itself. */
export async function forgetTalks(db: Db, userId: string) {
  if (env().AGENT_URL) await later(db, "forgetTasks", { userId });
}
