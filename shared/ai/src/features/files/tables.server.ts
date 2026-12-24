import { sql, type SQL } from "drizzle-orm";
import { bigint, customType, halfvec, index, integer, json, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { About } from "./kinds.ts";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const owner = text("user_id")
  .notNull()
  .references(() => user.id, { onDelete: "cascade" });

/** How long the list of numbers is that stands for a meaning. Another length needs a migration, and all files again. */
export const DIMENSIONS = 1024;

/** The text of a file somebody added. The file itself stays with its owner. */
export const files = pgTable(
  "files",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    name: text().notNull(),
    pages: integer().notNull(),
    letters: integer().notNull(),
    /** What a picture shows, or where a page is from. */
    about: json().$type<About>(),
    createdAt: created,
  },
  (t) => [index().on(t.userId)],
);

/** The same words without accents, because people often type them that way. */
export const plain = (column: SQL) => sql`regexp_replace(normalize(${column}, NFD), '[\\u0300-\\u036f]', '', 'g')`;
const words = sql`(${sql.raw("heading")} || ' ' || ${sql.raw("text")})`;

/** Its pieces. Every search asks for `userId`, so it stands here too and not only in `files`. */
export const passages = pgTable(
  "passages",
  {
    /** The model quotes a passage by this number. */
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    userId: owner,
    place: integer().notNull(),
    page: integer().notNull(),
    heading: text().notNull(),
    text: text().notNull(),
    /** For finding words, in every language of the app. `wordsOf` in the store asks the same way. */
    words: tsvector()
      .notNull()
      .generatedAlwaysAs(
        sql`to_tsvector('english', ${words}) || to_tsvector('hungarian', ${words}) || to_tsvector('hungarian', ${plain(words)})`,
      ),
    /** For finding meanings. Empty until a model has read it. */
    meaning: halfvec({ dimensions: DIMENSIONS }),
    /** Which model read it. Numbers of two models can't be compared. */
    readBy: text("read_by"),
  },
  // No index for meanings on purpose. A search compares the passages of one person, which misses nothing: 100,000 of them
  // took 0.14 seconds, 0.35 on a single core. One large collection that everybody shares needs an index (HNSW).
  (t) => [index().on(t.fileId, t.place), index().on(t.userId), index().using("gin", t.words)],
);
