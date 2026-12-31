import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerSelling } from "../../features/selling/answer.server.ts";
import { getDb } from "../../server/db.server.ts";

/** Buying, opening, managing and withdrawing. */
export const Route = createFileRoute("/api/selling")({
  server: {
    handlers: {
      POST: async ({ request }) => answerSelling(request, { db: await getDb(), user: await currentUser(), wake }),
    },
  },
});
