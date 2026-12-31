import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { suspensions } from "./tables.server.ts";

/** For what works in somebody's name without a login: their API keys, apps and schedules stop too. */
export const isSuspended = async (db: Db, userId: string) =>
  (await db.$count(suspensions, eq(suspensions.id, userId))) > 0;
