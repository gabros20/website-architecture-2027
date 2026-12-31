import type { Db } from "../../server/db.server.ts";
import { localeOf } from "../../words/locales.ts";
import { readForm } from "../../lib/read-form.server.ts";
import { z } from "../../lib/zod.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { anyForm, BACK, forms, isForm, TRAP } from "./form.ts";
import { type Site, siteOf, sourceOf } from "./sites.ts";
import { receive } from "./store.server.ts";

/** The page with the form. Only its path is used, and it begins with one slash, so this never leads to another site. */
const pageOf = (request: Request, back: string | undefined) =>
  `/${URL.parse(back ?? request.headers.get("referer") ?? "", "http://here")?.pathname.replace(/^\/+/, "") ?? ""}`;

/** Whether a page sent it that isn't one of this form. The browser says so, and a program can say anything. */
function isElsewhere(request: Request, site: Site | undefined) {
  if (!site) return /^(cross|same)-site$/.test(request.headers.get("sec-fetch-site") ?? "");
  const origin = request.headers.get("origin") ?? "null";
  return origin !== "null" && origin !== site.origin;
}

/** What a visitor filled in. Fields of ours and empty ones of another site don't count. */
const filled = (sent: Record<string, string>) =>
  Object.fromEntries(Object.entries(sent).filter(([name, value]) => name !== TRAP && name !== BACK && value.trim()));

/**
 * Takes a form from anybody. With "Accept: application/json" the answer is a problem code, or null. A plain HTML form
 * works too, without any script: the visitor goes back to their page, to #sent or #unsent. A form of another website
 * comes straight from the browser of its visitor, never through its server: otherwise all of them would share one limit.
 */
export async function answerForm(request: Request, name: string, { db, wake }: { db: Db; wake: () => void }) {
  const site = siteOf(name);
  if (!site && !isForm(name)) return new Response(null, { status: 404 });
  let page = pageOf(request, undefined);
  const say = (status: number, problem: string | null, wrong?: object) =>
    request.headers.get("accept")?.includes("application/json")
      ? Response.json({ problem, wrong }, { status, headers: site && { "access-control-allow-origin": site.origin } })
      : new Response(null, {
          status: 303,
          headers: { location: `${site?.origin ?? ""}${page}#${problem ? "unsent" : "sent"}` },
        });
  try {
    const sent = await readForm(request);
    if (!sent) return say(413, "tooLong");
    if (site) page = pageOf(request, sent[BACK]);
    const checked = isForm(name) ? forms[name].safeParse(sent) : anyForm.safeParse(filled(sent));
    if (!checked.success) return say(422, "failed", z.flattenError(checked.error).fieldErrors);
    const visitor = visitorOf(request);
    if (visitor && !(await allow(db, `form:${sourceOf(name)}:${visitor}`, { most: 5, seconds: 600 })))
      return say(429, "tooMany");
    const fields = checked.data as Record<string, string>;
    const locale = site?.locale ?? localeOf(page);
    await receive(db, { form: name, fields, locale, trap: sent[TRAP] ?? "", isElsewhere: isElsewhere(request, site) });
    wake();
    return say(200, null);
  } catch (error) {
    console.error(error);
    return say(500, "internal");
  }
}
