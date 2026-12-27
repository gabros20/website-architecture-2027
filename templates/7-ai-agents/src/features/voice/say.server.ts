import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import type { Speaker } from "../../server/speak.server.ts";
import type { Problem } from "../../words/index.ts";
import { PIECE } from "./limits.ts";
import { readOut } from "./paid.server.ts";

const problem = (code: Problem, status: number) => Response.json({ code }, { status });
const Text = z.object({ text: z.string().check(z.trim(), z.minLength(1), z.maxLength(PIECE)) });

/** POST: a piece of an answer comes in, its sound goes back. */
export async function say(db: Db, userId: string, request: Request, service: Speaker | undefined) {
  if (!service) return problem("speechDown", 404);
  if (Number(request.headers.get("content-length") ?? Infinity) > PIECE * 8) return problem("speechDown", 413);
  const body = Text.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem("speechDown", 400);
  const paid = await readOut(db, userId, service, body.data.text);
  if (!paid.ok) return paid.why === "limit" ? problem("limit", 429) : problem("speechDown", 502);
  // Never the type that the service claims: this address belongs to our site.
  return new Response(paid.got, { headers: { "Content-Type": "audio/mpeg" } });
}
