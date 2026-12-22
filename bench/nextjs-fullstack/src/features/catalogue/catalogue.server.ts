import "server-only";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDb } from "../../server/db.server.ts";
import { tools } from "../../server/schema.ts";
import { today } from "../reservations/reservation.ts";
import { takenDays } from "../reservations/store.server.ts";

export const listTools = async () => (await getDb()).select().from(tools).orderBy(asc(tools.name));

/** The page and its metadata both ask for the machine: cache() makes that one read per request. */
export const getTool = cache(async (id: string) => {
  if (id.length > 80) notFound();
  const db = await getDb();
  const [tool] = await db.select().from(tools).where(eq(tools.id, id));
  if (!tool) notFound();
  return { tool, taken: await takenDays(db, tool.id, today()) };
});
