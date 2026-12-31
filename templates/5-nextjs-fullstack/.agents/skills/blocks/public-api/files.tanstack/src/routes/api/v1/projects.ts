import { createFileRoute } from "@tanstack/react-router";
import { answerProjects } from "../../../features/api/projects.server.ts";
import { getDb } from "../../../server/db.server.ts";

const answer = async ({ request }: { request: Request }) => answerProjects(request, await getDb());

export const Route = createFileRoute("/api/v1/projects")({ server: { handlers: { GET: answer, POST: answer } } });
