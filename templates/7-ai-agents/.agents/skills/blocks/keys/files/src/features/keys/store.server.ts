import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { apiKeys } from "./tables.server.ts";

// A fast hash is right here: the key is random and long, so there is nothing to guess.
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Makes a key. This is the only time anybody sees it. */
export async function createKey(db: Db, userId: string, name: string) {
  // The start of it lets people and secret scanners recognise a key that leaked.
  const key = `site_${randomBytes(32).toString("base64url")}`;
  await db.insert(apiKeys).values({ userId, name, hash: hash(key) });
  return key;
}

export const keysOf = (db: Db, userId: string) =>
  db
    .select({ id: apiKeys.id, name: apiKeys.name, createdAt: apiKeys.createdAt })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId));

/** False when this person has no such key. */
export async function deleteKey(db: Db, userId: string, id: string) {
  const gone = await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)))
    .returning({ id: apiKeys.id });
  return gone.length === 1;
}

/** Whose key came with this request, or null. Null also when that person may not act right now. */
export async function personOf(db: Db, request: Request) {
  const key = /^Bearer (site_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) return null;
  const [row] = await db
    .select({ userId: apiKeys.userId })
    .from(apiKeys)
    .where(eq(apiKeys.hash, hash(key)));
  return row && (await mayAct(db, row.userId)) ? row.userId : null;
}
