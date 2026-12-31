import { getUser } from "../../../../features/account/user.server.ts";
import { doorFor } from "../../../../features/agents/door.server.ts";
import { env } from "../../../../server/env.server.ts";

const answer = (request: Request) => doorFor(env(), getUser)(request);

export { answer as GET, answer as POST, answer as DELETE };
