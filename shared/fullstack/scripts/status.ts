// bun run blocks                which blocks are here, and which of their files you changed
// bun run blocks diff <block>   what you changed, what the block in .agents/skills/blocks/ has new, and where both did
// bun run blocks uses <block>   who calls it, and what would have to go with it
// bun run blocks data           what is kept about people and how long, and who outside gets something
// It reads and never changes a file. What to do with it is up to you.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  aboutOf,
  forProject,
  type Here,
  hash,
  imports,
  insert,
  LISTS,
  projectAt,
  readBlocks,
  since,
  tablesIn,
} from "./blocks.ts";
import { tellKept } from "./kept.ts";

const root = join(import.meta.dirname, "..");
const folder = ".agents/skills/blocks";
const read = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null);

function status(here: Record<string, Here>, adding: string[]) {
  const blocks = readBlocks(join(root, folder));
  if (!Object.keys(here).length) console.info("No block is here yet. bun run add lists them.");
  for (const [name, one] of Object.entries(here)) {
    const { files, isNewer } = since(root, one, blocks.get(name));
    const yours = files.filter(([, change]) => change !== "same");
    console.info(
      `${name.padEnd(12)} from ${one.version}, ${files.length} files${yours.length ? `, ${yours.length} changed by you` : ""}${isNewer ? `. ${folder}/ has another version of it` : ""}`,
    );
    for (const [path, change] of yours) console.info(`  ${change === "gone" ? "-" : "~"} ${path}`);
  }
  if (adding.length)
    console.info(`\n! Not finished: ${adding.join(", ")}. Go on with: bun run add ${adding.join(" ")}`);
  return adding.length ? 1 : 0;
}

/** The block as it lies in .agents, for this project. */
function blockHere(name: string) {
  const block = readBlocks(join(root, folder)).get(name);
  return block ? forProject(block, projectAt(root)) : null;
}

/** From one text to another, the way git shows it. */
async function changes(from: string, to: string) {
  const at = mkdtempSync(join(tmpdir(), "blocks-"));
  try {
    await Promise.all([Bun.write(join(at, "a"), from), Bun.write(join(at, "b"), to)]);
    const { stdout } = Bun.spawnSync(["git", "diff", "--no-index", "--no-color", "a", "b"], { cwd: at });
    return stdout.toString().replace(/^[^]*?(?=^@@)/m, "");
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
}

async function diff(name: string, here: Here) {
  const block = blockHere(name);
  if (!block) {
    console.error(`✖ ${folder}/ has no "${name}" any more, so there is nothing to compare with.`);
    return 1;
  }
  let hasTables = false;
  const say = async (path: string, what: string, from?: string, to?: string) => {
    console.info(`${path}: ${what}`);
    if (from !== undefined) console.info(await changes(from, to!));
    hasTables ||= path.endsWith("/tables.server.ts") && what.includes("block");
  };
  // `bun run add` puts lines into the files of blocks too, and those belong there.
  const pieces = Object.keys(aboutOf(root).blocks ?? {}).flatMap((one) => blockHere(one)?.pieces ?? []);
  for (const { path, body: whole } of block.files) {
    if (path in LISTS) continue;
    const body = pieces.filter(({ into }) => into === path).reduce((text, piece) => insert(text, piece) ?? text, whole);
    const mine = read(path);
    const had = here.files[path];
    if (mine === body) continue;
    if (mine === null) await say(path, had ? "you took it out" : "new in the block, and not here");
    else if (had === hash(body)) await say(path, "changed by you. - the block, + yours", body, mine);
    else if (had === hash(mine)) await say(path, "new in the block. - yours, + the block", mine, body);
    else await say(path, "changed by you and in the block. - yours, + the block", mine, body);
  }
  for (const path of Object.keys(here.files))
    if (!block.files.some((file) => file.path === path) && read(path) !== null)
      await say(path, "the block doesn't have it any more");
  for (const piece of block.pieces) {
    if (/\.json$|^\.env/.test(piece.into)) continue;
    const text = read(piece.into);
    if (text === null || insert(text, piece) !== text)
      console.info(`${piece.into}: it doesn't have these lines, or says them in other words\n${piece.body}`);
  }
  if (hasTables) console.info("After you take over a change of a table: bun run db:generate, and read what it writes.");
  console.info("Nothing was changed.");
  return 0;
}

/** The names that a file takes from another one. */
const taken = (path: string, body: string, from: string) =>
  [...body.matchAll(/(?:import|export)\s+(?:type\s+)?(\{[^}]*\}|\*(?: as \w+)?|\w+)\s+from "(\.[^"]+)"/g)]
    .filter(([, , to]) => join(dirname(path), to!) === from)
    .map(([, names]) =>
      names!
        .replace(/[{}]|\btype\b/g, "")
        .replace(/\s+/g, " ")
        .replace(/,\s*$/, "")
        .trim(),
    )
    .join(", ");

