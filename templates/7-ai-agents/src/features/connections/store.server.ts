import { createHash } from "node:crypto";
import type { ListToolsResult, MCPClient } from "@ai-sdk/mcp";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import { visible } from "../../lib/storable.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { rules } from "../runs/tables.server.ts";
import { finishLogin, opened, reach, sealed, SignIn, changeSecret, type Connection } from "./client.server.ts";
import type { Mode } from "./connection.ts";
import { connections, connectionTools } from "./tables.server.ts";

const MOST = 20;
/** Every tool that is on costs tokens with each question, and makes it harder to choose the right one. */
const MOST_ON = 40;
const MOST_TOOLS = 200;
const SECONDS = 20;

const inTime = () => AbortSignal.timeout(SECONDS * 1000);

async function mine(db: Db, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(connections)
    .where(and(eq(connections.userId, userId), eq(connections.id, id)));
  if (!row) throw new Expected("noConnection");
  return row;
}

/** What somebody has seen of a tool when they say what it may do. */
const seenAs = ({ about, input }: Pick<typeof connectionTools.$inferSelect, "about" | "input">) =>
  createHash("sha256")
    .update(JSON.stringify([about, input]))
    .digest("base64url");

export async function listConnections(db: Db, userId: string) {
  const { id, name, url, status } = connections;
  const rows = await db
    .select({ id, name, url, status })
    .from(connections)
    .where(eq(connections.userId, userId))
    .orderBy(asc(connections.createdAt));
  const tools = rows.length
    ? await db
        .select({
          connectionId: connectionTools.connectionId,
          name: connectionTools.name,
          about: connectionTools.about,
          input: connectionTools.input,
          reads: connectionTools.reads,
          mode: connectionTools.mode,
          changed: connectionTools.changed,
        })
        .from(connectionTools)
        .where(
          inArray(
            connectionTools.connectionId,
            rows.map((row) => row.id),
          ),
        )
        .orderBy(asc(connectionTools.name))
    : [];
  const shown = tools.map(({ input, ...tool }) => ({ ...tool, seen: seenAs({ about: tool.about, input }) }));
  return rows.map((row) => ({ ...row, tools: shown.filter((tool) => tool.connectionId === row.id) }));
}

