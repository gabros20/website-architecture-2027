// bun run agents: reads every folder in agents/ the way the server does at its start. Mistakes come out here first.
import { readAgents } from "../src/features/agents/read.server.ts";
import { env } from "../src/server/env.server.ts";
import { models } from "../src/server/models.server.ts";

try {
  // Without a key for a model there is only the script, which can't say whether the name of a model is right.
  const offered = models().map((model) => model.id);
  for (const { name, version, has } of (await readAgents(env().AGENTS, offered)).values())
    console.log(`✔ ${name} ${version}: ${Object.keys(has).join(", ") || "no tools"}`);
} catch (error) {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
