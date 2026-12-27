import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { whatIsWrong } from "../../lib/wrong.ts";
import { z } from "../../lib/zod.ts";
import type { Tool } from "../chat/tool.server.ts";
import type { Flow } from "../flows/flow.ts";
import { onOneMachine } from "../computer/computer.server.ts";
import { readSkill, Skill } from "../skills/skill.ts";
import { skillTool } from "../skills/tools.server.ts";
import { askAgent } from "../team/ask.server.ts";
import { common } from "./tools.server.ts";

/** The lines between the two --- at the top of agent.md. */
const Front = z.strictObject({
  about: z.string().check(z.minLength(1)),
  /** Empty takes the first one from server/models.server.ts. */
  model: z.optional(z.string()),
  tools: z.prefault(z.array(z.string()), []),
  /** Other agents that it may ask. */
  team: z.prefault(z.array(z.string()), []),
  /** The most one task may cost, with everybody it asks. */
  dollars: z.prefault(z.number().check(z.gt(0)), 1),
  /** Calls of the model for one answer. */
  steps: z.prefault(z.int().check(z.gte(1), z.lte(1000)), 30),
});

export interface Agent extends z.output<typeof Front> {
  name: string;
  instructions: string;
  /** Changes with every change in its folder. */
  version: string;
  has: Record<string, Tool>;
  /** Code decides what is next, and no model. */
  flow?: Flow;
  /** The team of a flow. An agent has it in its tool. */
  members?: Agent[];
}

/** Tools that a build has taken in, by "agent/tool". Without a build they come from their files. */
const built = new Map<string, Tool>();
/** The same for flows, by the name of their folder. */
const flows = new Map<string, Flow>();
let isBuild = false;
export function takeCode(code: { tools: Record<string, Tool>; flows: Record<string, Flow> }) {
  isBuild = true;
  for (const [name, tool] of Object.entries(code.tools)) built.set(name, tool);
  for (const [name, flow] of Object.entries(code.flows)) flows.set(name, flow);
}

const files = async (dir: string) => (await readdir(dir, { withFileTypes: true }).catch(() => [])).toSorted(byName);
const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1);

/** Every folder with an agent.md is an agent, and so is one with a flow.ts. Anything wrong in one of them stops the server, with the file and the
 * reason: an agent with a misspelled tool would otherwise do its work without it. */
export async function readAgents(dir: string, models: string[]): Promise<Map<string, Agent>> {
  const agents = new Map<string, Agent>();
  for (const { name } of (await files(dir)).filter((f) => f.isDirectory())) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(name)) throw new Error(`${join(dir, name)}: use small letters, digits and -`);
    const hasFlow = await Bun.file(join(dir, name, "flow.ts")).exists();
    agents.set(name, await (hasFlow ? readFlow(join(dir, name), name) : readAgent(join(dir, name), name, models)));
  }
  for (const agent of agents.values()) if (agent.team.length) addTeam(dir, agents, agent);
  if (!agents.size) throw new Error(`${dir}: there is no agent. The smallest one is ${join(dir, "helper/agent.md")}`);
  return agents;
}

/** Gives an agent the tool to ask its team. In a circle they could ask each other until the money is gone. */
function addTeam(dir: string, agents: Map<string, Agent>, agent: Agent) {
  const wrong = (why: string) => new Error(`${join(dir, agent.name, agent.flow ? "flow.ts" : "agent.md")}: ${why}`);
  const team = agent.team.map((name) => {
    const member = agents.get(name);
    if (!member) throw wrong(`there is no agent "${name}" for its team. There is ${[...agents.keys()].join(", ")}`);
    return member;
  });
  const below = new Set<string>();
  for (let level = agent.team; level.length;) {
    if (level.includes(agent.name)) throw wrong("its team leads back to itself");
    level = level.flatMap((name) => (below.has(name) ? [] : (below.add(name), agents.get(name)?.team ?? [])));
  }
  if (agent.flow) {
    agent.members = team;
    return;
  }
  agent.tools = [...agent.tools, "ask_agent"];
  agent.has.ask_agent = askAgent(team);
}

