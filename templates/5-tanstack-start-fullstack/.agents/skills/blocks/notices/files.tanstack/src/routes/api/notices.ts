import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { answerBell } from "../../features/notices/answer.server.ts";
import { getDb } from "../../server/db.server.ts";

export const Route = createFileRoute("/api/notices")({
  server: { handlers: { GET: async () => answerBell(await getDb(), await currentUser()) } },
});
