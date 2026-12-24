import { index, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { created, updated } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import type { Kind } from "./artifact.ts";

/** Something the assistant made: a text, a table, a chart or a page. It stays when its conversation is deleted. */
export const artifacts = pgTable(
  "artifacts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, { onDelete: "set null" }),
    title: text().notNull(),
    kind: text().$type<Kind>().notNull(),
    /** The newest one. */
    version: integer().default(1).notNull(),
    createdAt: created,
    updatedAt: updated,
  },
  (t) => [index().on(t.userId, t.updatedAt), index().on(t.threadId)],
);

/** Every version, never changed. Tables and charts are JSON. */
export const artifactVersions = pgTable(
  "artifact_versions",
  {
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => artifacts.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    title: text().notNull(),
    content: text().notNull(),
    /** The call that made it. When a server dies and the call runs again, it finds its own work here. */
    call: text().notNull().unique(),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.artifactId, t.version] })],
);
