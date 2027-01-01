import { getUser } from "../../../../features/account/user.server.ts";
import { answerUpload } from "../../../../features/uploads/answer.server.ts";
import { getDb } from "../../../../server/db.server.ts";

export async function GET(_: Request, { params }: RouteContext<"/api/uploads/[id]">) {
  return answerUpload(await getDb(), await getUser(), (await params).id);
}
