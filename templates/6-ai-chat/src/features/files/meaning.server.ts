import { and, asc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Embedder } from "../../server/embed.server.ts";
import { costOf, tokensIn } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { hold, record, settle } from "../usage/store.server.ts";
import { files, passages } from "./tables.server.ts";

/** How many passages go to the model at once. */
const BATCH = 100;

/** Asks for meanings through the limits, like every call that costs money. Undefined when there is no budget or no
 * answer: the search then goes by words alone. */
async function meaningsOf(
  db: Db,
  userId: string,
  { id, price, embed }: Embedder,
  texts: string[],
  as: "question" | "text",
) {
  const cost = (fresh: number) =>
    costOf({ fresh, cached: 0, written: 0, output: 0 }, { input: price, cached: 0, written: 0, output: 0 });
  const held = await hold(db, userId, limitsOf(userId), cost(tokensIn(texts.join(""))));
  if (!held.ok) return undefined;
  const got = await embed(texts, as).catch((error: unknown) => console.error(error));
  // It never answered, so it cost nothing.
  if (!got) {
    await settle(db, held.id, 0);
    return undefined;
  }
  await db.transaction(async (tx) => {
    await settle(tx, held.id, cost(got.tokens));
    const row = { userId, model: id, fresh: got.tokens, cached: 0, written: 0, output: 0, reported: false };
    await record(tx, { ...row, cost: cost(got.tokens) });
  });
  return got.meanings;
}

export const meaningOf = async (db: Db, userId: string, embedder: Embedder, question: string) =>
  (await meaningsOf(db, userId, embedder, [question], "question"))?.[0];

/**
 * Reads the passages of a person that no model has read yet, or another one than now. Stopping halfway loses nothing:
 * words find a passage from the start, and the next search goes on here.
 */
export async function readMeanings(db: Db, userId: string, embedder: Embedder, { rounds = Infinity, age = 0 } = {}) {
  for (let round = 0; round < rounds; round++) {
    const rows = await db
      .select({ id: passages.id, name: files.name, heading: passages.heading, text: passages.text })
      .from(passages)
      .innerJoin(files, eq(files.id, passages.fileId))
      .where(
        and(
          eq(passages.userId, userId),
          or(isNull(passages.readBy), ne(passages.readBy, embedder.id)),
          lt(files.createdAt, sql`now() - interval '1 second' * ${age - 1}`),
        ),
      )
      .orderBy(asc(passages.id))
      .limit(BATCH);
    if (!rows.length) return;
    const texts = rows.map((r) => `${r.name}${r.heading && ` > ${r.heading}`}\n${r.text}`);
    const meanings = await meaningsOf(db, userId, embedder, texts, "text");
    if (!meanings) return;
    const read = JSON.stringify(rows.map((r, i) => ({ id: r.id, meaning: JSON.stringify(meanings[i]) })));
    await db.execute(sql`
      update ${passages} set meaning = new.meaning::halfvec, read_by = ${embedder.id}
      from json_to_recordset(${read}::json) as new(id bigint, meaning text) where ${passages.id} = new.id`);
  }
}
