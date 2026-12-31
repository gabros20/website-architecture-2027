import { answerProjects } from "../../../../features/api/projects.server.ts";
import { getDb } from "../../../../server/db.server.ts";

const answer = async (request: Request) => answerProjects(request, await getDb());

export { answer as GET, answer as POST };
