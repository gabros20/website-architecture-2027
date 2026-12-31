// bun run add <recipe …> [--dry-run]: puts recipes of .agents/skills/recipes/ into this project, with everything they
// need. It plans first. When a file, a table or an export is in the way that says something else, nothing is written at all.
// What template.json says is here already belongs to this project: a second run leaves it and brings what is missing.
// A block of a recipe is a whole file (title="…"), or a piece for a file that exists: into="…" with after="…" or
// before="…". Pieces for .json files are merged, and one for .env.example also reaches env.server.ts and compose.yml.
// when="…" names a file that only some templates have, and the block is for those. when="!…" is for all others.
// migration="…" is SQL that Drizzle can't write from the tables. It becomes a migration of its own, after theirs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..");
const folder = join(root, ".agents/skills/recipes/references");
/** Lists that grow with the project: every feature with such a file has a line in them. */
const LISTS = {
  "src/server/schema.ts": "tables",
  "src/server/jobs.ts": "jobs",
  "src/server/keep.ts": "keep",
  "src/server/rounds.ts": "rounds",
  "src/server/watches.ts": "watches",
  "src/server/repairs.ts": "repairs",
  "src/server/stops.ts": "stops",
  "src/server/leaving.ts": "leaving",
};

export interface Block {
  title?: string;
  into?: string;
  migration?: string;
  after?: string;
  before?: string;
  only?: string;
  /** A file that only some templates have. Without it the block stays out. With "!" in front it's the other way round. */
  when?: string;
  body: string;
}

