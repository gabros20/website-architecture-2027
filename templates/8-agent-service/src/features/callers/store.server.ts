import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { callers, RIGHTS, type Right } from "./tables.server.ts";

export interface Caller {
  name: string;
  may: Right[];
  /** Whose tasks these are: the caller itself, or a person it asks for. */
  owner: string;
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const PERSON = /^[\w.@:+-]{1,200}$/;

/** Who asks, from the key and the header "For". Nothing in a body ever says it. */
export async function whoAsks(db: Db, request: Request): Promise<Caller> {
  const key = /^Bearer (\S{20,200})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const [row] = key
    ? await db
        .select()
        .from(callers)
        .where(eq(callers.hash, hash(key)))
    : [];
  if (!row) throw new Expected("noKey");
  const person = request.headers.get("for");
  if (person === null) return { name: row.name, may: row.may, owner: row.name };
  if (!row.may.includes("for")) throw new Expected("notAllowed", "This key may not ask for somebody else");
  if (!PERSON.test(person)) throw new Expected("wrong", "For: only letters, digits and . _ @ : + -");
  // A name has no slash, so nobody can end up with the tasks of another caller.
  return { name: row.name, may: row.may, owner: `${row.name}/${person}` };
}

/** Gives a caller a key, or a new one in the place of the old one. */
export async function setKey(db: Db, name: string, key: string, may: Right[], dollars: number) {
  if (!/^[a-z0-9-]{1,40}$/.test(name)) throw new Error("A name has small letters, digits and -");
  const row = { hash: hash(key), may, dollars };
  const set = { ...row, createdAt: new Date() };
  await db
    .insert(callers)
    .values({ name, ...row })
    .onConflictDoUpdate({ target: callers.name, set });
}

export const newKey = () => `agent_${randomBytes(32).toString("base64url")}`;

export const takeKey = async (db: Db, name: string) =>
  (await db.update(callers).set({ hash: null }).where(eq(callers.name, name)).returning()).length > 0;

/** The key from the settings, under this name. A new one there takes the place of the old one. */
export const FIRST = "main";
export async function setFirstKey(db: Db, key: string, dollars: number) {
  const [row] = await db.select().from(callers).where(eq(callers.name, FIRST));
  if (row?.hash !== hash(key) || row.dollars !== dollars) await setKey(db, FIRST, key, [...RIGHTS], dollars);
}
