import { asc, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { tools } from "../../server/schema.ts";

/** What visitors may see of a machine. A new column, such as what it cost, stays here until it is on this list. */
const card = {
  id: tools.id,
  name: tools.name,
  note: tools.note,
  day: tools.day,
  deposit: tools.deposit,
  weight: tools.weight,
};

export const allTools = (db: Db) => db.select(card).from(tools).orderBy(asc(tools.name));

export async function oneTool(db: Db, id: string) {
  const [tool] = await db.select(card).from(tools).where(eq(tools.id, id));
  return tool;
}
