// bun run add <block …> [--dry-run] [--by-hand]: puts blocks of .agents/skills/blocks/ into this project, with everything
// they need. Without a name it lists them. bun run blocks says which are here and what you changed.
// It plans first. When anything is in the way, nothing is written: a file, table or export with the same name, or a place
// that is gone from a file of yours. --by-hand goes on without such a place and prints what you have to put in yourself.
// What is here already belongs to this project. A second run leaves it alone and brings what is missing.
// When it is stopped in the middle, the next run goes on: template.json has what isn't finished under "adding".
import { existsSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { type About, aboutOf, forProject, hash, LISTS, planFor, projectAt, readBlocks, since } from "./blocks.ts";

const root = join(import.meta.dirname, "..");
const folder = join(root, ".agents/skills/blocks");

function run(command: string[]) {
  const { exitCode } = Bun.spawnSync(command, { cwd: root, stdio: ["inherit", "inherit", "inherit"] });
  if (exitCode !== 0)
    throw new Error(`"${command.join(" ")}" failed. Mend that, then run the same "bun run add" again: it goes on.`);
}

/** Whole or not at all, also when the power goes. */
async function write(path: string, text: string) {
  await Bun.write(join(root, `${path}.new`), text);
  renameSync(join(root, `${path}.new`), join(root, path));
}
const note = (about: About) => write("template.json", `${JSON.stringify(about, null, 2)}\n`);

/** Which blocks are here, and what happened to them since. */
function status() {
  const blocks = readBlocks(folder);
  const { blocks: here = {}, adding = [] } = aboutOf(root);
  if (!Object.keys(here).length) console.info("No block is here yet. bun run add lists them.");
  for (const [name, one] of Object.entries(here)) {
    const { files, isNewer } = since(root, one, blocks.get(name));
    const yours = files.filter(([, change]) => change !== "same");
    console.info(
      `${name.padEnd(12)} from ${one.version}, ${files.length} files${yours.length ? `, ${yours.length} changed by you` : ""}${isNewer ? ". .agents/skills/blocks/ has another version of it" : ""}`,
    );
    for (const [path, change] of yours) console.info(`  ${change === "gone" ? "-" : "~"} ${path}`);
  }
  if (adding.length)
    console.info(`\n! Not finished: ${adding.join(", ")}. Go on with: bun run add ${adding.join(" ")}`);
  return adding.length ? 1 : 0;
}

async function add(args: string[]) {
  const blocks = readBlocks(folder);
  const about = aboutOf(root);
  const asked = args.includes("--all") ? [...blocks.keys()] : args.filter((arg) => !arg.startsWith("--"));
  const unknown = asked.filter((name) => !blocks.has(name));
  if (!asked.length || unknown.length) {
    if (unknown.length) console.error(`There is no block "${unknown.join('", "')}".\n`);
    console.info("bun run add <block …> [--dry-run]\n");
    for (const { name, title } of blocks.values())
      console.info(`  ${about.blocks?.[name] ? "✔" : " "} ${name.padEnd(12)} ${title}`);
    return unknown.length ? 1 : 0;
  }
  const dry = args.includes("--dry-run");
  const began = about.adding ?? [];
  if (began.length) console.info(`The last run was stopped, so this one goes on with ${began.join(", ")}.`);
  const plan = planFor(root, blocks, [...new Set([...began, ...asked])], about);
  const { chosen, files, sql, problems, byHand, notes } = plan;
  const isStuck = byHand.length > 0 && !args.includes("--by-hand");

  console.info(`${dry || problems.length || isStuck ? "Would add" : "Adding"} ${chosen.join(", ")}`);
  for (const path of [...files.keys()].toSorted())
    console.info(`  ${existsSync(join(root, path)) ? "~" : "+"} ${path}`);
  if ([...files.keys()].some((path) => path.endsWith("/tables.server.ts"))) console.info("  + drizzle/…: their tables");
  for (const { name } of sql) console.info(`  + drizzle/…_${name}.sql`);
  if (!files.size && !sql.length && !began.length) console.info("  Everything is there already.");
  for (const line of notes) console.info(`! ${line}`);
  for (const piece of byHand) console.info(`\n! This has no place any more, or two. ${piece}`);
  if (problems.length || isStuck) {
    for (const line of problems) console.error(`✖ ${line}`);
    console.error(
      problems.length
        ? "\nNothing was changed. Compare the files, or take the parts that you need out of the block by hand."
        : "\nNothing was changed. With --by-hand everything else goes in, and these lines are yours to place.",
    );
    return 1;
  }
  if (dry) return 0;

  if (files.size || sql.length || began.length) {
    await note({ ...about, adding: chosen });
    for (const [path, body] of files) await write(path, body);
    // A line that several blocks write into can get too long, and none of them knows.
    const is = projectAt(root);
    const own = new Map(chosen.map((name) => [name, forProject(blocks.get(name)!, is)]));
    // After a stop nobody knows how far it came. Each of these steps can be done twice.
    const again = began.flatMap((name) => own.get(name)!.files.map(({ path }) => path));
    const touched = [...new Set([...files.keys(), ...again])];
    const formatted = touched.filter((path) => /\.(tsx?|css|json)$/.test(path));
    if (formatted.length) run(["bun", "fmt", "--no-script", ...formatted]);
    if (files.has("package.json") || began.length) run(["bun", "install"]);
    const called = (args.includes("--all") ? ["blocks"] : asked).join("_").replaceAll("-", "_");
    if (touched.some((path) => path.endsWith("/tables.server.ts")))
      run(["bun", "run", "db:generate", `--name=${called}`]);
    for (const { name, body } of sql) {
      run(["bun", "run", "db:generate", "--custom", `--name=${name}`]);
      const file = readdirSync(join(root, "drizzle"))
        .filter((one) => one.endsWith(`_${name}.sql`))
        .toSorted()
        .at(-1)!;
      await write(`drizzle/${file}`, body);
    }
    // The router writes its list of pages while it builds.
    if (touched.some((path) => path.startsWith("src/routes/"))) run(["bun", "run", "build"]);

    const now = Object.fromEntries(
      chosen
        .filter((name) => !about.blocks?.[name] || began.includes(name))
        .map((name) => {
          const { files: whole, mark } = own.get(name)!;
          const paths = whole.map(({ path }) => path).filter((path) => !(path in LISTS));
          return [
            name,
            {
              version: about.version ?? "",
              mark,
              files: Object.fromEntries(paths.map((path) => [path, hash(readFileSync(join(root, path), "utf8"))])),
            },
          ];
        }),
    );
    const { adding: _, ...rest } = about;
    await note({ ...rest, blocks: { ...about.blocks, ...now } });
    console.info("\nRead the new migration in drizzle/, then: bun run check");
  }
  // From here on it's their code, and these two sections say how to go on with it.
  console.info(`\n"Where it stops" and "Build on it" stand in the README.md of each, in .agents/skills/blocks/:`);
  console.info(`  ${chosen.join("  ")}`);
  return 0;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const done = args[0] === "--status" ? status() : add(args);
  process.exit(
    await Promise.resolve(done).catch((error: unknown) => {
      console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}`);
      return 1;
    }),
  );
}
