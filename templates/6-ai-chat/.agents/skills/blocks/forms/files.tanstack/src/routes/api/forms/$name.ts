import { createFileRoute } from "@tanstack/react-router";
import { answerForm } from "../../../features/forms/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Takes what visitors send, see features/forms/form.ts. */
export const Route = createFileRoute("/api/forms/$name")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerForm(request, params.name, { db: await getDb(), wake }),
    },
  },
});
