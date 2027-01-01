import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { callers, RIGHTS, type Right } from "./tables.server.ts";

export interface Caller {
  name: string;
  may: Right[];
  /** Null: every agent. */
  agents: string[] | null;
  /** Whose tasks these are: the caller itself, or a person it asks for. */
  owner: string;
}

/** The caller that stands for everybody on the website. */
export const VISITORS = "visitors";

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
  const { name, may, agents } = row;
  if (person === null) return { name, may, agents, owner: name };
  if (!may.includes("for")) throw new Expected("notAllowed", "This key may not ask for somebody else");
  if (!PERSON.test(person)) throw new Expected("wrong", "For: only letters, digits and . _ @ : + -");
  // A name has no slash, so nobody can end up with the tasks of another caller.
  return { name, may, agents, owner: `${name}/${person}` };
}

/** What a key is meant for. Null: everything there is. */
export interface For {
  agents?: string[] | null;
  apps?: string[] | null;
}

/** Whether a caller may give work to this agent. What it has already, it may read, stop and delete in any case. */
export function mayAsk({ agents }: Pick<Caller, "agents">, agent: string) {
  if (agents && !agents.includes(agent)) throw new Expected("notAllowed", `This key is not for the agent ${agent}`);
}

/** The apps that work for this owner may reach. Asked anew on every turn, so a change counts for what is under way. */
export async function appsOf(db: Db, owner: string) {
  const [row] = await db
    .select({ apps: callers.apps })
    .from(user)
    .innerJoin(callers, eq(callers.name, user.caller))
    .where(eq(user.id, owner));
  return row ? row.apps : [];
}

/** Gives a caller a key, or a new one in the place of the old one. */
export async function setKey(
  db: Db,
  name: string,
  key: string,
  may: Right[],
  dollars: number,
  { agents = null, apps = [] }: For = {},
) {
  if (!/^[a-z0-9-]{1,40}$/.test(name)) throw new Error("A name has small letters, digits and -");
  // `day:everybody` is the limit of the whole service.
  if (name === "everybody") throw new Error('No key can be called "everybody"');
  const row = { hash: hash(key), may, dollars, agents, apps };
  const set = { ...row, createdAt: new Date() };
  await db
    .insert(callers)
    .values({ name, ...row })
    .onConflictDoUpdate({ target: callers.name, set });
}

/** Changes what a key is for. The key itself stays. */
export const changeKey = async (db: Db, name: string, change: For & { may?: Right[]; dollars?: number }) =>
  (await db.update(callers).set(change).where(eq(callers.name, name)).returning()).length > 0;

export const newKey = () => `agent_${randomBytes(32).toString("base64url")}`;

export const takeKey = async (db: Db, name: string) =>
  (await db.update(callers).set({ hash: null }).where(eq(callers.name, name)).returning()).length > 0;

/** The key from the settings, under this name. A new one there takes the place of the old one. */
export const FIRST = "main";
export async function setFirstKey(db: Db, key: string, dollars: number) {
  const [row] = await db.select().from(callers).where(eq(callers.name, FIRST));
  if (row?.hash !== hash(key) || row.dollars !== dollars)
    await setKey(db, FIRST, key, [...RIGHTS], dollars, { apps: null });
}
