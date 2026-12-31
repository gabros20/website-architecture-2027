import { createFileRoute } from "@tanstack/react-router";
import { answerClock } from "../../features/jobs/http.server.ts";
import { alarm } from "../../server/alarm.server.ts";
import { getDb } from "../../server/db.server.ts";
import * as keep from "../../server/keep.ts";
import * as rounds from "../../server/rounds.ts";
import * as work from "../../server/jobs.ts";

/** The clock calls it, see features/jobs/clock.ts. */
export const Route = createFileRoute("/api/jobs")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        answerClock(request, { db: await getDb(), secret: process.env.CRON_SECRET, work, keep, rounds, tell: alarm }),
    },
  },
});
