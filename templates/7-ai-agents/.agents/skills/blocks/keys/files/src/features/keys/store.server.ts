import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { apiKeys } from "./tables.server.ts";

// A fast hash is right here: the key is random and long, so there is nothing to guess.
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export interface NewKey {
  name: string;
  may: "read" | "write";
  /** So long it works. One that lies in an old backup or on a lost laptop ends by itself. */
  days?: number;
}

/** More than these nobody can keep an eye on. */
export const KEYS = 20;

/** Makes a key. This is the only time anybody sees it. */
export async function createKey(db: Db, userId: string, { name, may, days = 365 }: NewKey) {
  // The start of it lets people and secret scanners recognise a key that leaked.
  const key = `site_${randomBytes(32).toString("base64url")}`;
  await db.transaction(async (tx) => {
    // Two at once would both see that there is room.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
    if ((await tx.$count(apiKeys, eq(apiKeys.userId, userId))) >= KEYS) throw new Expected("tooManyKeys");
    await tx
      .insert(apiKeys)
      .values({ userId, name, may, endsAt: sql`now() + interval '1 day' * ${days}`, hash: hash(key) });
  });
  return key;
}

export const keysOf = (db: Db, userId: string) =>
  db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      may: apiKeys.may,
      createdAt: apiKeys.createdAt,
      endsAt: apiKeys.endsAt,
      usedAt: apiKeys.usedAt,
      isOver: sql<boolean>`${apiKeys.endsAt} <= now()`,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .orderBy(desc(apiKeys.createdAt), apiKeys.id);

/** False when this person has no such key. */
export async function deleteKey(db: Db, userId: string, id: string) {
  const gone = await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)))
    .returning({ id: apiKeys.id });
  return gone.length === 1;
}

/** Somebody gets their account back with a link from their mailbox. Whoever was in it may have made a key. */
export const dropKeys = (db: Db, userId: string) => db.delete(apiKeys).where(eq(apiKeys.userId, userId));

/** Whose key came with this request, or null: no key, one that is over, one that may not do this, or somebody who may
 * not act right now. `needs` is what the address is about to do. */
export async function personOf(db: Db, request: Request, needs: "read" | "write") {
  const key = /^Bearer (site_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) return null;
  const [row] = await db
    .select({
      id: apiKeys.id,
      userId: apiKeys.userId,
      may: apiKeys.may,
      isNoted: sql<boolean>`coalesce(${apiKeys.usedAt} > now() - interval '1 hour', false)`,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.hash, hash(key)), gt(apiKeys.endsAt, sql`now()`)));
  if (!row || (needs === "write" && row.may !== "write") || !(await mayAct(db, row.userId))) return null;
  if (!row.isNoted)
    await db
      .update(apiKeys)
      .set({ usedAt: sql`now()` })
      .where(eq(apiKeys.id, row.id));
  return row.userId;
}
