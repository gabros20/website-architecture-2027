import { z } from "../../lib/zod.ts";
import { env } from "../../server/env.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool } from "../chat/tool.server.ts";

const MOST = 10;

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
  }),
);
const Brave = z.object({ web: z.optional(z.object({ results: Hits })) });
const Searx = z.object({ results: Hits });

/** Finds pages. It reads none of them: that is what open_page is for. */
export async function search({ SEARCH_KEY, SEARCH_URL }: Where, query: string, signal: AbortSignal) {
  if (!SEARCH_KEY && !SEARCH_URL)
    throw new Refused("There is no search here. Use the addresses that you were given, or say that you need some");
  // Both addresses come from the settings, never from a model.
  const answer = SEARCH_URL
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
  if (!answer.ok) {
    await answer.body?.cancel();
    console.error(`The search answered ${answer.status}`);
    throw new Refused(answer.status === 429 ? "Too many searches at once. Try again later" : "The search doesn't work");
  }
  const body: unknown = await answer.json();
  const hits = SEARCH_URL ? Searx.parse(body).results : (Brave.parse(body).web?.results ?? []);
  return hits.slice(0, MOST).map(({ title, url, description, content }) => ({
    title: plain(title),
    url,
    about: plain(description ?? content ?? ""),
  }));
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
  run: ({ query }, { signal }) => search(env(), query, signal),
});
