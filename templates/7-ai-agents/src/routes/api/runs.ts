import { createFileRoute } from "@tanstack/react-router";
import { answerClock } from "../../features/runs/start.server.ts";
import { getDb } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";

/** Goes on with runs that a server left behind. A clock calls it: a cron at Vercel. Your own server does it by itself. */
export const Route = createFileRoute("/api/runs")({
  server: { handlers: { GET: ({ request }) => answerClock(request, getDb, env().CRON_SECRET) } },
});