function uses(name: string, here: Here, all: Record<string, Here>) {
  const owner = new Map(
    Object.entries(all).flatMap(([block, one]) => Object.keys(one.files).map((path) => [path, block])),
  );
  const mine = Object.keys(here.files).filter((path) => read(path) !== null);
  // A file that a second block brought as well stays with that one.
  const own = new Set(
    mine.filter((path) => !Object.entries(all).some(([block, one]) => block !== name && path in one.files)),
  );
  const callers: string[] = [];
  const lines: string[] = [];
  // Hidden folders are not read, and the packages of others don't call us.
  const code = readdirSync(root, { withFileTypes: true })
    .filter((one) => one.isDirectory() && !/^\.|^node_modules$/.test(one.name))
    .flatMap(({ name: at }) => [...new Bun.Glob(`${at}/**/*.{ts,tsx}`).scanSync({ cwd: root })]);
  for (const path of code.toSorted()) {
    if (own.has(path)) continue;
    const body = read(path)!;
    const asked = imports(path, body).filter((one) => own.has(one));
    if (!asked.length) continue;
    if (path in LISTS) lines.push(path);
    else
      callers.push(
        `  ${(owner.get(path) ?? "yours").padEnd(12)} ${path}: ${[...new Set(asked.map((one) => taken(path, body, one)))].filter(Boolean).join(", ") || asked.join(", ")}`,
      );
  }
  console.info(
    callers.length ? `These call it, and break without it:\n${callers.join("\n")}` : "Nobody else calls it.",
  );

  const block = blockHere(name);
  const pieces = (block?.pieces ?? []).filter((piece) => {
    const text = read(piece.into);
    return text !== null && !/\.json$|^\.env/.test(piece.into) && insert(text, piece) === text;
  });
  const places = [...new Set([...lines, ...pieces.map(({ into }) => into)])].toSorted();
  console.info(`\nTo take it out:\n  ${own.size} files of its own, listed in template.json under blocks.${name}`);
  if (places.length) console.info(`  Its lines in ${places.join(", ")}`);
  const tables = [...own]
    .filter((path) => path.endsWith("/tables.server.ts"))
    .flatMap((path) => tablesIn(read(path)!).tables);
  if (tables.length)
    console.info(
      `  Its tables with everything in them: ${tables.join(", ")}. They stay until a migration of yours drops them`,
    );
  const kinds = [...own]
    .filter((path) => path.endsWith("/jobs.server.ts"))
    .flatMap((path) => tablesIn(read(path)!).names);
  if (kinds.length)
    console.info(
      `  Its jobs that are still planned: ${kinds.join(", ")}. Nobody does them any more, and the alarm says that they are late`,
    );
  const settings = (block?.pieces ?? [])
    .filter(({ into }) => into === ".env.example")
    .flatMap(({ body }) => [...body.matchAll(/^(?:# )?([A-Z][A-Z\d_]+)=/gm)].map(([, one]) => one!));
  if (settings.length) console.info(`  Its settings, where nobody else reads them: ${settings.join(", ")}`);
  console.info("\nNothing was changed. When the calls are gone, `bun run check` says what you forgot.");
  return 0;
}

if (import.meta.main) {
  const [what, name = ""] = process.argv.slice(2);
  const { blocks = {}, adding = [] } = aboutOf(root);
  const one = Object.hasOwn(blocks, name) ? blocks[name] : undefined;
  if (!what) process.exit(status(blocks, adding));
  if (what === "data") {
    await tellKept(root);
    process.exit(0);
  }
  if (what !== "diff" && what !== "uses") {
    console.error("bun run blocks, bun run blocks data, bun run blocks diff <block>, bun run blocks uses <block>");
    process.exit(1);
  }
  if (!one) {
    console.error(`✖ "${name}" is not here. bun run blocks lists those that are.`);
    process.exit(1);
  }
  process.exit(what === "diff" ? await diff(name, one) : uses(name, one, blocks));
}
