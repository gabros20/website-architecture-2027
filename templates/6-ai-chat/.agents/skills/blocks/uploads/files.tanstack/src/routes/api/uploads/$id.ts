import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { answerUpload } from "../../../features/uploads/answer.server.ts";
import { getDb } from "../../../server/db.server.ts";

export const Route = createFileRoute("/api/uploads/$id")({
  server: { handlers: { GET: async ({ params }) => answerUpload(await getDb(), await currentUser(), params.id) } },
});