/** "mcp.linear.app" → "linear". */
const nameOf = (host: string) => {
  const parts = host.split(".");
  return (
    (/^[\d.[]/.test(host) ? "service" : (parts.at(-2) ?? host)).replace(/[^a-z0-9]/g, "").slice(0, 20) || "service"
  );
};

/** Adds a service. Answers with the address of its login when it has one. */
export async function connect(db: Db, userId: string, address: string, token: string | undefined, back: string) {
  const url = new URL(address);
  url.hash = "";
  // It would ask itself, and that would ask itself again.
  if (url.origin === new URL(env().SITE_URL).origin) throw new Expected("connectionOwn");
  const known = await db.select().from(connections).where(eq(connections.userId, userId));
  if (known.length >= MOST) throw new Expected("connectionsFull");
  if (known.some((row) => row.url === url.href)) throw new Expected("connected");
  const names = new Set(known.map((row) => row.name));
  const base = nameOf(url.hostname);
  let name = base;
  for (let i = 2; names.has(name); i++) name = `${base}${i}`;
  const id = crypto.randomUUID();
  const [row] = await db
    .insert(connections)
    .values({ id, userId, name, url: url.href, status: "signIn", secret: sealed({ id, userId }, { token, back }) })
    .onConflictDoNothing()
    .returning();
  // A second click was faster.
  if (!row) throw new Expected("connected");
  try {
    return await look(db, row);
  } catch (error) {
    await db.delete(connections).where(eq(connections.id, id));
    throw error;
  }
}

/** Asks a service again what it offers. Also the way to log in again. */
export async function lookAgain(db: Db, userId: string, id: string, back: string) {
  const row = await mine(db, userId, id);
  await changeSecret(db, row, (now) => ({ ...now, back }));
  return look(db, row);
}

async function look(db: Db, row: Connection): Promise<{ go?: string }> {
  try {
    const found = await reach(db, row, inTime(), everyTool);
    await keep(db, row, found);
    return {};
  } catch (error) {
    if (error instanceof SignIn) {
      await db.update(connections).set({ status: "signIn" }).where(eq(connections.id, row.id));
      if (error.go) return { go: error.go };
      throw new Expected("needsToken");
    }
    if (error instanceof Refused) throw new Expected("notReachable");
    console.error(error);
    throw new Expected("notReachable");
  }
}

async function everyTool(client: MCPClient) {
  const all: ListToolsResult["tools"] = [];
  let cursor: string | undefined;
  do {
    const page = await client.listTools({ params: cursor ? { cursor } : {}, options: { signal: inTime() } });
    all.push(...page.tools);
    cursor = page.nextCursor;
  } while (cursor && all.length < MOST_TOOLS);
  return all.slice(0, MOST_TOOLS);
}

/** They could tell the model something that the person doesn't read. */
const plain = (text: string, most: number) => visible(text).slice(0, most);

/** The parts of a schema that every model accepts. One tool with something else would make all questions fail. */
function schemaOf(given: Record<string, unknown>) {
  const { properties = {}, required, additionalProperties, $defs, definitions } = given;
  const parts = { required, additionalProperties, $defs, definitions };
  const schema = {
    type: "object",
    properties,
    ...Object.fromEntries(Object.entries(parts).filter(([, v]) => v != null)),
  };
  const text = JSON.stringify(schema);
  return text.length > 20_000 ? undefined : (JSON.parse(plain(text, 20_000)) as Record<string, unknown>);
}

/** Saves what a service offers. New tools are off. One that changed goes off, and what is gone goes away. */
const keep = (db: Db, row: Connection, found: ListToolsResult["tools"]) =>
  db.transaction(async (tx) => {
    await tx.select().from(connections).where(eq(connections.id, row.id)).for("update");
    const before = await tx.select().from(connectionTools).where(eq(connectionTools.connectionId, row.id));
    const now = new Map<string, typeof connectionTools.$inferInsert>();
    const calls = new Set<string>();
    for (const { name, description, inputSchema, annotations } of found) {
      const input = schemaOf(inputSchema);
      const call = `${row.name}_${name}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
      if (!input || calls.has(call)) continue;
      calls.add(call);
      const tool = {
        connectionId: row.id,
        name,
        call,
        about: plain(description ?? "", 2000),
        input,
        reads: annotations?.readOnlyHint === true,
      };
      const old = before.find((t) => t.name === name);
      const same = old && old.about === tool.about && JSON.stringify(old.input) === JSON.stringify(input);
      const wasOn = old && (old.mode !== "off" || old.changed);
      now.set(name, { ...tool, mode: same ? old.mode : "off", changed: same ? old.changed : !!wasOn });
    }
    const other = before.filter((old) => now.get(old.name)?.mode !== old.mode).map((old) => old.call);
    await forget(tx, row.userId, other);
    await tx.delete(connectionTools).where(eq(connectionTools.connectionId, row.id));
    if (now.size) await tx.insert(connectionTools).values([...now.values()]);
    await tx.update(connections).set({ status: "ready" }).where(eq(connections.id, row.id));
  });

/** "Don't ask me again" was about the tool as it was. */
const forget = async (db: Db, userId: string, calls: string[]) => {
  if (calls.length) await db.delete(rules).where(and(eq(rules.userId, userId), inArray(rules.tool, calls)));
};

interface Choice {
  id: string;
  name: string;
  mode: Mode;
  /** From the list. A page that is open since yesterday may show what the tool said then. */
  seen: string;
}
export async function setMode(db: Db, userId: string, { id, name, mode, seen }: Choice) {
  await db.transaction(async (tx) => {
    const row = await mine(tx, userId, id);
    // Two changes at once would otherwise both count the same tools.
    await tx.select().from(connections).where(eq(connections.userId, userId)).for("update");
    const is = and(eq(connectionTools.connectionId, row.id), eq(connectionTools.name, name));
    const [tool] = await tx.select().from(connectionTools).where(is);
    if (!tool) throw new Expected("noConnection");
    if (mode !== "off") {
      if (seenAs(tool) !== seen) throw new Expected("changed");
      const others = (await toolsThatAreOn(tx, userId)).filter((one) => one.tool.call !== tool.call);
      if (others.length >= MOST_ON) throw new Expected("toolsFull");
    }
    await tx.update(connectionTools).set({ mode, changed: false }).where(is);
    await forget(tx, userId, [tool.call]);
  });
}

export async function disconnect(db: Db, userId: string, id: string) {
  await db.transaction(async (tx) => {
    const row = await mine(tx, userId, id);
    const tools = await tx.select().from(connectionTools).where(eq(connectionTools.connectionId, row.id));
    await forget(
      tx,
      userId,
      tools.map((tool) => tool.call),
    );
    await tx.delete(connections).where(eq(connections.id, row.id));
  });
}

export const toolsThatAreOn = (db: Db, userId: string) =>
  db
    .select({ connection: connections, tool: connectionTools })
    .from(connectionTools)
    .innerJoin(connections, eq(connections.id, connectionTools.connectionId))
    .where(and(eq(connections.userId, userId), ne(connectionTools.mode, "off")))
    .orderBy(asc(connectionTools.call));

/** After the login of a service. It names no connection, so its state has to match one of this person. */
export async function comeBack(db: Db, userId: string, answer: URLSearchParams) {
  const state = answer.get("state");
  const rows = await db.select().from(connections).where(eq(connections.userId, userId));
  const row = state ? rows.find((one) => opened(one).state === state) : undefined;
  if (!row) return { ok: false };
  const { back } = opened(row);
  try {
    if (answer.has("error") || !answer.has("code")) return { ok: false, back };
    await finishLogin(db, row, answer);
    await look(db, row);
    return { ok: true, back };
  } catch (error) {
    console.error(error);
    return { ok: false, back };
  } finally {
    // A code is good for one try.
    await changeSecret(db, row, ({ state: _, verifier: __, ...rest }) => rest);
  }
}

export const mustSignIn = (db: Db, id: string) =>
  db.update(connections).set({ status: "signIn" }).where(eq(connections.id, id));
