import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { missed } from "./tables.server.ts";

/** Where somebody can try passwords and codes. */
const doors = ["/sign-in/email", "/two-factor/verify-totp", "/two-factor/verify-backup-code"];

/**
 * A plugin for the login that counts wrong passwords and codes, one number for each hour and nothing about anybody. The
 * limits of the login forget after a minute, and they know one address at a time. Here it shows when many take turns.
 */
export const countMissed = (db: Db) =>
  ({
    id: "count-missed",
    hooks: {
      after: [
        {
          matcher: ({ path }) => !!path && doors.includes(path),
          handler: createAuthMiddleware(async ({ context: { returned } }) => {
            if (!isAPIError(returned) || returned.statusCode !== 401) return;
            await db
              .insert(missed)
              .values({ hour: sql`date_trunc('hour', now())`, count: 1 })
              .onConflictDoUpdate({ target: missed.hour, set: { count: sql`${missed.count} + 1` } })
              // The answer is the same without it.
              .catch((error: unknown) => console.error("MISSED", error));
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
