import type { Db } from "../../server/db.server.ts";
import { Sent } from "./input.ts";
import { addressOf } from "./store.server.ts";

/** GET /api/uploads/<id>: sends whoever owns the file on to the store, with an address that works for a minute. */
export async function answerUpload(db: Db, user: { id: string } | null, id: string) {
  const isId = Sent.safeParse({ id }).success;
  const address = user && isId ? await addressOf(db, `user:${user.id}`, id) : null;
  if (!address) return new Response(null, { status: user ? 404 : 401 });
  return new Response(null, { status: 302, headers: { location: address, "cache-control": "no-store" } });
}
