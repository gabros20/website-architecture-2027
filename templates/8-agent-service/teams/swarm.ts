// bun teams/swarm.ts <agent> [--dollars 5] [--at-once 10] < tasks.txt: one task for each line, many at a time.
// Each result is a line of JSON on stdout, as soon as it is there. Start it again after a crash, and nothing is done
// twice. Ends with 1 when some of them failed. Another list is another swarm with money of its own, unless both have the
// same --name: then the lines that are done stay done, and all share the money.
import { parseArgs } from "node:util";
import { connect, type Client } from "../src/client.ts";
import { spent, team, type Options, type Read } from "./team.ts";

export type Result<T> = { task: string; ok: true; result: T } | { task: string; ok: false; why: string };

/** `read` decides whether a result is good enough: run a test, look something up, count. That is code and no model. */
export async function swarm<T>(
  client: Pick<Client, "run" | "tell">,
  agent: string,
  tasks: string[],
  options: Options & { read: Read<T>; done?: (result: Result<T>) => void },
): Promise<Result<T>[]> {
  const { read, done, ...rest } = options;
  const { ask } = team(client, rest);
  return Promise.all(
    [...new Set(tasks)].map(async (task) => {
      const result = await ask(agent, task, read).then(
        (value): Result<T> => ({ task, ok: true, result: value }),
        (error: unknown): Result<T> => ({
          task,
          ok: false,
          why: error instanceof Error ? error.message : String(error),
        }),
      );
      done?.(result);
      return result;
    }),
  );
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dollars: { type: "string", default: "5" },
      "at-once": { type: "string", default: "10" },
      name: { type: "string" },
    },
  });
  const [agent] = positionals;
  const tasks = agent ? (await Bun.stdin.text()).split("\n").flatMap((line) => line.trim() || []) : [];
  if (!agent || !tasks.length) {
    console.error("bun teams/swarm.ts <agent> [--dollars 5] [--at-once 10] [--name mine] < tasks.txt");
    process.exit(2);
  }
  const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
  const hash = new Bun.CryptoHasher("sha256")
    .update(JSON.stringify([agent, tasks]))
    .digest("hex")
    .slice(0, 16);
  const client = connect(AGENT_URL, AGENT_KEY);
  const name = `swarm:${values.name ? `${agent}:${values.name}` : hash}`;
  const results = await swarm(client, agent, tasks, {
    name,
    dollars: Number(values.dollars),
    atOnce: Number(values["at-once"]),
    read: (said) => said,
    done: (result) => console.log(JSON.stringify(result)),
  });
  const failed = results.filter((result) => !result.ok).length;
  console.error(`${results.length - failed} done, ${failed} failed, $${(await spent(client, name)).toFixed(2)}`);
  process.exitCode = failed ? 1 : 0;
}
