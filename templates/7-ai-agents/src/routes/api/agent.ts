import { createFileRoute } from "@tanstack/react-router";
import { answerOther } from "../../features/apps/serve.server.ts";
import { getAuth } from "../../server/auth.server.ts";
import { getDb } from "../../server/db.server.ts";

const handle = ({ request }: { request: Request }) => answerOther(request, getDb, getAuth);

export const Route = createFileRoute("/api/agent")({ server: { handlers: { GET: handle, POST: handle } } });
