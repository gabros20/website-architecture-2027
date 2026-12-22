import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { asc, eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { tools } from "../../server/schema.ts";
import { today } from "../reservations/reservation.ts";
import { takenDays } from "../reservations/store.server.ts";

export const listTools = createServerFn().handler(async () =>
  (await getDb()).select().from(tools).orderBy(asc(tools.name)),
);

export const getTool = createServerFn()
  .validator(z.object({ id: z.string().check(z.maxLength(80)) }))
  .handler(async ({ data }) => {
    const db = await getDb();
    const [tool] = await db.select().from(tools).where(eq(tools.id, data.id));
    if (!tool) throw notFound();
    return { tool, taken: await takenDays(db, tool.id, today()) };
  });
