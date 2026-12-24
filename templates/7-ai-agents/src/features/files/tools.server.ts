import { z } from "../../lib/zod.ts";
import { embedder } from "../../server/embed.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { listFiles, readFrom, search } from "./store.server.ts";

/** What fits into one result, as JSON. The rest is one more call away. */
const ROOM = 18_000;

/** Passages the way the model reads and quotes them. `sources.ts` finds them again for the page. */
function shown(rows: Awaited<ReturnType<typeof search>>) {
  let room = ROOM;
  const sources = [];
  for (const { id, place, ...row } of rows) {
    const source = { source: id, at: place, ...row };
    room -= JSON.stringify(source).length;
    if (room < 0 && sources.length) break;
    sources.push(source);
  }
  return sources;
}

/** What stands in a file is private, and somebody else may have written it. */
const reads = { risk: "read", gives: ["private", "strangers"] } as const;

/** Only the files of the person who asks. */
export const fileTools: Record<string, Tool> = {
  list_files: tool({
    ...reads,
    about: "Lists the files of the person, the newest first.",
    input: z.object({}),
    run: async (_, { db, userId }) =>
      (await listFiles(db, userId)).map(({ id, name, pages, about }) => ({
        file: id,
        name,
        pages,
        ...(about && { ...about, summary: about.summary?.slice(0, 150) }),
      })),
  }),
  search_files: tool({
    ...reads,
    about:
      "Searches all files of the person and gives the passages that fit best. Ask in the language of the files, with the words they would use.",
    input: z.object({ query: z.string().check(z.minLength(1), z.maxLength(500)) }),
    run: async ({ query }, { db, userId }) => {
      const sources = shown(await search(db, userId, query, embedder()));
      return sources.length ? { sources } : "Nothing found. Try other words, or see list_files.";
    },
  }),
  read_file: tool({
    ...reads,
    about: "Reads a file from its beginning, or from the place `from`. Gives the place where to read on as `next`.",
    input: z.object({ file: z.uuid(), from: z.optional(z.int().check(z.gte(0))) }),
    run: async ({ file, from = 0 }, { db, userId }) => {
      const found = await readFrom(db, userId, file, from, 50);
      if (!found) return "There is no such file. See list_files.";
      const sources = shown(found.passages);
      return { sources, next: found.passages[sources.length]?.place ?? found.next };
    },
  }),
};
