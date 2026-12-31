import { and, eq } from "drizzle-orm";
import { visible } from "../../lib/storable.ts";
import { z } from "../../lib/zod.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { forget, latest, learn, seek } from "./store.server.ts";
import { memories } from "./tables.server.ts";

const sentence = z.string().check(z.overwrite(visible), z.trim(), z.minLength(1), z.maxLength(500));

export const memoryTools: Record<string, Tool> = {
  recall: tool({
    risk: "read",
    gives: ["private"],
    about:
      "Finds what you remember about the person. The latest memories come by themselves at the beginning of a conversation, with `words` this looks for others. Leave them out of notes on a conversation: they come again.",
    input: z.object({ words: z.optional(z.string().check(z.maxLength(200))) }),
    run: async ({ words }, { db, userId }) => {
      if (!words?.trim()) return latest(db, userId);
      const found = await seek(db, userId, words);
      return found.length ? { memories: found } : "Nothing like that is in your memory.";
    },
  }),
  remember: tool({
    own: true,
    risk: "safe_write",
    repeatable: true,
    about:
      "Remembers one thing about the person for all later conversations: who they are, what they work on, how they like things. One sentence that can be understood alone. Not what only matters today, and never passwords or keys. `quote`: the exact words of the person that say so. Without them it becomes a suggestion that the person decides about. `instead`: the memory that is no longer true.",
    input: z.object({
      text: sentence,
      quote: z.optional(z.string().check(z.maxLength(1_000))),
      instead: z.optional(z.uuid()),
    }),
    run: async (input, { db, userId, threadId, key }) => {
      const made = await learn(db, { userId, threadId, call: key, ...input });
      return made.state === "active"
        ? made
        : { ...made, hint: "It is a suggestion. The person finds it under Memory and decides. Don't rely on it yet." };
    },
  }),
  forget: tool({
    own: true,
    // What is forgotten can't be brought back.
    risk: "confirm_each",
    repeatable: true,
    about: "Deletes a memory when the person asks for it. `text`: what it says, exactly, so the person sees what goes.",
    input: z.object({ text: sentence, memory: z.uuid() }),
    run: async ({ memory, text }, { db, userId }) => {
      const [row] = await db
        .select({ text: memories.text })
        .from(memories)
        .where(and(eq(memories.id, memory), eq(memories.userId, userId)));
      if (!row) return "It is gone.";
      if (row.text !== text) throw new Refused("The text is not what this memory says. Look with recall.");
      await forget(db, userId, memory);
      return "It is gone.";
    },
  }),
};
