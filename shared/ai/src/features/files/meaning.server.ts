import { and, asc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Embedder } from "../../server/embed.server.ts";
import { costOf, tokensIn } from "../usage/cost.ts";
import { pay } from "../usage/pay.server.ts";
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
  const paid = await pay(db, userId, id, cost(tokensIn(texts.join(""))), async () => {
    const { meanings, tokens } = await embed(texts, as);
    return { got: meanings, tokens, cost: cost(tokens) };
  });
  return paid.ok ? paid.got : undefined;
}

export const meaningOf = async (db: Db, userId: string, embedder: Embedder, question: string) =>
  (await meaningsOf(db, userId, embedder, [question], "question"))?.[0];

/**
 * Reads the passages of a person that no model has read yet, or another one than now. Stopping halfway loses nothing:
 * words find a passage from the start, and the next search goes on here. Two at the same moment pay twice for the same
 * hundred passages. That is a fraction of a cent, and cheaper than a lock that a crash leaves behind.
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
