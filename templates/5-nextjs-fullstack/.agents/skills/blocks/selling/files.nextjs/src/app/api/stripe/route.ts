import { wake } from "../../../features/jobs/wake.server.ts";
import { answerStripe } from "../../../features/selling/events.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Where Stripe tells us that something happened. */
export const POST = async (request: Request) => answerStripe(request, { db: await getDb(), wake });
