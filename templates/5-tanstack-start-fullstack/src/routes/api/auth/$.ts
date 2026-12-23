import { createFileRoute } from "@tanstack/react-router";
import { answerAuth } from "../../../server/answer-auth.server.ts";
import { getAuth } from "../../../server/auth.server.ts";

const handle = ({ request }: { request: Request }) => answerAuth(request, getAuth);

export const Route = createFileRoute("/api/auth/$")({ server: { handlers: { GET: handle, POST: handle } } });
