import { z } from "../../lib/zod.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { Skill } from "./skill.ts";
import { draftSkill, offered, readActive } from "./store.server.ts";

export const skillTools: Record<string, Tool> = {
  use_skill: tool({
    risk: "read",
    gives: ["private"],
    about:
      "Gives the steps of a skill: how this person wants a kind of task done. Without `name` it lists them all. Call it before you begin a task that one of them is for, and then follow it.",
    input: z.object({ name: z.optional(z.string().check(z.maxLength(64))) }),
    run: async ({ name }, { db, userId }) => {
      if (name === undefined) return { skills: await offered(db, userId) };
      const text = await readActive(db, userId, name);
      if (text === undefined) throw new Refused("There is no such skill. Without `name` you get the list.");
      return text;
    },
  }),
  save_skill: tool({
    own: true,
    risk: "draft_only",
    repeatable: true,
    about:
      "Writes down how a kind of task is done, so that it goes the same way next time. Use it when the person asks for that, or offer it when they have corrected you on the same task twice. It becomes a draft that the person reads and switches on. `name`: small letters, digits and hyphens; the name of an existing one changes it. `description`: what it does and when to use it, in one or two sentences. `text`: the steps in Markdown, with everything somebody needs who hasn't seen this conversation. It can't allow you anything that you must ask for.",
    input: Skill,
    run: async (skill, { db, userId, threadId, key }) => {
      await draftSkill(db, { userId, threadId, call: key }, skill);
      return "It is a draft. The person finds it under Assistant, Skills, and decides. Until then you can't use it.";
    },
  }),
};
