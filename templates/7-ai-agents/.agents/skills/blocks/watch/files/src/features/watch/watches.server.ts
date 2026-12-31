import { sql } from "drizzle-orm";
import type { Watch } from "./store.server.ts";

/** When none are left, every page waits and then fails. More servers need a smaller DATABASE_CONNECTIONS, or a pooler. */
export const fullDatabase: Watch = {
  about: "Connections to the database in use, more than 80 % of what it allows",
  async ask(db) {
    const [one] = await db
      .select({
        used: sql<number>`count(*)::int`,
        most: sql<number>`current_setting('max_connections')::int`,
      })
      .from(sql`pg_stat_activity`);
    const { used, most } = one!;
    return used > most * 0.8 ? used : 0;
  },
};
