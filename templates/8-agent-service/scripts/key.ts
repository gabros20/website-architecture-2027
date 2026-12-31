// bun run key add <name> [--may read,work,answer,for] [--dollars 5] [--agents a,b] [--apps shop.example]: makes a key for
// a program that may ask. It is shown once. The same name again gets a new key, and the old one stops working.
// bun run key change <name> with the same options changes only what you name, and the key stays.
// bun run key remove <name>, bun run key list. Without --agents a key is for every agent, without --apps for no other app.
import { parseArgs } from "node:util";
import { changeKey, FIRST, type For, newKey, setKey, takeKey } from "../src/features/callers/store.server.ts";
import { callers, RIGHTS, type Right } from "../src/features/callers/tables.server.ts";
import { getDb } from "../src/server/db.server.ts";

const text = { type: "string" } as const;
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { may: text, dollars: text, agents: text, apps: text },
});
const [command, name] = positionals;
const listOf = (said: string) => (said === "all" ? null : said.split(",").filter(Boolean));
const only: For = {
  ...(values.agents !== undefined && { agents: listOf(values.agents) }),
  ...(values.apps !== undefined && { apps: listOf(values.apps) }),
};
const may = values.may?.split(",") as Right[] | undefined;
const dollars = values.dollars === undefined ? undefined : Number(values.dollars);
const isFine = (dollars === undefined || dollars > 0) && (may ?? []).every((right) => RIGHTS.includes(right));
const db = await getDb();

if (command === "add" && name && name !== FIRST && isFine) {
  const key = newKey();
  const [rights, most] = [may ?? ["read", "work"], dollars ?? 5];
  await setKey(db, name, key, rights as Right[], most, only);
  console.error(`${name} may ${rights.join(", ")} and spend $${most} a day. This is the only time you see the key:`);
  console.log(key);
} else if (command === "change" && name && name !== FIRST && isFine && Object.keys(values).length) {
  const done = await changeKey(db, name, { ...only, ...(may && { may }), ...(dollars && { dollars }) });
  console.log(done ? `Changed. ${name} keeps its key` : `There is no ${name}`);
} else if (command === "remove" && name && name !== FIRST) {
  console.log((await takeKey(db, name)) ? `The key of ${name} no longer works` : `There is no ${name}`);
} else if (command === "list") {
  for (const row of await db.select().from(callers)) {
    const [agents, apps] = [row.agents, row.apps].map((list) => (list ? list.join(",") || "none" : "all"));
    const rights = row.hash ? row.may.join(",") : "no key";
    console.log(`${row.name.padEnd(20)} ${rights}  $${row.dollars} a day  agents: ${agents}  apps: ${apps}`);
  }
} else {
  const more = `[--may ${RIGHTS.join(",")}] [--dollars 5] [--agents all] [--apps shop.example]`;
  console.error(
    `bun run key add <name> ${more}\nbun run key change <name> ${more}\nbun run key remove <name>\nbun run key list`,
  );
  process.exit(2);
}
process.exit(0);
