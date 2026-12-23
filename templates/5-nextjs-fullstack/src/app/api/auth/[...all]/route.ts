import { getAuth } from "../../../../server/auth.server.ts";

const handle = async (request: Request) => (await getAuth()).handler(request);

export { handle as GET, handle as POST };
