import { createFileRoute } from "@tanstack/react-router";
import { answerWindow } from "../../features/apps/serve.server.ts";
import { getAuth } from "../../server/auth.server.ts";
import { getDb } from "../../server/db.server.ts";

const handle = ({ request }: { request: Request }) => answerWindow(request, getDb, getAuth);

export const Route = createFileRoute("/api/screen")({ server: { handlers: { GET: handle, POST: handle } } });
