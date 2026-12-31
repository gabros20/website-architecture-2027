import { setTimeout as sleep } from "node:timers/promises";
import { z } from "../../lib/zod.ts";
import { env } from "../../server/env.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool } from "../chat/tool.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { mayHaveCost, pay } from "../usage/pay.server.ts";

const MOST = 10;
/** What Brave takes for one search, on 25 December 2026: 5 dollars for 1,000. Your own SearXNG costs nothing. */
const PRICE = 0.005 * DOLLAR;

interface Where {
  /** For Brave, from api-dashboard.search.brave.com. */
  SEARCH_KEY?: string | undefined;
  /** A SearXNG of your own. Its settings.yml has to allow the format json. */
  SEARCH_URL?: string | undefined;
}

const Hits = z.array(
  z.object({
    title: z.string(),
    url: z.string(),
    description: z.nullish(z.string()),
    content: z.nullish(z.string()),
    /** When it was written: Brave names it one way, SearXNG the other. */
    page_age: z.nullish(z.string()),
    publishedDate: z.nullish(z.string()),
  }),
);
const Brave = z.object({ web: z.optional(z.object({ results: Hits })) });
const Searx = z.object({ results: Hits });

/** A service that is asked too often says so for a second or two, and many agents search at the same moment. */
const TRIES = 3;

/** Finds pages. It reads none of them: that is what open_page is for. */
export async function search(where: Where, query: string, signal: AbortSignal) {
  for (let tries = 1; ; tries++) {
    const answer = await call(where, query, signal);
    if (answer.ok) return hitsIn(await answer.json(), !!where.SEARCH_URL);
    await answer.body?.cancel();
    console.error(`The search answered ${answer.status}`);
    if (answer.status !== 429) throw new Refused("The search doesn't work");
    if (tries >= TRIES) throw new Refused("Too many searches at once. Try again later");
    await sleep(tries * 1_000 * (1 + Math.random() / 2), undefined, { signal });
  }
}

async function call({ SEARCH_KEY, SEARCH_URL }: Where, query: string, signal: AbortSignal) {
  if (!SEARCH_KEY && !SEARCH_URL)
    throw new Refused("There is no search here. Use the addresses that you were given, or say that you need some");
  // Both addresses come from the settings, never from a model.
  return SEARCH_URL
    ? await fetch(new URL("search", `${SEARCH_URL.replace(/\/$/, "")}/`), {
        method: "POST",
        body: new URLSearchParams({ q: query, format: "json" }),
        signal,
      })
    : await fetch("https://api.search.brave.com/res/v1/web/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Subscription-Token": SEARCH_KEY! },
        body: JSON.stringify({ q: query, count: MOST }),
        signal,
      });
}

function hitsIn(body: unknown, isSearx: boolean) {
  const hits = isSearx ? Searx.parse(body).results : (Brave.parse(body).web?.results ?? []);
  return hits.slice(0, MOST).map(({ title, url, description, content, page_age: age, publishedDate }) => {
    const date = (age ?? publishedDate)?.slice(0, 10);
    return { title: plain(title), url, about: plain(description ?? content ?? ""), ...(date && { date }) };
  });
}

/** They mark the words that were searched for. */
const plain = (text: string) => text.replace(/<\/?\w+>/g, "").trim();

export const searchTool = tool({
  about:
    "Finds pages on the web for a few words. It gives titles, addresses and a line from each. Open a page before you rely on it: the line can be old or cut.",
  risk: "read",
  gives: ["strangers"],
  sends: true,
  input: z.object({ query: z.string().check(z.minLength(1), z.maxLength(400)) }),
  run: async ({ query }, { db, userId, signal, purse }) => {
    const where = env();
    if (!where.SEARCH_KEY || where.SEARCH_URL) return search(where, query, signal);
    // One that was refused costs nothing, and the model hears why.
    const once = () =>
      search(where, query, signal).then(
        (hits) => ({ got: () => hits, cost: PRICE }),
        (error: unknown) => ({
          got: () => {
            throw error;
          },
          cost: mayHaveCost(error) ? PRICE : 0,
          failed: true,
        }),
      );
    const paid = await pay(db, userId, "brave-search", PRICE, once, { ...purse, task: "search" });
    if (!paid.ok) throw new Refused("There is no money left for a search");
    return paid.got();
  },
});
