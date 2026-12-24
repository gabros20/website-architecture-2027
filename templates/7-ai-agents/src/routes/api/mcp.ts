import { createFileRoute } from "@tanstack/react-router";
import { answerApp } from "../../features/apps/serve.server.ts";
import { getAuth } from "../../server/auth.server.ts";
import { getDb } from "../../server/db.server.ts";

const handle = ({ request }: { request: Request }) => answerApp(request, getDb, getAuth);

export const Route = createFileRoute("/api/mcp")({
  server: { handlers: { GET: handle, POST: handle, DELETE: handle } },
});
