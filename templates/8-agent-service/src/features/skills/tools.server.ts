import { z } from "../../lib/zod.ts";
import { tool } from "../chat/tool.server.ts";
import type { Skill } from "./skill.ts";

/** The skills in the folder of an agent. Only their descriptions are always in sight, so many of them cost little. */
export const skillTool = (skills: Skill[]) =>
  tool({
    risk: "read",
    gives: [],
    about: `Gives the steps for a kind of task. Read them before you begin one that they are for, and follow them.\n\n${skills
      .map(({ name, description }) => `${name}: ${description}`)
      .join("\n")}`,
    input: z.object({ name: z.enum(skills.map((skill) => skill.name)) }),
    run: ({ name }) => Promise.resolve(skills.find((skill) => skill.name === name)!.text),
  });
