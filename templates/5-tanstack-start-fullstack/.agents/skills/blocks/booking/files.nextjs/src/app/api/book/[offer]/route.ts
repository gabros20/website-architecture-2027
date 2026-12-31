import { answerBooking } from "../../../../features/booking/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** Takes a booking from anybody, see features/booking/offers.ts. */
export async function POST(request: Request, { params }: { params: Promise<{ offer: string }> }) {
  return answerBooking(request, (await params).offer, { db: await getDb(), wake });
}
