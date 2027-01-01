import { getUser } from "../../../features/account/user.server.ts";
import { answerBell } from "../../../features/notices/answer.server.ts";
import { getDb } from "../../../server/db.server.ts";

export const GET = async () => answerBell(await getDb(), await getUser());
