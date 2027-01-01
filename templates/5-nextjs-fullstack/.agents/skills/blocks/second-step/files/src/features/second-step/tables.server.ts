import { boolean, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "../account/tables.server.ts";

// Better Auth reads and writes this one too: keep the names. The secret and the codes are encrypted with BETTER_AUTH_SECRET.
export const twoFactor = pgTable("two_factor", {
  id: text().primaryKey(),
  // Unique: who turns it on twice at the same moment would otherwise have two secrets, and only one of them counts.
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  secret: text().notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean().default(false).notNull(),
  failedVerificationCount: integer("failed_verification_count").default(0).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});
