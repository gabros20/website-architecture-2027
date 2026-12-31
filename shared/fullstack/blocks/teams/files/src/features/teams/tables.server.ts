import { index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { created, updated } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

export const teams = pgTable("teams", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: created,
});

const ofTeam = () =>
  uuid("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" });

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: ofTeam(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text({ enum: ["owner", "member"] }).notNull(),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.userId, t.teamId] }), index().on(t.teamId)],
);

/** The id is the secret in the link. One invitation per address and team. */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid().primaryKey().defaultRandom(),
    teamId: ofTeam(),
    email: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex().on(t.teamId, t.email)],
);

/** An example of something a team owns. */
export const teamProjects = pgTable(
  "team_projects",
  {
    id: uuid().primaryKey().defaultRandom(),
    teamId: ofTeam(),
    name: text().notNull(),
    /** One more with each change, so that nobody writes over what they have not seen. */
    version: integer().default(0).notNull(),
    createdAt: created,
    updatedAt: updated,
  },
  (t) => [index().on(t.teamId, t.createdAt, t.id)],
);
