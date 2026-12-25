import type { Db } from "../../server/db.server.ts";
import { setKey } from "../callers/store.server.ts";
import { usage } from "../usage/tables.server.ts";
import { user } from "./tables.server.ts";

/** Only for tests: nobody but these. */
export async function onlyPeople(db: Db, ...ids: string[]) {
  await db.delete(user);
  await db.delete(usage);
  for (const id of ids) {
    await setKey(db, id, `key-of-${id}`, [], 1);
    await db.insert(user).values({ id, caller: id });
  }
}
