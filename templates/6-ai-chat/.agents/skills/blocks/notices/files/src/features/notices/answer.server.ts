import type { Db } from "../../server/db.server.ts";
import { unread } from "./store.server.ts";

/** GET /api/notices: the number for the bell. It is an address and no action, so asking again costs as little as it can. */
export async function answerBell(db: Db, user: { id: string } | null) {
  if (!user) return new Response(null, { status: 401 });
  return Response.json({ unread: await unread(db, user.id) }, { headers: { "cache-control": "no-store" } });
}
