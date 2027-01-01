import { gte, max, sql } from "drizzle-orm";
import type { Watch } from "./store.server.ts";
import { missed } from "./tables.server.ts";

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

/** More than people mistype in an hour. One address alone gets to 300, then it waits. Look at `missed_sign_ins` for what
 * is normal with you, and change the number. */
const MANY = 100;

export const missedSignIns: Watch = {
  about: `Wrong passwords in an hour, more than ${MANY}. Somebody may be trying them out`,
  async ask(db) {
    const [one] = await db
      .select({ most: max(missed.count) })
      .from(missed)
      .where(gte(missed.hour, sql`date_trunc('hour', now()) - interval '1 hour'`));
    return (one?.most ?? 0) > MANY ? one!.most! : 0;
  },
};
