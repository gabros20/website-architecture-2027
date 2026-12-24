import { createFileRoute } from "@tanstack/react-router";
import { answerKnown } from "../../features/apps/login.server.ts";
import { getAuth } from "../../server/auth.server.ts";

export const Route = createFileRoute("/.well-known/$")({
  server: { handlers: { GET: ({ request }) => answerKnown(request, getAuth) } },
});
