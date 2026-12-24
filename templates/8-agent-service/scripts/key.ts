// bun run key add <name> [--may read,work,answer,for] [--dollars 5]: makes a key for a program that may ask. It is shown
// once. The same name again gets a new key, and the old one stops working. bun run key remove <name>, bun run key list.
import { parseArgs } from "node:util";
import { newKey, setKey, takeKey, FIRST } from "../src/features/callers/store.server.ts";
import { callers, RIGHTS, type Right } from "../src/features/callers/tables.server.ts";
import { getDb } from "../src/server/db.server.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { may: { type: "string", default: "read,work" }, dollars: { type: "string", default: "5" } },
});
const [command, name] = positionals;
const may = values.may.split(",") as Right[];
const dollars = Number(values.dollars);
const db = await getDb();

if (command === "add" && name && name !== FIRST && dollars > 0 && may.every((right) => RIGHTS.includes(right))) {
  const key = newKey();
  await setKey(db, name, key, may, dollars);
  console.error(`${name} may ${may.join(", ")} and spend $${dollars} a day. This is the only time you see the key:`);
  console.log(key);
} else if (command === "remove" && name && name !== FIRST) {
  console.log((await takeKey(db, name)) ? `The key of ${name} no longer works` : `There is no ${name}`);
} else if (command === "list") {
  for (const row of await db.select().from(callers))
    console.log(`${row.name.padEnd(20)} ${row.hash ? row.may.join(",") : "no key"}  $${row.dollars} a day`);
} else {
  console.error(
    `bun run key add <name> [--may ${RIGHTS.join(",")}] [--dollars 5]\nbun run key remove <name>\nbun run key list`,
  );
  process.exit(2);
}
process.exit(0);
