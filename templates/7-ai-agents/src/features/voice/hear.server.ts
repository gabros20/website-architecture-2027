import type { Db } from "../../server/db.server.ts";
import type { Listener } from "../../server/listen.server.ts";
import type { Problem } from "../../words/index.ts";
import { locales } from "../../words/locales.ts";
import { DOLLAR } from "../usage/cost.ts";
import { pay } from "../usage/pay.server.ts";
import { KINDS, MOST } from "./limits.ts";

const problem = (code: Problem, status: number) => Response.json({ code }, { status });

/** The most seconds that fit into so many bytes: speech at 6 kilobits. Used until the service says how long it was. */
const secondsIn = (bytes: number) => Math.ceil(bytes / 750);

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
  const cost = (seconds: number) => Math.ceil((service.price * DOLLAR * seconds) / 3600);
  const paid = await pay(db, userId, service.id, cost(secondsIn(sound.size)), async () => {
    const { text, seconds = secondsIn(sound.size) } = await service.hear(sound, language);
    return { got: text.trim(), cost: cost(seconds) };
  });
  if (!paid.ok) return paid.why === "limit" ? problem("limit", 429) : problem("voiceDown", 502);
  return paid.got ? Response.json({ text: paid.got }) : problem("voiceEmpty", 400);
}
