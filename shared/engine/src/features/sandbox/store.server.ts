import { setTimeout as sleep } from "node:timers/promises";
import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import type { Db, Tx } from "../../server/db.server.ts";
import { boxOf, type Box, type Look } from "../../server/sandbox.server.ts";
import type { Model } from "../chat/model.ts";
import { runs } from "../chat/tables.server.ts";
import { Later, shortened, type Asker } from "../chat/tool.server.ts";
import { answerCall } from "../runs/store.server.ts";
import { operations } from "../runs/tables.server.ts";
import { commands } from "./tables.server.ts";

/** The longest a command may take. */
export const MINUTES = 10;
/** So long an answer waits for it with its server. After that it sleeps, and the clock looks how far it is. */
const PATIENCE = 15;
/** So much of what a command printed. Most of it is the end, where errors are, and a little the beginning: with a
 * hundred errors only the first one says what is wrong. */
const [ROOM, END] = [15_000, 12_000];

type Command = typeof commands.$inferSelect;
/** Makes the result for the model. It runs once for each command, in the transaction that forgets it. */
export type Ending = (tx: Tx, command: Command, look: Required<Look>) => Promise<unknown>;
export type Endings = Record<string, Ending>;
export interface How {
  boxes?: (name: string) => Box;
  /** Seconds before an answer goes to sleep. */
  patience?: number;
  /** The model that looks at pictures. */
  eyes?: () => Model | undefined;
}

export const tellOf = ({ code, out }: Required<Look>) => ({
  code,
  output: shortened(out, ROOM, END),
  ...(code === 124 && { note: `It was stopped after ${MINUTES} minutes.` }),
});

/** Every tool that starts commands names its ending here. */
export const plain: Endings = { run: (_, __, look) => Promise.resolve(tellOf(look)) };

interface Wish {
  box: string;
  command: string;
  open?: boolean;
  kind?: string;
  /** Gets the box ready. A call that goes on after a crash finds its command and doesn't do it again. */
  before?: () => Promise<unknown>;
}

/** Runs a command for a call. A short one gives its result at once. For a long one the answer goes to sleep. */
export async function runFor(
  { db, key, signal }: Asker,
  { box: name, command, open = false, kind = "run", before }: Wish,
  endings: Endings,
  { boxes = boxOf, patience = PATIENCE }: How = {},
) {
  const [known] = await db.select().from(commands).where(eq(commands.key, key));
  if (!known) {
    await before?.();
    const ref = await boxes(name).start(command, { seconds: MINUTES * 60, open });
    const until = new Date(Date.now() + (MINUTES + 1) * 60_000);
    const runId = key.slice(0, key.indexOf(":"));
    await db.insert(commands).values({ key, runId, box: name, ref, kind, until });
  }
  const end = Date.now() + patience * 1000;
  for (let wait = 30; Date.now() < end; wait = Math.min(wait * 2, 500)) {
    signal.throwIfAborted();
    const result = await db.transaction((tx) => finish(tx, key, endings, boxes));
    if (result) return result.told;
    await sleep(wait);
  }
  return new Later(() => Promise.resolve(), true);
}

/** The result, when the command has ended. The row is locked, so two servers never make two results. */
async function finish(tx: Tx, key: string, endings: Endings, boxes: (name: string) => Box, now = new Date()) {
  const [row] = await tx.select().from(commands).where(eq(commands.key, key)).for("update", { skipLocked: true });
  if (!row) return undefined;
  const late = row.until < now;
  const look: Look = await boxes(row.box)
    .look(row.ref)
    .catch((error: unknown) => {
      if (!late) throw error;
      return { out: "The sandbox doesn't answer." };
    });
  // The sandbox ends every command in time. This is for one that no longer does.
  const code = look.code ?? (late ? 137 : undefined);
  if (code === undefined) return undefined;
  const told = await endings[row.kind]!(tx, row, { ...look, code });
  await tx.delete(commands).where(eq(commands.key, key));
  return { told };
}

const ACTIVE = ["working", "waiting", "away"] as const;

/** For the clock: brings results to the answers that sleep, and ends commands that nobody waits for any more. True
 * while there are some left. With a run it looks only at its commands. */
export async function lookAll(db: Db, endings: Endings, { boxes = boxOf, now = new Date(), runId = "" } = {}) {
  const all = await db
    .select({ key: commands.key, run: commands.runId, active: inArray(runs.status, [...ACTIVE]) })
    .from(commands)
    .innerJoin(runs, eq(runs.id, commands.runId))
    .leftJoin(operations, and(eq(operations.runId, runs.id), sql`${operations.callId} = substr(${commands.key}, 38)`))
    .where(
      and(
        runId ? eq(commands.runId, runId) : undefined,
        // While the answer still has a server, it waits there.
        or(eq(operations.status, "away"), notInArray(runs.status, [...ACTIVE])),
      ),
    );
  const one = async ({ key, run, active }: (typeof all)[number]) => {
    if (!active) {
      const [row] = await db.delete(commands).where(eq(commands.key, key)).returning();
      if (row) await boxes(row.box).kill(row.ref);
      return false;
    }
    return db.transaction(async (tx) => {
      const result = await finish(tx, key, endings, boxes, now);
      if (!result) return true;
      const seen = { strangers: true, private: false };
      await answerCall(tx, run, key, { text: JSON.stringify(result.told), seen });
      return false;
    });
  };
  const left = await Promise.all(
    all.map((command) =>
      one(command).catch((error: unknown) => {
        // The sandbox doesn't answer. The next look tries again.
        console.error(error);
        return true;
      }),
    ),
  );
  return left.includes(true);
}
