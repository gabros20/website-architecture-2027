import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";

const owner = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** Tasks that began in a chat, such as Telegram. The owner says which one: "telegram/42". */
export const channelTasks = pgTable(
  "channel_tasks",
  {
    task: uuid()
      .primaryKey()
      .references(() => threads.id, { onDelete: "cascade" }),
    owner: owner(),
    /** Where in the channel, for one in which a person has several conversations: an issue. Empty for a chat. */
    place: text().default("").notNull(),
    /** Somebody waits for an answer. */
    listening: boolean().default(true).notNull(),
    /** The next message starts another task. */
    over: boolean().default(false).notNull(),
    /** The last words came as sound, so the answer goes back as sound too. */
    spoken: boolean().default(false).notNull(),
    /** Answers up to this one are among the posts. It is the `seq` of a run. */
    seen: integer().default(-1).notNull(),
    /** When somebody looked last. With very many, whoever waits longest is next. */
    lookedAt: timestamp("looked_at", { withTimezone: true, precision: 3 }).defaultNow().notNull(),
    createdAt: created,
  },
  (t) => [
    index().on(t.owner, t.createdAt),
    index("channel_listening")
      .on(t.lookedAt)
      .where(sql`${t.listening}`),
  ],
);

/** What we have heard. A chat service sends the same thing again until it knows that it arrived. */
export const channelHeard = pgTable(
  "channel_heard",
  { owner: owner(), id: text().notNull(), createdAt: created },
  (t) => [primaryKey({ columns: [t.owner, t.id] })],
);

/** What goes out to a chat, one message each, in the order of their numbers. */
export const channelPosts = pgTable(
  "channel_posts",
  {
    n: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    owner: owner(),
    place: text().default("").notNull(),
    run: uuid()
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    /** The task that speaks: a helper has questions of its own. */
    task: uuid().notNull(),
    /** The call that needs a yes. Empty for an answer. */
    call: text().default("").notNull(),
    part: integer().default(0).notNull(),
    kind: text().$type<"text" | "file" | "ask" | "voice">().notNull(),
    text: text().notNull(),
    state: text().$type<"todo" | "done" | "failed">().default("todo").notNull(),
    tries: integer().default(0).notNull(),
    /** Not before this. Whoever sends it moves this ahead first: when that server dies, another one sends it then. */
    after: timestamp({ withTimezone: true, precision: 3 }).defaultNow().notNull(),
    createdAt: created,
  },
  (t) => [
    unique().on(t.run, t.task, t.call, t.part),
    index().on(t.owner),
    index("channel_posts_to_do")
      .on(t.owner, t.n)
      .where(sql`${t.state} = 'todo'`),
  ],
);