/** An agent whose next step is decided by code: agents/<name>/flow.ts. For everybody else it is an agent like others. */
async function readFlow(dir: string, name: string): Promise<Agent> {
  const file = join(dir, "flow.ts");
  if (await Bun.file(join(dir, "agent.md")).exists())
    throw new Error(`${dir}: agent.md lets a model decide what is next and flow.ts lets code do it, so keep one`);
  const found = isBuild ? flows.get(name) : ((await import(resolve(file))) as { default?: Flow }).default;
  if (!found && isBuild) throw new Error(`${file}: a flow is code, so it needs a new build`);
  if (!found?.about || typeof found.run !== "function")
    throw new Error(`${file}: export default flow({ about, team, input, run })`);
  const { about, team = [], dollars = 1 } = found;
  const version = createHash("sha256")
    .update(await Bun.file(file).text())
    .digest("hex")
    .slice(0, 12);
  return {
    name,
    about,
    team: [...team],
    dollars,
    version,
    steps: 0,
    tools: [],
    has: {},
    instructions: "",
    flow: found,
  };
}

async function readAgent(dir: string, name: string, models: string[]): Promise<Agent> {
  const file = join(dir, "agent.md");
  const wrong = (why: string) => new Error(`${file}: ${why}`);
  const text = await Bun.file(file)
    .text()
    .catch(() => {
      throw wrong("this file is missing");
    });
  const [, front, instructions] = /^---\r?\n(.*?)\r?\n---\r?\n(.*)$/s.exec(text) ?? [];
  if (front === undefined || !instructions?.trim())
    throw wrong("write about: between two lines of ---, then what it does");
  let lines: unknown;
  try {
    lines = Bun.YAML.parse(front);
  } catch (error) {
    throw wrong(`the lines at the top can't be read: ${error instanceof Error ? error.message : ""}`);
  }
  const read = Front.safeParse(lines);
  if (!read.success) throw wrong(whatIsWrong(read.error));
  if (read.data.model && !models.includes(read.data.model))
    throw wrong(`there is no model "${read.data.model}" here. There is ${models.join(", ")}`);

  const hash = createHash("sha256").update(text);
  const own: Record<string, Tool> = {};
  for (const { name: tool } of await files(join(dir, "tools"))) {
    if (!tool.endsWith(".ts") || tool.endsWith(".test.ts")) continue;
    const path = join(dir, "tools", tool);
    const id = tool.slice(0, -3);
    hash.update(tool).update(await Bun.file(path).text());
    if (!read.data.tools.includes(id)) throw wrong(`${path} is there, but "tools" doesn't name it`);
    own[id] = await load(`${name}/${id}`, path);
  }
  // A Map, because an object also has a "constructor".
  const all = new Map([...Object.entries(common), ...Object.entries(own)]);
  const has: Record<string, Tool> = {};
  for (const tool of read.data.tools) {
    const found = all.get(tool);
    if (!found) throw wrong(`there is no tool "${tool}". There is ${[...all.keys()].join(", ")}`);
    has[tool] = found;
  }
  const skills: Skill[] = [];
  for (const folder of await files(join(dir, "skills"))) {
    const path = join(dir, "skills", folder.name, "SKILL.md");
    const words = await Bun.file(path)
      .text()
      .catch(() => "");
    const skill = Skill.safeParse(readSkill(words));
    if (!skill.success || skill.data.name !== folder.name)
      throw wrong(
        `${path} needs name: ${folder.name} and a description between two lines of ---, then up to 20,000 letters`,
      );
    hash.update(words);
    skills.push(skill.data);
  }
  if (skills.length) has.use_skill = skillTool(skills);
  const tools = Object.keys(has);
  return {
    ...read.data,
    tools,
    name,
    instructions: instructions.trim(),
    version: hash.digest("hex").slice(0, 12),
    has: onOneMachine(has),
  };
}

async function load(id: string, path: string): Promise<Tool> {
  const found = isBuild ? built.get(id) : ((await import(resolve(path))) as { default?: Tool }).default;
  if (!found && isBuild) throw new Error(`${path}: a tool is code, so it needs a new build`);
  if (!found?.run || !found.input || !found.about)
    throw new Error(`${path}: export default tool({ about, input, run })`);
  // It decides when a person is asked, see runs/policy.ts, and nobody but its author can know.
  if (!found.gives)
    throw new Error(`${path}: say what comes back with gives: ["strangers"], ["private"], both, or [] for neither`);
  return found;
}
