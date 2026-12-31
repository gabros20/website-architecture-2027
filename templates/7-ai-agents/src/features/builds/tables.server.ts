import { bigint, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { Change } from "../sandbox/project.server.ts";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";

/** Projects on GitHub that a person let the assistant work on. */
export const projects = pgTable(
  "projects",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    installation: bigint({ mode: "number" }).notNull(),
    githubId: bigint("github_id", { mode: "number" }).notNull(),
    /** owner/name */
    name: text().notNull(),
    /** What gets it ready after it was fetched, such as `bun install`. The person writes both, never a model. */
    setup: text().notNull().default(""),
    /** What has to end well before anything goes to GitHub. Without it nothing can be built here. */
    check: text().notNull().default(""),
    /** Until when GitHub's word counts that this person may write there. Then they sign in again. */
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [unique().on(t.userId, t.githubId)],
);

/** What a second model said about exactly these changes. */
export interface Review {
  sum: string;
  ok: boolean;
  remarks: string;
}

/** Something to build in a project. Its work is a conversation like any other. */
export const builds = pgTable(
  "builds",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text().notNull(),
    task: text().notNull(),
    model: text().notNull(),
    /** The conversation it was proposed in, and the call that did it. */
    from: uuid().references(() => threads.id, { onDelete: "cascade" }),
    call: text().unique(),
    /** The conversation of the one who builds it. Nothing: a proposal that nobody started. */
    threadId: uuid("thread_id").references(() => threads.id, { onDelete: "set null" }),
    /** The commit it began with. */
    base: text(),
    /** What was checked, and exactly that goes to GitHub. */
    changes: jsonb().$type<Change[]>(),
    sum: text(),
    diff: text(),
    /** The call whose check counts. One that began before it and ends later says nothing any more. */
    checkedBy: text("checked_by").unique(),
    checked: text().$type<"running" | "green" | "red">(),
    review: jsonb().$type<Review>(),
    /** How often the review sent it back. */
    rounds: integer().notNull().default(0),
    /** Files that decide how it gets checked, and that it changed. */
    flags: jsonb().$type<string[]>().notNull().default([]),
    url: text(),
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.projectId), index().on(t.from), index().on(t.threadId)],
);
