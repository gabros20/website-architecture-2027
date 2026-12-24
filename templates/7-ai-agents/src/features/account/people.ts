import type { Db } from "../../server/db.server.ts";
import { user } from "./tables.server.ts";

/** Only for tests: nobody but these people. */
export async function onlyPeople(db: Db, ...ids: string[]) {
  await db.delete(user);
  if (ids.length) await db.insert(user).values(ids.map((id) => ({ id, name: id, email: `${id}@example.com` })));
}
