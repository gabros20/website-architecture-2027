import { type BetterAuthPlugin, getCurrentAdapter } from "better-auth";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";
import { and, eq } from "drizzle-orm";
import { brand } from "../../lib/brand.ts";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";

/** Whether this account asks for a code after the password. */
export const hasSecondStep = async (db: Db, userId: string) =>
  (await db.$count(user, and(eq(user.id, userId), user.twoFactorEnabled))) > 0;

/** Here a session may begin. The plugin of Better Auth ends the one of the password again until the code was right. */
const doors = ["/sign-in/email", "/two-factor/verify-totp", "/two-factor/verify-backup-code"];

/**
 * The plugin asks for a code after a password and after nothing else. A login with Google would go past it, and so would
 * every way in that somebody adds later. So with a second step, a session begins at one of the `doors` or nowhere.
 */
const noWayAround = () =>
  ({
    id: "no-way-around",
    init: ({ adapter }) => ({
      options: {
        databaseHooks: {
          session: {
            create: {
              before: async ({ userId }, ctx) => {
                if (ctx && doors.includes(ctx.path)) return;
                // A new password, and turning this off, give somebody who is signed in a new session.
                if (ctx?.context.session?.user.id === userId) return;
                // Not through `db`: see noSuspended in the block `staff`.
                const now = await getCurrentAdapter(adapter);
                const where = [
                  { field: "id", value: userId },
                  { field: "twoFactorEnabled", value: true },
                ];
                if ((await now.count({ model: "user", where })) > 0)
                  throw new APIError("FORBIDDEN", { code: "secondStep", message: "Sign in with the password" });
              },
            },
          },
          user: {
            update: {
              // Only the first right code after turning it on writes to the account here. Whoever was signed in before
              // never showed one, so all of them are out. This browser gets a new session right after.
              after: async ({ id }, ctx) => {
                if (ctx?.path !== "/two-factor/verify-totp") return;
                const now = await getCurrentAdapter(adapter);
                await now.deleteMany({ model: "session", where: [{ field: "userId", value: id }] });
              },
            },
          },
        },
      },
    }),
  }) satisfies BetterAuthPlugin;

/** Two plugins for the login. */
export const secondStep = () => [
  twoFactor({
    issuer: brand,
    // It could remember a browser for thirty days, and then a password alone would do there. A second is as good as never.
    trustDeviceMaxAge: 1,
  }),
  noWayAround(),
];
