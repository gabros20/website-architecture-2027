import { createFileRoute } from "@tanstack/react-router";
import { answerBooking } from "../../../features/booking/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Takes a booking from anybody, see features/booking/offers.ts. */
export const Route = createFileRoute("/api/book/$offer")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerBooking(request, params.offer, { db: await getDb(), wake }),
    },
  },
});
