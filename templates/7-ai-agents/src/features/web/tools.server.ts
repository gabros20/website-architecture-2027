import { z } from "../../lib/zod.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { readPage } from "./page.server.ts";

const ROOM = 18_000;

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
      try {
        const { title, text } = await readPage(url, signal);
        const rest = text.length - from - ROOM;
        return { title, text: text.slice(from, from + ROOM), ...(rest > 0 && { next: from + ROOM }) };
      } catch (error) {
        // Only our own reasons. What went wrong inside could tell something about your network.
        return error instanceof Refused ? `Not possible: ${error.message}` : "The page could not be read.";
      }
    },
  }),
};
