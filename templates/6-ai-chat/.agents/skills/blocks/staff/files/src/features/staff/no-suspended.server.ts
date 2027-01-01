import { type BetterAuthPlugin, getCurrentAdapter } from "better-auth";
import { APIError } from "better-auth/api";

/** A plugin for the login. Runs before every new session, whichever way somebody signs in, and once more after it: staff can
 * suspend somebody in between. */
export const noSuspended = () =>
  ({
    id: "no-suspended",
    // The login compares this with `suspensions` in tables.server.ts, and refuses to start when they differ.
    schema: { suspensions: { fields: { reason: { type: "string", required: true } } } },
    init({ adapter }) {
      async function isSuspended(userId: string) {
        // The login may be in the middle of a transaction. Asking through `db` would wait for a second connection while
        // it holds the first, and with enough visitors for ever.
        const now = await getCurrentAdapter(adapter);
        return (await now.count({ model: "suspensions", where: [{ field: "id", value: userId }] })) > 0;
      }
      return {
        options: {
          databaseHooks: {
            session: {
              create: {
                before: async ({ userId }) => {
                  if (await isSuspended(userId))
                    throw new APIError("FORBIDDEN", { code: "suspended", message: "Suspended" });
                },
                after: async ({ id, userId }) => {
                  if (await isSuspended(userId))
                    await (
                      await getCurrentAdapter(adapter)
                    ).delete({ model: "session", where: [{ field: "id", value: id }] });
                },
              },
            },
          },
        },
      };
    },
  }) satisfies BetterAuthPlugin;
