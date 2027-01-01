// bun run questions [--model id] [--only 4,10]: how good are the answers? Twenty questions about made-up files, to a real
// model of your .env. Code checks each answer. It costs money, a cent or two for each question, and stops at $1. Run it
// after a change of the instructions, of the search or of the model. No check runs it.
import { parseArgs } from "node:util";
import { probes } from "../src/features/feedback/questions.ts";
import { tryProbe } from "../src/features/feedback/questions.server.ts";
import { DOLLAR } from "../src/features/usage/cost.ts";
import { models } from "../src/server/models.server.ts";
import { openPglite } from "../src/server/pglite.server.ts";

const { values } = parseArgs({ options: { model: { type: "string" }, only: { type: "string" } } });
const model = values.model ? models().find(({ id }) => id === values.model) : models()[0];
if (!model || model.id === "scripted") {
  console.error(
    `Needs a model and its key. There are: ${models()
      .map(({ id }) => id)
      .join(", ")}`,
  );
  process.exit(1);
}
const only = values.only?.split(",").map(Number);
const all = probes().map((probe, at) => ({ probe, number: at + 1 }));
// Nothing of your own database is read or written.
const db = await openPglite("memory");
console.log(`Asking ${model.name}\n`);
let [cost, right, asked] = [0, 0, 0];
for (const { probe, number } of all.filter((one) => !only || only.includes(one.number))) {
  if (cost > DOLLAR) {
    console.log("\nStopped: a dollar is spent.");
    break;
  }
  const { text, wrong, cost: spent } = await tryProbe(db, probe, model.id);
  cost += spent;
  asked += 1;
  if (!wrong) right += 1;
  console.log(`${wrong ? "✖" : "✔"} ${String(number).padStart(2)}  ${probe.name}`);
  if (wrong) console.log(`      ${wrong}\n      ${text.replace(/\s+/g, " ").slice(0, 300)}`);
}
console.log(`\n${right} of ${asked} right, for $${(cost / DOLLAR).toFixed(4)}.`);
console.log("One more or less is chance. Ask those again with --only before you believe it.");
process.exit(right === asked ? 0 : 1);
