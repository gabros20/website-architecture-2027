import { createFileRoute } from "@tanstack/react-router";
import { answerGuest } from "../../../features/booking/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** A guest moves or cancels their booking. */
export const Route = createFileRoute("/api/booking/$key")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerGuest(request, params.key, { db: await getDb(), wake }),
    },
  },
});
