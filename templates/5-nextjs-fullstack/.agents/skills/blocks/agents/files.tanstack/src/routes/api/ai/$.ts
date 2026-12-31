import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { doorFor } from "../../../features/agents/door.server.ts";
import { env } from "../../../server/env.server.ts";

const answer = ({ request }: { request: Request }) => doorFor(env(), currentUser)(request);

export const Route = createFileRoute("/api/ai/$")({
  server: { handlers: { GET: answer, POST: answer, DELETE: answer } },
});
