import { z } from "../../lib/zod.ts";
import { env } from "../../server/env.server.ts";
import { outside, Refused } from "../../server/outside.server.ts";
import { readPage } from "../../server/page.server.ts";
import { tool } from "../chat/tool.server.ts";

/** So long a list of pages counts. A new page is there after this, without anybody doing anything. */
const FRESH = 10 * 60_000;
const MANY = 2_000;
let kept: { site: string; list: string; until: number } | undefined;
export const reset = () => (kept = undefined);

const known = (site: string | undefined) => {
  if (!site) throw new Refused("There is no site here. SITE_URL says which one it is");
  return new URL(site).origin;
};

/** What pages a site has: its llms.txt, which says a word about each, or its sitemap, or the links on its first page. */
export async function listSite(site: string | undefined, signal?: AbortSignal) {
  const origin = known(site);
  if (kept?.site === origin && kept.until > Date.now()) return kept.list;
  const get = async (path: string, kind: RegExp) => {
    const answer = await outside(new URL(path, origin), { hops: 3, only: origin, most: 2_000_000, signal });
    // Many sites answer every address with a page of their own.
    if (answer.ok && kind.test(answer.headers.get("content-type") ?? "")) return answer.text();
    await answer.body?.cancel();
    return "";
  };
  const list =
    (await get("/llms.txt", /^text\/(plain|markdown)/)) ||
    (await fromSitemap("/sitemap.xml", get, origin)).join("\n") ||
    linksIn(await get("/", /^text\/html/), origin).join("\n");
  if (!list) throw new Refused("The site doesn't answer");
  kept = { site: origin, list, until: Date.now() + FRESH };
  return list;
}

type Get = (path: string, kind: RegExp) => Promise<string>;

/** A sitemap may name others, one level deep. */
async function fromSitemap(path: string, get: Get, origin: string, deep = 0): Promise<string[]> {
  const text = await get(path, /xml|^text\/plain/);
  const places = [...text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].flatMap(([, place]) => own(place!, origin));
  if (!text.includes("<sitemapindex")) return places.slice(0, MANY);
  if (deep) return [];
  const all: string[] = [];
  for (const one of places.slice(0, 20)) all.push(...(await fromSitemap(one, get, origin, 1)));
  return all.slice(0, MANY);
}

const linksIn = (html: string, origin: string) => [
  ...new Set([`${origin}/`, ...[...html.matchAll(/<a\s[^>]*?href="([^"]+)"/gi)].flatMap(([, to]) => own(to!, origin))]),
];

/** The address without what comes after #, when it belongs to the site. */
function own(address: string, origin: string) {
  const url = URL.parse(address.replaceAll("&amp;", "&"), origin);
  if (url?.origin !== origin) return [];
  url.hash = "";
  return [url.href];
}

/** Reads one page of the site, given as its address or its path. */
export async function readSite(site: string | undefined, page: string, signal?: AbortSignal) {
  const origin = known(site);
  const [address] = own(page, origin);
  if (!address) throw new Refused(`Only pages of ${origin}`);
  return readPage(address, signal, origin);
}

const ROOM = 15_000;
/** One part of a long text, and where the next one begins. */
const part = (text: string, from: number) => ({
  ...(text.length > from + ROOM && { next: from + ROOM }),
  text: text.slice(from, from + ROOM),
});

/** Only the site in SITE_URL. Its owner wrote it, so these are no words of strangers. */
export const siteTool = tool({
  about:
    "Reads the website that you speak for. Without `page` it lists the pages, with it you get the text of one. Long texts come in parts: `next` is the place where to read on.",
  risk: "read",
  gives: [],
  input: z.object({
    page: z.optional(z.string().check(z.maxLength(2000))),
    from: z.optional(z.int().check(z.gte(0))),
  }),
  run: async ({ page, from = 0 }, { signal }) => {
    const site = env().SITE_URL;
    if (!page) return { pages: part(await listSite(site, signal), from) };
    const { url, title, text } = await readSite(site, page, signal);
    return { url, title, ...part(text, from) };
  },
});
