import { getUser } from "../../../features/account/user.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { answerSelling } from "../../../features/selling/answer.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Buying, opening, managing and withdrawing. */
export const POST = async (request: Request) =>
  answerSelling(request, { db: await getDb(), user: await getUser(), wake });
