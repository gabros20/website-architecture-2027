import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { later } from "../jobs/store.server.ts";

/** What an agent is doing for somebody runs in the service, and nobody there knows that they were suspended here. */
export async function endTalks(db: Db, userId: string) {
  if (env().AGENT_URL) await later(db, "stopTasks", { userId });
}
