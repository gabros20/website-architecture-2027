import { createServerFn } from "@tanstack/react-start";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { limitsOf } from "./limits.ts";
import { byDay, left } from "./store.server.ts";

/** How much of each limit is left, and what the last 30 days cost. */
export const getUsage = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    const limits = await limitsOf(db, context.user.id);
    const [windows, days] = await Promise.all([left(db, limits), byDay(db, context.user.id)]);
    // The keys hold an id, so only the kind leaves the server.
    return {
      limits: windows.map((w) => ({ ...w, kind: w.key.split(":")[0] as "hours" | "week" | "day", key: undefined })),
      days,
    };
  });
