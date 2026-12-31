import { type BetterAuthPlugin, getCurrentAdapter } from "better-auth";
import { APIError } from "better-auth/api";

/** A plugin for the login. Runs before every new session, whichever way somebody signs in. */
export const noSuspended = () =>
  ({
    id: "no-suspended",
    // The login compares this with `suspensions` in tables.server.ts, and refuses to start when they differ.
    schema: { suspensions: { fields: { reason: { type: "string", required: true } } } },
    init: ({ adapter }) => ({
      options: {
        databaseHooks: {
          session: {
            create: {
              before: async ({ userId }) => {
                // The login may be in the middle of a transaction. Asking through `db` would wait for a second
                // connection while it holds the first, and with enough visitors for ever.
                const now = await getCurrentAdapter(adapter);
                if ((await now.count({ model: "suspensions", where: [{ field: "id", value: userId }] })) > 0)
                  throw new APIError("FORBIDDEN", { code: "suspended", message: "Suspended" });
              },
            },
          },
        },
      },
    }),
  }) satisfies BetterAuthPlugin;
