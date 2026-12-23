import { answerAuth } from "../../../../server/answer-auth.server.ts";
import { getAuth } from "../../../../server/auth.server.ts";

const handle = (request: Request) => answerAuth(request, getAuth);

export { handle as GET, handle as POST };
