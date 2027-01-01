import { createHmac } from "node:crypto";
import { getIP } from "better-auth/api";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { trustedProxies } from "../../server/proxies.server.ts";
import { limits } from "./tables.server.ts";

/** Counts this try and says whether it is still allowed: allow(db, `ask:${userId}`, { most: 20, seconds: 60 }) */
export async function allow(db: Db, key: string, { most, seconds }: { most: number; seconds: number }) {
  const over = sql`${limits.until} <= now()`;
  const until = sql`now() + interval '1 second' * ${seconds}`;
  const [now] = await db
    .insert(limits)
    .values({ key, count: 1, until })
    .onConflictDoUpdate({
      target: limits.key,
      set: {
        count: sql`case when ${over} then 1 else ${limits.count} + 1 end`,
        until: sql`case when ${over} then excluded.until else ${limits.until} end`,
      },
    })
    .returning({ count: limits.count });
  return now!.count <= most;
}

/** Stands for a visitor without an account, for the key of a limit. The address itself is not kept. Null when nobody
 * says where the request came from: then don't count, or all visitors share one limit. */
export function visitorOf(request: Request) {
  const ip = getIP(request, { advanced: { ipAddress: { trustedProxies: trustedProxies() } } });
  return ip && createHmac("sha256", env().BETTER_AUTH_SECRET).update(ip).digest("base64url").slice(0, 22);
}
