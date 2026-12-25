import type { Db } from "../../server/db.server.ts";
import { usage } from "../usage/tables.server.ts";
import { user } from "./tables.server.ts";

/** Only for tests: nobody but these people. */
export async function onlyPeople(db: Db, ...ids: string[]) {
  await db.delete(user);
  await db.delete(usage);
  if (ids.length) await db.insert(user).values(ids.map((id) => ({ id, name: id, email: `${id}@example.com` })));
}
