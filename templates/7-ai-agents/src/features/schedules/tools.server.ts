import { z } from "../../lib/zod.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { Task } from "./task.ts";
import { propose } from "./store.server.ts";
import { Plan } from "./when.ts";

export const scheduleTools: Record<string, Tool> = {
  propose_schedule: tool({
    own: true,
    risk: "draft_only",
    repeatable: true,
    about:
      "Proposes that you do something at a later time, once or again and again: a reminder, a report every Friday. The person switches it on. Each time `question` is put to you in a new conversation, so it has to say everything: what to do, where to look, what the answer should be like. `start`: the first day, like 2027-01-31. `time`: like 08:00, on the clock of the person. `repeat`: once, day, weekdays (Monday to Friday), week (the same day of the week as `start`), month (the same day of the month). `mail`: whether they get an email when it is done.",
    input: z.extend(Plan, Task.shape),
    run: async (wish, { db, userId, threadId, key }) => {
      await propose(db, { userId, threadId, call: key, ...wish });
      return "It is a proposal. The person finds it under Assistant, Schedules, and switches it on there. Nothing happens before.";
    },
  }),
};
