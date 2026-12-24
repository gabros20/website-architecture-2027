import { createFileRoute } from "@tanstack/react-router";
import { answerLogin } from "../../../../features/apps/login.server.ts";
import { getAuth } from "../../../../server/auth.server.ts";

const handle = ({ request }: { request: Request }) => answerLogin(request, getAuth);

export const Route = createFileRoute("/api/auth/oauth2/$")({ server: { handlers: { GET: handle, POST: handle } } });
