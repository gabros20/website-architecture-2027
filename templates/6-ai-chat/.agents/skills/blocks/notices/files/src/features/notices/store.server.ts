import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Notice } from "./notice.ts";
import { notices } from "./tables.server.ts";

/** Call it with the transaction of the change. Leave out whoever made the change: people know what they did. */
export async function notify(db: Db, userIds: string[], what: Notice) {
  if (userIds.length > 0) await db.insert(notices).values(userIds.map((userId) => ({ userId, what })));
}

/** The number on the bell. It stops counting at 100, so it stays fast for somebody who never looks. */
export async function unread(db: Db, userId: string) {
  const some = db
    .select({ id: notices.id })
    .from(notices)
    .where(and(eq(notices.userId, userId), isNull(notices.readAt)))
    .limit(100);
  return db.$count(some.as("some"));
}

export const noticesOf = (db: Db, userId: string) =>
  db
    .select({ id: notices.id, what: notices.what, readAt: notices.readAt, createdAt: notices.createdAt })
    .from(notices)
    .where(eq(notices.userId, userId))
    .orderBy(desc(notices.createdAt), desc(notices.id))
    .limit(30);

/** Marks everything up to `newest` as read, the first notice the person was looking at. */
export async function markRead(db: Db, userId: string, newest: string) {
  const seen = db
    .select({ at: notices.createdAt })
    .from(notices)
    .where(and(eq(notices.id, newest), eq(notices.userId, userId)));
  await db
    .update(notices)
    .set({ readAt: sql`now()` })
    .where(and(eq(notices.userId, userId), isNull(notices.readAt), lte(notices.createdAt, sql`(${seen})`)));
}
