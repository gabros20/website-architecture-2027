import { answerGuest } from "../../../../features/booking/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** A guest moves or cancels their booking. */
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  return answerGuest(request, (await params).key, { db: await getDb(), wake });
}
