import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDb } from "../../server/db.server.ts";
import { today } from "../reservations/reservation.ts";
import { takenDays } from "../reservations/store.server.ts";
import { allTools, oneTool } from "./store.server.ts";

export const listTools = async () => allTools(await getDb());

/** The page and its metadata both ask for the machine: cache() makes that one read per request. */
export const getTool = cache(async (id: string) => {
  if (id.length > 80) notFound();
  const db = await getDb();
  const tool = await oneTool(db, id);
  if (!tool) notFound();
  return { tool, taken: await takenDays(db, tool.id, today()) };
});
