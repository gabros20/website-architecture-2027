import { desc, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { history } from "./tables.server.ts";

/** Call it in the transaction of the change. Only ids and words of the code. */
export const note = (tx: Db, line: Omit<typeof history.$inferInsert, "id" | "createdAt">) =>
  tx.insert(history).values(line);

/** What happened to one person or thing, the newest first. Ask who wants to know before you show it. */
export const historyOf = (db: Db, about: string) =>
  db
    .select()
    .from(history)
    .where(eq(history.about, about))
    .orderBy(desc(history.createdAt), desc(history.id))
    .limit(100);
