import { and, asc, cosineDistance, count, desc, eq, gte, inArray, sql, sum } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import type { Embedder } from "../../server/embed.server.ts";
import { user } from "../account/tables.server.ts";
import { cut } from "./cut.ts";
import type { About } from "./kinds.ts";
import { meaningOf, readMeanings } from "./meaning.server.ts";
import { files, passages, plain } from "./tables.server.ts";

/** What one person may keep. */
const FILES = 200;
const LETTERS = 20_000_000;
/** How many passages one file may have. */
const PASSAGES = 20_000;

export interface NewFile {
  /** Made by the browser. Sending the same file twice, after a lost connection, adds it once. */
  id: string;
  name: string;
  pages: string[];
  about?: About;
}

/** Postgres refuses the character 0, and the others mean nothing in a text. */
// oxlint-disable-next-line no-control-regex
const clean = (text: string) => text.toWellFormed().replace(/[\0-\x08\x0b-\x1f\x7f]/g, "");

/** Adds the text of a file, cut into passages. From here on words find it. `readMeanings` does the rest. */
export async function addFile(db: Db, userId: string, { id, name, pages, about }: NewFile) {
  const cuts = cut(pages.map((page) => clean(page.replaceAll("\r\n", "\n"))));
  if (!cuts.length) throw new Expected("fileEmpty");
  if (cuts.length > PASSAGES) throw new Expected("fileLong");
  const letters = pages.reduce((all, page) => all + page.length, 0);
  await db.transaction(async (tx) => {
    // Locked, so two files at once can't both take the last place.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
    // The answer to the first try got lost. It is no second file, so there is no question whether one more fits.
    const [there] = await tx
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.userId, userId), eq(files.id, id)));
    if (there) return;
    const [now] = await tx
      .select({ files: count(), letters: sum(files.letters).mapWith(Number) })
      .from(files)
      .where(eq(files.userId, userId));
    if (now!.files >= FILES || (now!.letters ?? 0) + letters > LETTERS) throw new Expected("filesFull");
    const title = clean(name).replace(/\s+/g, " ").trim().slice(0, 200) || "file";
    const [added] = await tx
      .insert(files)
      .values({ id, userId, name: title, pages: pages.length, letters, about })
      .onConflictDoNothing()
      .returning({ id: files.id });
    if (!added) return;
    for (let i = 0; i < cuts.length; i += 1000)
      await tx
        .insert(passages)
        .values(cuts.slice(i, i + 1000).map((c, j) => ({ ...c, fileId: id, userId, place: i + j })));
  });
}

export const listFiles = (db: Db, userId: string) =>
  db
    .select({ id: files.id, name: files.name, pages: files.pages, about: files.about, createdAt: files.createdAt })
    .from(files)
    .where(eq(files.userId, userId))
    .orderBy(desc(files.createdAt), asc(files.name));

/** Which of these files are this person's, for the model. */
export const namesOf = async (db: Db, userId: string, ids: string[]) =>
  ids.length
    ? db
        .select({ file: files.id, name: files.name, pages: files.pages })
        .from(files)
        .where(and(eq(files.userId, userId), inArray(files.id, ids)))
        .orderBy(asc(files.name))
    : [];

/** Its passages and their meanings go with it. */
export const removeFile = (db: Db, userId: string, id: string) =>
  db.delete(files).where(and(eq(files.id, id), eq(files.userId, userId)));

const columns = {
  id: passages.id,
  file: passages.fileId,
  title: files.name,
  place: passages.place,
  page: passages.page,
  heading: passages.heading,
  text: passages.text,
};

/** Passages of a file in their order. Undefined when there is no such file, or it is somebody else's. */
export async function readFrom(db: Db, userId: string, id: string, from: number, many: number) {
  const [file] = await db
    .select({ id: files.id, name: files.name, pages: files.pages, about: files.about })
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, userId)));
  if (!file) return undefined;
  const rows = await db
    .select(columns)
    .from(passages)
    .innerJoin(files, eq(files.id, passages.fileId))
    .where(and(eq(passages.fileId, id), eq(passages.userId, userId), gte(passages.place, from)))
    .orderBy(asc(passages.place))
    .limit(many + 1);
  return { ...file, passages: rows.slice(0, many), next: rows[many]?.place };
}

/**
 * The words of a question, as Postgres searches for them: each in the forms of both languages and without accents, and
 * any of them is enough. Words that are a filler in one language, such as "the" or "hogy", are left out.
 */
const wordsOf = (question: string) => sql`(
  select string_agg('''' || replace(replace(form.lexeme, '\\', ''), '''', '''''') || '''', ' | ')::tsquery
  from unnest(to_tsvector('simple', ${question})) as word,
    unnest(to_tsvector('english', word.lexeme) || to_tsvector('hungarian', word.lexeme)
      || to_tsvector('hungarian', ${plain(sql`word.lexeme`)})) as form
  where length(to_tsvector('english', word.lexeme)) > 0 and length(to_tsvector('hungarian', word.lexeme)) > 0)`;

/** How deep each of the two searches looks before they are put together. */
const DEEP = 40;

/** The passages of a person that fit a question best, by its words and by its meaning. */
export async function search(db: Db, userId: string, question: string, embedder?: Embedder, many = 8) {
  // Younger files are being read right now, by the request that added them.
  if (embedder) await readMeanings(db, userId, embedder, { rounds: 1, age: 120 });
  const meaning = embedder && (await meaningOf(db, userId, embedder, question));
  const mine = eq(passages.userId, userId);
  const words = wordsOf(question);
  const [byWords, byMeaning] = await Promise.all([
    db
      .select({ id: passages.id })
      .from(passages)
      .where(and(mine, sql`${passages.words} @@ ${words}`))
      .orderBy(desc(sql`ts_rank(${passages.words}, ${words})`), asc(passages.id))
      .limit(DEEP),
    meaning
      ? db
          .select({ id: passages.id })
          .from(passages)
          .where(and(mine, eq(passages.readBy, embedder.id)))
          .orderBy(cosineDistance(passages.meaning, meaning), asc(passages.id))
          .limit(DEEP)
      : [],
  ]);
  // Being high in either list counts, being in both counts more. Their own numbers can't be compared with each other.
  const score = new Map<number, number>();
  for (const list of [byWords, byMeaning])
    for (const [rank, { id }] of list.entries()) score.set(id, (score.get(id) ?? 0) + 1 / (60 + rank));
  const best = [...score]
    .toSorted((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, many)
    .map(([id]) => id);
  if (!best.length) return [];
  const rows = await db
    .select(columns)
    .from(passages)
    .innerJoin(files, eq(files.id, passages.fileId))
    .where(and(mine, inArray(passages.id, best)));
  return rows.toSorted((a, b) => best.indexOf(a.id) - best.indexOf(b.id));
}
