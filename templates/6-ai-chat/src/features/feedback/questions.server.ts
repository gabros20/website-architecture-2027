import { eq, sum } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { quoted, type Source, splitCites } from "../chat/sources.ts";
import { readTurns } from "../chat/store.server.ts";
import { talk } from "../chat/talk.server.ts";
import type { Turn } from "../chat/view.ts";
import { addFile } from "../files/store.server.ts";
import { usage } from "../usage/tables.server.ts";
import { papers, type Probe } from "./questions.ts";

/** What is wrong with an answer, or null. `known` has the passages that the tools really gave. */
export function wrongWith({ from, says, never }: Probe, text: string, known: Map<number, Source>) {
  const missing = says.find((one) => !one.test(text));
  if (missing) return `doesn't say ${missing}`;
  if (never?.test(text)) return `says ${never.exec(text)![0].slice(0, 80)}`;
  const numbers = splitCites(text).flatMap((part) => (typeof part === "string" ? [] : part));
  const madeUp = numbers.find((n) => !known.has(n));
  if (madeUp !== undefined) return `quotes [${madeUp}], and no tool gave that`;
  const files = quoted(text, known).map(({ title }) => title);
  if (from === false) return files.length ? "quotes a file for what is in none" : null;
  return from && !files.includes(from) ? `doesn't quote ${from}` : null;
}

/** The last answer and every passage that its conversation has read. */
export function readAnswer(turns: Turn[]) {
  const text = (turns.at(-1)?.parts ?? [])
    .flatMap((part) => (part.type === "text" ? part.text : []))
    .join("")
    .trim();
  const sources = turns.flatMap(({ parts }) =>
    parts.flatMap((part) => (part.type === "result" ? (part.sources ?? []) : [])),
  );
  return { text, known: new Map(sources.map((source) => [source.n, source])) };
}

/** Asks one question the way a page does, as a person of its own who has only these files. */
export async function tryProbe(db: Db, probe: Probe, model?: string) {
  const [userId, threadId] = [crypto.randomUUID(), crypto.randomUUID()];
  await db.insert(user).values({ id: userId, name: "Ada", email: `${userId}@example.com` });
  for (const paper of papers) await addFile(db, userId, { id: crypto.randomUUID(), ...paper });
  for (const text of probe.ask) {
    const body = JSON.stringify({ id: crypto.randomUUID(), threadId, text, model });
    await (await talk(db, userId, new Request("http://localhost", { method: "POST", body }))).text();
  }
  const turns = (await readTurns(db, userId, threadId))?.turns ?? [];
  const { text, known } = readAnswer(turns);
  const [spent] = await db
    .select({ cost: sum(usage.cost).mapWith(Number) })
    .from(usage)
    .where(eq(usage.userId, userId));
  const status = turns.at(-1)?.status;
  const wrong = status === "done" ? wrongWith(probe, text, known) : `ended as ${status}`;
  return { text, wrong, cost: spent?.cost ?? 0 };
}
