import type { Db } from "../../server/db.server.ts";
import type { Listener } from "../../server/listen.server.ts";
import type { Problem } from "../../words/index.ts";
import { locales } from "../../words/locales.ts";
import { KINDS, MOST } from "./limits.ts";
import { writeDown } from "./paid.server.ts";

const problem = (code: Problem, status: number) => Response.json({ code }, { status });

/** POST: a recording comes in, its words go back. We keep neither. */
export async function hear(db: Db, userId: string, request: Request, service: Listener | undefined) {
  if (!service) return problem("voiceDown", 404);
  const type = request.headers.get("content-type")?.split(";")[0] ?? "";
  if (!Object.hasOwn(KINDS, type)) return problem("voiceDown", 415);
  // Without a length nobody knows how much is coming. Browsers always send it.
  if (Number(request.headers.get("content-length") ?? Infinity) > MOST) return problem("voiceLong", 413);
  const sound = new Blob([await request.arrayBuffer()], { type });
  if (!sound.size) return problem("voiceEmpty", 400);

  const asked = request.headers.get("content-language");
  const language = locales.find((l) => l === asked) ?? "en";
  // The language of the page first. People may speak another one.
  const paid = await writeDown(db, userId, service, sound, [language, ...locales.filter((l) => l !== language)]);
  if (!paid.ok) return paid.why === "limit" ? problem("limit", 429) : problem("voiceDown", 502);
  return paid.got ? Response.json({ text: paid.got }) : problem("voiceEmpty", 400);
}
