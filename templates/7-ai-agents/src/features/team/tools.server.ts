import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import { threads } from "../chat/tables.server.ts";
import { Later, tool, type Asker, type Tool } from "../chat/tool.server.ts";
import { advance, listPlans, makePlan } from "./plans.server.ts";
import { listMembers, shown } from "./store.server.ts";
import { Step, Task } from "./member.ts";

const modelIn = async ({ db, threadId }: Asker) =>
  (await db.select({ model: threads.model }).from(threads).where(eq(threads.id, threadId)))[0]!.model;

export const teamTools: Record<string, Tool> = {
  ask_team: tool({
    risk: "safe_write",
    repeatable: true,
    own: true,
    about:
      "Gives separate parts of the work to helpers. They work at the same time, you wait, and you get what each of them found. Worth it when there are several things to look into that need many steps each. Each helper costs as much as an answer of yours, so do small things yourself. A helper sees nothing of this conversation: `task` says everything it needs, where to look, and what to give back. `to`: a name from the team. Without it you get a helper that can only read.",
    input: z.object({ tasks: z.array(Task).check(z.minLength(1), z.maxLength(5)) }),
    run: async ({ tasks: steps }, asker) => {
      const { db, userId, threadId, key } = asker;
      const from = { threadId, call: key, runId: key.slice(0, key.indexOf(":")) };
      const plan = await makePlan(db, { userId, title: steps[0]!.title, model: await modelIn(asker), steps, from });
      return new Later(() => advance(db, plan.id));
    },
  }),
  propose_plan: tool({
    risk: "draft_only",
    repeatable: true,
    own: true,
    about:
      "Proposes a plan for bigger work: tasks for helpers, some of them after others. The person reads it and starts it, and it goes on without this conversation. Use it when the work takes many steps or the person wants to decide first. Each `task` says everything its helper needs. `after`: the numbers of the tasks that have to be done before it, the first one is 1. It gets what they found. `to`: a name from the team. Without it a helper can only read.",
    input: z.object({
      title: z.string().check(z.trim(), z.minLength(1), z.maxLength(80)),
      tasks: z.array(Step).check(z.minLength(1), z.maxLength(20)),
    }),
    run: async ({ title, tasks: steps }, asker) => {
      const { db, userId, threadId, key: call } = asker;
      await makePlan(db, { userId, title, model: await modelIn(asker), steps, from: { threadId, call } });
      return "It is a proposal. The person finds it under Assistant, Plans, and starts it there. Nothing happens before.";
    },
  }),
  see_team: tool({
    risk: "read",
    gives: ["private", "strangers"],
    own: true,
    about: "Shows who is in the team, and the latest plans: how each task stands and what it found.",
    input: z.object({}),
    run: async (_, { db, userId }) => {
      const latest = (await listPlans(db, userId)).slice(0, 5);
      return {
        team: (await listMembers(db, userId)).map(shown),
        plans: latest.map(({ title, state, tasks }) => ({
          title,
          state,
          tasks: tasks.map((t) => ({
            title: t.title,
            ended: t.status ?? "not started",
            answer: t.answer.slice(0, 1_000),
          })),
        })),
      };
    },
  }),
};
