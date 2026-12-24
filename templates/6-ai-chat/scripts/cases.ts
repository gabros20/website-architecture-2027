// bun run cases: the answers that people corrected, one line of JSON each. It reads the database in DATABASE_URL, or the one for
// development. These are private conversations: keep the file where your database could be, and delete it afterwards.
// bun run cases --try: asks each one again with the instructions as they are now, and says how many answers got closer
// to what the person wanted. Three calls of the first model for each case, which you pay for.
import { heldBack, readCases, tryCase, type Verdict } from "../src/features/feedback/cases.server.ts";
import { instructions } from "../src/features/chat/instructions.ts";
import { getDb } from "../src/server/db.server.ts";
import { models } from "../src/server/models.server.ts";

const short = (text: string) => text.replace(/\s+/g, " ").slice(0, 160);

const cases = await readCases(await getDb());
if (!process.argv.includes("--try")) for (const one of cases) console.log(JSON.stringify(one));
else {
  const model = models()[0]!;
  const groups = { "to work with": count(), "held back": count() };
  let cost = 0;
  console.log(`${cases.length} corrected answers, asked again with ${model.name}\n`);
  for (const [i, one] of cases.entries()) {
    const { verdict, now, cost: spent } = await tryCase(model, instructions, one);
    cost += spent;
    groups[heldBack(i) ? "held back" : "to work with"][verdict]++;
    if (heldBack(i)) continue;
    console.log(
      `${verdict.padEnd(6)}  before  ${short(one.answer)}\n        now     ${short(now)}\n        wanted  ${short(one.better)}\n`,
    );
  }
  for (const [name, n] of Object.entries(groups))
    console.log(`${name.padEnd(12)}  ${n.better} better, ${n.same} same, ${n.worse} worse, ${n.failed} failed`);
  console.log(`\nIt cost $${(cost / 1e9).toFixed(4)}. Keep a change only when the answers held back get better too.`);
  if (cases.length < 100) console.log("With fewer than about 100 cases, chance decides as much as your change.");
}
process.exit(0);

function count(): Record<Verdict, number> {
  return { better: 0, same: 0, worse: 0, failed: 0 };
}
