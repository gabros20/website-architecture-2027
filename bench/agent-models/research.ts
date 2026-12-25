// bun --preload ./names.ts research.ts <folder> <round> [arms] [questions]: the same questions for a team, for one agent,
// and for one that decides itself whom to ask. All with the same money, on the web of world.ts. No model grades: each
// answer has to contain what is right, and a person reads them all.
import { connect, Ended } from "../../templates/8-agent-service/src/client.ts";
import { readPage } from "../../templates/8-agent-service/src/server/page.server.ts";
import { editorOf, research } from "../../templates/8-agent-service/teams/research.ts";
import { spent, team } from "../../templates/8-agent-service/teams/team.ts";
import { questions } from "./world.ts";

const [folder = ".", round = "1", arms = "team,alone,lead", only = ""] = process.argv.slice(2);
const client = connect(process.env.AGENT_URL!, process.env.AGENT_KEY!);
const DOLLARS = 0.6;

async function one(arm: string, id: string) {
  const { text, right } = questions.find((question) => question.id === id)!;
  const name = `real:${round}:${arm}:${id}`;
  const said: string[] = [];
  const start = performance.now();
  const open = (url: string) => readPage(url);
  let answer = "";
  let error = "";
  try {
    if (arm === "team") answer = await research(client, text, { name, dollars: DOLLARS, open, say: (line) => void said.push(line) });
    else answer = await team(client, { name, dollars: DOLLARS }).ask(arm === "lead" ? "lead" : "researcher", text);
  } catch (problem) {
    error = problem instanceof Ended ? `${problem.message} ${problem.task.result ?? ""}` : String(problem);
  }
  const seconds = (performance.now() - start) / 1000;
  const dollars = (await Promise.all([name, editorOf(name)].map((group) => spent(client, group)))).reduce((a, b) => a + b, 0);
  const missing = Object.entries(right).flatMap(([what, words]) => (words.test(answer) ? [] : [what]));
  const all = Object.keys(right).length;
  await Bun.write(`${folder}/${round}-${arm}-${id}.json`, JSON.stringify({ arm, id, round, answer, error, seconds, dollars, all, missing, said }, null, 1));
  console.log(`${id.padEnd(10)} ${arm.padEnd(6)} ${all - missing.length}/${all} $${dollars.toFixed(3)} ${seconds.toFixed(0)}s ${missing.join(", ")} ${error}`);
}

const list = questions.filter(({ id }) => !only || only.split(",").includes(id)).flatMap(({ id }) => arms.split(",").map((arm) => [arm, id] as const));
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let next = list.shift(); next; next = list.shift()) await one(...next);
}));
