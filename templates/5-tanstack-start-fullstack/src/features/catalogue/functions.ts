import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { today } from "../reservations/reservation.ts";
import { takenDays } from "../reservations/store.server.ts";
import { allTools, oneTool } from "./store.server.ts";

export const listTools = createServerFn().handler(async () => allTools(await getDb()));

export const getTool = createServerFn()
  .validator(z.object({ id: z.string().check(z.maxLength(80)) }))
  .handler(async ({ data }) => {
    const db = await getDb();
    const tool = await oneTool(db, data.id);
    if (!tool) throw notFound();
    return { tool, taken: await takenDays(db, tool.id, today()) };
  });
