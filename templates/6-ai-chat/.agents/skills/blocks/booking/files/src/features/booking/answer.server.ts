import { Expected } from "../../lib/expected.ts";
import { readForm } from "../../lib/read-form.server.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { localeOf, localize } from "../../words/locales.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { Change, NewBooking, TRAP } from "./booking.ts";
import { isOffer, offerOf } from "./offers.ts";
import { book, changeAsGuest } from "./store.server.ts";
import { freeTimes } from "./times.server.ts";

interface Server {
  db: Db;
  wake: () => void;
}
const codeOf = (error: unknown) => {
  if (error instanceof Expected) return error.code;
  console.error(error);
  return "internal";
};
const goTo = (location: string) => new Response(null, { status: 303, headers: { location } });
/** The language of the page that sent it. */
const languageOf = (request: Request) => localeOf(URL.parse(request.headers.get("referer") ?? "")?.pathname ?? "/");

/**
 * Takes a booking from anybody, at /api/book/<offer>. With "Accept: application/json" the answer has a problem code or
 * null. A plain HTML form works too, without any script: the visitor goes back to #booked, #asked or #unsent.
 */
export async function answerBooking(request: Request, name: string, { db, wake }: Server) {
  if (!isOffer(name)) return new Response(null, { status: 404 });
  const locale = languageOf(request);
  const say = (status: number, body: { problem: string | null; state?: string; wrong?: object; times?: Date[] }) =>
    request.headers.get("accept")?.includes("application/json")
      ? Response.json(body, { status })
      : goTo(`${localize(`/book/${name}`, locale)}#${body.state ?? "unsent"}`);
  try {
    const sent = await readForm(request);
    const checked = NewBooking.safeParse(sent);
    if (!checked.success) return say(422, { problem: "failed", wrong: z.flattenError(checked.error).fieldErrors });
    const visitor = visitorOf(request);
    if (visitor && !(await allow(db, `book:${visitor}`, { most: 5, seconds: 600 })))
      return say(429, { problem: "tooMany" });
    const state = await book(db, name, checked.data, { locale, trap: sent?.[TRAP] ?? "" });
    wake();
    return say(200, { problem: null, state });
  } catch (error) {
    const problem = codeOf(error);
    if (problem === "internal") return say(500, { problem });
    // Somebody was faster. The page shows what is left, and what the visitor wrote stays.
    return say(409, { problem, ...(problem === "taken" && { times: await freeTimes(db, offerOf(name)) }) });
  }
}

/** A guest moves or cancels, at /api/booking/<key>. Only a button does that: programs open the links in a mail. */
export async function answerGuest(request: Request, key: string, { db, wake }: Server) {
  const page = localize(`/booking/${encodeURIComponent(key)}`, languageOf(request));
  const checked = Change.safeParse(await readForm(request).catch(() => null));
  if (!checked.success) return goTo(`${page}#failed`);
  try {
    await changeAsGuest(db, key, checked.data);
    wake();
    return goTo(page);
  } catch (error) {
    return goTo(`${page}#${codeOf(error)}`);
  }
}
