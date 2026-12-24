import { createFileRoute } from "@tanstack/react-router";
import { answerLogin } from "../../../features/apps/login.server.ts";
import { getAuth } from "../../../server/auth.server.ts";

export const Route = createFileRoute("/api/auth/jwks")({
  server: { handlers: { GET: ({ request }) => answerLogin(request, getAuth) } },
});
