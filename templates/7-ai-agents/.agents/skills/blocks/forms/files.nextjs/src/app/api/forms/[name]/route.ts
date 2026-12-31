import { answerForm } from "../../../../features/forms/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** Takes what visitors send, see features/forms/form.ts. */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return answerForm(request, (await params).name, { db: await getDb(), wake });
}
