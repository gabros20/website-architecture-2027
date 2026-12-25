import { z } from "../../lib/zod.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { readPage } from "../../server/page.server.ts";

/** As JSON a text gets longer, and the whole result has to fit: see chat/tool.server.ts. */
const ROOM = 15_000;
/** Shorter than any article. */
const THIN = 200;

export const webTools: Record<string, Tool> = {
  open_page: tool({
    about:
      "Reads a page of the internet by its address. Long pages come in parts: `next` is the place where to read on. Give the person the address of what you used.",
    risk: "read",
    gives: ["strangers"],
    // An address can carry words away. One that the person wrote themselves carries nothing they didn't put there.
    sends: ({ url }, said) => !said.includes(url),
    input: z.object({ url: z.url().check(z.maxLength(2000)), from: z.optional(z.int().check(z.gte(0))) }),
    run: async ({ url, from = 0 }, { signal }) => {
      const { url: at, title, author, site, published, text } = await readPage(url, signal);
      const isMore = text.length > from + ROOM;
      return {
        title,
        // Who says it, and when: otherwise nobody can tell an old page from a new one.
        ...(at !== new URL(url).href && { url: at }),
        ...(author && { author }),
        ...(site && { site }),
        ...(published && { published }),
        ...(isMore && { next: from + ROOM }),
        ...(text.length < THIN && { note: "There is hardly any text. The page may only show it with JavaScript." }),
        text: text.slice(from, from + ROOM),
      };
    },
  }),
};
