import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { account } from "./tables.server.ts";

/** Whoever came with Google has none, until they choose one. */
export async function hasPassword(db: Db, userId: string) {
  return (await db.$count(account, and(eq(account.userId, userId), eq(account.providerId, "credential")))) > 0;
}
