import { createFileRoute } from "@tanstack/react-router";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerStripe } from "../../features/selling/events.server.ts";
import { getDb } from "../../server/db.server.ts";

/** Where Stripe tells us that something happened. */
export const Route = createFileRoute("/api/stripe")({
  server: { handlers: { POST: async ({ request }) => answerStripe(request, { db: await getDb(), wake }) } },
});