/** The blocks of a recipe that belong to a file. The others are examples to read. */
export const blocks = (text: string): Block[] =>
  [...text.matchAll(/^```\w+ ([^\n]*(?:title|into|migration)=[^\n]*)\n([^]*?)^```$/gm)].map(([, marks, body]) => ({
    ...(Object.fromEntries(
      [...marks!.matchAll(/(\w+)=(?:"([^"]*)"|'([^']*)')/g)].map(([, name, a, b]) => [name!, a ?? b!]),
    ) as Omit<Block, "body">),
    body: body!,
  }));

/** Whether a block is for this kind of project: its framework, and its languages. */
export function belongs({ title = "", into = "", only }: Block, is: { nextjs: boolean; hungarian: boolean }) {
  const path = title || into;
  const framework =
    only ?? (path.startsWith("src/app/") ? "nextjs" : path.startsWith("src/routes/") ? "tanstack" : null);
  if (framework && (framework === "nextjs") !== is.nextjs) return false;
  return is.hungarian || !/[./]hu\.ts$/.test(path);
}

/** What a file with tables brings into the project: the tables, and the names under which code finds them. */
export const tablesIn = (body: string) => ({
  tables: [...body.matchAll(/pgTable\(\s*"([^"]+)"/g)].map(([, name]) => name!),
  names: [...body.matchAll(/^export (?:const|function|type|interface|class) (\w+)/gm)].map(([, name]) => name!),
});

const count = (text: string, part: string) => text.split(part).length - 1;

/** Puts a piece beside its anchor: lines beside a line, and words into the middle of one. Null: it has no place. */
export function insert(text: string, { after, before, body }: Block) {
  const piece = body.replace(/\n$/, "");
  if (text.includes(piece)) return text;
  const anchor = (after ?? before)!;
  if (count(text, anchor) !== 1) return null;
  const at = text.indexOf(anchor) + (after ? anchor.length : 0);
  const [head, tail] = [text.slice(0, at), text.slice(at)];
  if (after) return tail.startsWith("\n") ? `${head}\n${piece}${tail}` : head + piece + tail;
  return head.endsWith("\n") || !head ? head + body + tail : head + piece + tail;
}

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };
const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Adds what is missing. What the project already says stays. */
export function merge(mine: Json | undefined, more: Json): Json {
  if (mine === undefined) return more;
  if (Array.isArray(mine) && Array.isArray(more))
    return [...mine, ...more.filter((one) => !mine.some((had) => JSON.stringify(had) === JSON.stringify(one)))];
  if (!isObject(mine) || !isObject(more)) return mine;
  return { ...mine, ...Object.fromEntries(Object.entries(more).map(([key, value]) => [key, merge(mine[key], value)])) };
}

/** The files that a file asks for with a relative import. */
export const imports = (path: string, body: string) =>
  [...body.matchAll(/(?:from|import\(|import) ?"(\.[^"]+)"/g)].map(([, to]) => join(dirname(path), to!));

const has = (path: string) => existsSync(join(root, path));
const at = (feature: string) => `src/features/${feature}/tables.server.ts`;

function run(command: string[]) {
  const { exitCode } = Bun.spawnSync(command, { cwd: root, stdio: ["inherit", "inherit", "inherit"] });
  if (exitCode !== 0) throw new Error(`"${command.join(" ")}" failed. The files of the recipe are in place.`);
}

async function main(args: string[]) {
  const recipes = new Map(
    readdirSync(folder)
      .toSorted()
      .map((file) => [file.replace(/\.md$/, ""), readFileSync(join(folder, file), "utf8")]),
  );
  const dry = args.includes("--dry-run");
  const wanted = args.includes("--all") ? [...recipes.keys()] : args.filter((arg) => !arg.startsWith("--"));
  const unknown = wanted.filter((name) => !recipes.has(name));
  if (!wanted.length || unknown.length) {
    if (unknown.length) console.error(`There is no recipe "${unknown.join('", "')}".\n`);
    console.info("bun run add <recipe …> [--dry-run]\n");
    for (const [name, text] of recipes) console.info(`  ${name.padEnd(12)} ${/^# (.*)$/m.exec(text)![1]}`);
    return unknown.length ? 1 : 0;
  }

  const is = { nextjs: has("src/app"), hungarian: has("src/words/hu.ts") };
  const mine = (text: string) =>
    is.hungarian ? text : text.replace(/^.*\/\/ hungarian:start\n[^]*?\/\/ hungarian:end\n|^.*\/\/ hungarian\n/gm, "");
  const fits = (when = "") => !when || (when.startsWith("!") ? !has(when.slice(1)) : has(when));
  const partsOf = (name: string) =>
    blocks(recipes.get(name)!)
      .filter((block) => belongs(block, is) && fits(block.when))
      .map((block) => ({ ...block, name, body: mine(block.body) }));

  // What a recipe needs is what its code imports, so there is no second list that could be wrong.
  const chosen: string[] = [];
  const missing = new Set<string>();
  const choose = (name: string) => {
    if (chosen.includes(name)) return;
    chosen.push(name);
    const own = partsOf(name);
    for (const { title, into, body } of own)
      for (const path of imports((title ?? into)!, body)) {
        if (has(path) || own.some((block) => block.title === path)) continue;
        const from = [...recipes.keys()].filter((other) => partsOf(other).some((block) => block.title === path));
        if (!from.length) missing.add(`${path}, which "${name}" needs`);
        else if (!from.some((other) => chosen.includes(other))) choose(from[0]!);
      }
  };
  wanted.forEach(choose);

  // The plan: every file as it will be.
  const files = new Map<string, string>();
  const read = (path: string) => files.get(path) ?? (has(path) ? readFileSync(join(root, path), "utf8") : null);
  const inTheWay = new Set<string>();
  const byHand: string[] = [];
  const put = (block: Block) => {
    const path = block.into!;
    const text = read(path);
    const now = text === null ? null : insert(text, block);
    if (now === null)
      byHand.push(`${path}, ${block.after ? "after" : "before"} \`${block.after ?? block.before}\`:\n${block.body}`);
    else if (now !== text) files.set(path, now);
  };
  const parts = chosen.flatMap(partsOf);
  // What is in the project already belongs to its owner. It gets what is missing, and nothing of theirs is touched.
  const about = JSON.parse(read("template.json") ?? "{}") as { version?: string; recipes?: Record<string, string> };
  const isTheirs = (name: string) => Object.hasOwn(about.recipes ?? {}, name);
  for (const { name, title, body } of parts) {
    if (!title || (isTheirs(name) && has(title))) continue;
    const text = read(title);
    if (text === null) files.set(title, body);
    else if (text !== body && !(title in LISTS)) inTheWay.add(title);
  }
  for (const block of parts) {
    const { into, body } = block;
    if (!into) continue;
    if (into.endsWith(".json")) {
      const more = JSON.parse(body, (_, value: Json) =>
        Array.isArray(value)
          ? value.filter((one) => is.hungarian || typeof one !== "string" || !one.startsWith("/hu/"))
          : value,
      ) as Json;
      const text = read(into) ?? "{}";
      const now = `${JSON.stringify(merge(JSON.parse(text) as Json, more), null, 2)}\n`;
      if (JSON.stringify(JSON.parse(now)) !== JSON.stringify(JSON.parse(text))) files.set(into, now);
    } else if (into === ".env.example") {
      const text = read(into) ?? "";
      const names = [...body.matchAll(/^(?:# )?([A-Z][A-Z\d_]+)=/gm)].map(([, name]) => name!);
      if (!names.every((name) => new RegExp(`^(# )?${name}=`, "m").test(text)))
        files.set(into, `${text.trimEnd()}\n${body}`);
      for (const name of names) {
        const settings = "src/server/env.server.ts";
        const type = name.endsWith("_URL") ? "z.url()" : "z.string()";
        if (!new RegExp(`^  ${name}: `, "m").test(read(settings) ?? ""))
          put({ into: settings, after: "const Env = z.object({", body: `  ${name}: z.optional(${type}),\n` });
        const compose = "deploy/compose.yml";
        if (!new RegExp(`^ {6}${name}: `, "m").test(read(compose) ?? ""))
          put({ into: compose, before: "      # Not passed on:", body: `      ${name}: \${${name}:-}\n` });
      }
    } else if (!isTheirs(block.name)) put(block);
  }
  // The lists, from the features that are there now.
  const features = new Set([...files.keys()].flatMap((path) => /^src\/features\/([^/]+)\//.exec(path)?.[1] ?? []));
  for (const name of readdirSync(join(root, "src/features"))) features.add(name);
  for (const [list, kind] of Object.entries(LISTS)) {
    const text = read(list);
    if (text === null) continue;
    const lines = [...features]
      .toSorted()
      .filter((name) => read(`src/features/${name}/${kind}.server.ts`) !== null)
      .map((name) => `export * from "../features/${name}/${kind}.server.ts";\n`)
      .filter((line) => !text.includes(line.trim()));
    if (lines.length) files.set(list, `${text.trimEnd()}\n${lines.join("")}`);
  }
  // Drizzle takes two tables with one name for the same, and schema.ts can't export a name twice.
  const taken: string[] = [];
  const holders = new Map<string, string>();
  for (const name of [...features].toSorted((a, b) => Number(files.has(at(a))) - Number(files.has(at(b))))) {
    const { tables, names } = tablesIn(read(at(name)) ?? "");
    for (const [key, says] of [
      ...tables.map((one) => [`table ${one}`, `The table "${one}" is there`] as const),
      ...names.map((one) => [one, `"${one}" is exported`] as const),
    ])
      if (holders.has(key)) taken.push(`${says} already, in ${holders.get(key)}. ${at(name)} has it too.`);
      else holders.set(key, at(name));
  }
  const migrations = has("drizzle") ? readdirSync(join(root, "drizzle")) : [];
  const isThere = (name: string) => migrations.some((file) => file.endsWith(`_${name}.sql`));
  const ownSql = parts.filter(({ migration }) => migration && !isThere(migration));

  if (inTheWay.size || missing.size || taken.length) {
    for (const path of inTheWay) console.error(`✖ ${path} is there already and says something else.`);
    for (const path of missing) console.error(`✖ Nothing has ${path}.`);
    for (const line of taken) console.error(`✖ ${line}`);
    console.error("\nNothing was changed. Compare the files, or take the parts you need out of the recipe by hand.");
    return 1;
  }
  console.info(`${dry ? "Would add" : "Adding"} ${chosen.join(", ")}`);
  for (const path of [...files.keys()].toSorted()) console.info(`  ${has(path) ? "~" : "+"} ${path}`);
  for (const { migration } of ownSql) console.info(`  + drizzle/…_${migration}.sql`);
  if (!files.size && !ownSql.length) console.info("  Everything is there already.");
  if (!dry) {
    // Which version they came from, for the day when the template has a better one.
    const from = Object.fromEntries(chosen.map((name) => [name, about.version ?? ""]));
    if (files.size) files.set("template.json", `${JSON.stringify(merge(about, { recipes: from }), null, 2)}\n`);
    for (const [path, body] of files) await Bun.write(join(root, path), body);
    // A line that several recipes write into can get too long, and none of them knows.
    const written = [...files.keys()].filter((path) => /\.(tsx?|css|json)$/.test(path));
    if (written.length) run(["bun", "fmt", "--no-script", ...written]);
    if (files.has("package.json")) run(["bun", "install"]);
    if ([...files.keys()].some((path) => path.endsWith("/tables.server.ts"))) run(["bun", "run", "db:generate"]);
    for (const { migration, body } of ownSql) {
      run(["bun", "run", "db:generate", "--custom", `--name=${migration}`]);
      const file = readdirSync(join(root, "drizzle")).find((one) => one.endsWith(`_${migration}.sql`));
      await Bun.write(join(root, "drizzle", file!), body);
    }
    // The router writes its list of pages while it builds.
    if ([...files.keys()].some((path) => path.startsWith("src/routes/"))) run(["bun", "run", "build"]);
  }
  for (const piece of byHand) console.info(`\n! By hand: ${piece}`);
  if (!dry && files.size) console.info("\nRead the new migration in drizzle/, then: bun run check");
  // From here on it's their code, and these two sections say how to go on with it.
  console.info(`\n"Where it stops" and "Build on it" stand in .agents/skills/recipes/references/:`);
  console.info(`  ${chosen.map((name) => `${name}.md`).join("  ")}`);
  return byHand.length ? 1 : 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
