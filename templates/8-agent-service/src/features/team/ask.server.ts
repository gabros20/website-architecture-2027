import { z } from "../../lib/zod.ts";
import type { Agent } from "../agents/read.server.ts";
import { Later, tool } from "../chat/tool.server.ts";
import { formOf } from "../flows/flow.ts";
import { HELPERS, mayStart, startHelper } from "./store.server.ts";

/** The tool of an agent with a team. A helper is a task like any other, so it can crash, ask, be read and be stopped.
 * Who is in the team stands in the folder, never in what a model says. */
export function askAgent(team: Agent[]) {
  const names = team.map((agent) => agent.name);
  const who = team
    .map(({ name, about, flow }) => {
      const form = flow?.input ? ` Its \`task\` is JSON: ${JSON.stringify(formOf(flow.input))}` : "";
      return `${name}: ${about}${form}`;
    })
    .join("\n");
  return tool({
    risk: "safe_write",
    repeatable: true,
    about: `Gives a part of the work to another agent, waits, and brings back its result. Call it several times in one turn, and they all work at the same time. Worth it when a part needs many steps of its own. Do small things yourself. The other agent sees nothing of this conversation: \`task\` says everything it needs, where to look, and what to give back. Only its words come back: files that it makes stay with it.\n\n${who}`,
    input: z.object({ to: z.enum(names), task: z.string().check(z.minLength(1), z.maxLength(20_000)) }),
    run: async ({ to, task }, asker) => {
      if (!(await mayStart(asker)))
        return `${HELPERS} helpers have worked on this already, which is the most. Go on with what you have.`;
      return new Later(() =>
        startHelper(
          asker,
          team.find((agent) => agent.name === to)!,
          task,
        ),
      );
    },
  });
}
