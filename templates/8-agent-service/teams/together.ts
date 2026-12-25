// bun teams/together.ts <folder> tasks.txt --check "bun run check" [--setup "bun install"] [--dollars 10]
// One task on each line. All are built at the same time, each on a branch of its own that knows nothing of the others.
// Then they come together one after the other, and the check runs again each time: two changes can each be right and
// break each other, also when git sees no conflict. One that doesn't fit is built once more on top of the others.
import { parseArgs } from "node:util";
import type { Client } from "../src/client.ts";
import {
  alone,
  commit,
  factory,
  filesIn,
  gitIn,
  keep,
  keyOf,
  OPTIONS,
  projectAt,
  reportOf,
  service,
  titleOf,
  Unfinished,
  type How,
  type Project,
} from "./factory.ts";
import { NotYet, spent } from "./team.ts";

interface Wanted {
  folder: string;
  /** Where all of them begin. */
  base: string;
  tasks: string[];
  how: Omit<Project, "tar">;
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Gives back the branch with everything that fits together, and the tasks that didn't work out with the reason. */
export async function together(
  client: Pick<Client, "run" | "tell">,
  { folder, base, tasks, how }: Wanted,
  options: How,
) {
  const { say = () => {} } = options;
  const build = factory(client, options);
  const git = gitIn(folder);
  const text = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  const treeOf = (commitId: string) => text("rev-parse", `${commitId}^{tree}`);
  const failed: { task: string; why: string }[] = [];

  /** One task on top of a commit, as a branch. */
  async function branchFor(task: string, from: string, words = task) {
    // A tree is the same after a crash, a commit has the time in it.
    const id = keyOf(await treeOf(from), words, how, options.name);
    const branch = `factory/${id}`;
    const built = await build(words, await projectAt(folder, from, how)).catch(async (error: unknown) => {
      if (!(error instanceof Unfinished) || !error.changes.length) throw error;
      throw new Error(`${error.message}\n${await keep(folder, id, from, titleOf(task), error)}`);
    });
    const message = `${titleOf(task)}\n\n${reportOf(built, how.check)}`;
    return { task, branch, commit: await commit(folder, branch, from, message, built.changes) };
  }

  // The same words are the same task.
  const all = await Promise.all(
    [...new Set(tasks)].map((task) =>
      branchFor(task, base).catch((error: unknown) => {
        say(`Not done: ${titleOf(task)}`);
        failed.push({ task, why: reason(error) });
      }),
    ),
  );

  let line = base;
  /** Both together, when git can do it and the check says yes. */
  async function join(made: { branch: string; commit: string }) {
    const tree = await text("merge-tree", "--write-tree", line, made.commit).catch(() => "");
    if (!tree) return "git can't put them together";
    if (tree !== (await treeOf(made.commit))) {
      const why = await build.check(await projectAt(folder, tree, how), [], `together-${tree.slice(0, 12)}`).then(
        () => "",
        (error: unknown) => {
          if (error instanceof NotYet) return error.message;
          throw error;
        },
      );
      if (why) return why;
    }
    line = await text("commit-tree", tree, "-p", line, "-p", made.commit, "-m", `Merge ${made.branch}`);
    return "";
  }
  for (const made of all) {
    if (!made) continue;
    const why = await join(made);
    if (!why) continue;
    say(`Doesn't fit to the others, so once more on top of them: ${titleOf(made.task)}`);
    // With the number of what the others made: after another start they can be more, and then this is another task.
    const there = (await treeOf(line)).slice(0, 12);
    const words = `${made.task}\n\nOthers have changed this project just now, for tasks of their own (state ${there}). What they did has to go on working.`;
    try {
      // It begins where the others are, so it fits, and its own check was the check of everything.
      const again = await branchFor(made.task, line, words);
      line = again.commit;
    } catch (error) {
      failed.push({ task: made.task, why: reason(error) });
    }
  }
  return { line, failed };
}

/** Each result has a branch of its own, named after what is in it. So one from before is never overwritten, and what
 * somebody added to it stays. */
export async function branchOf(folder: string, id: string, line: string) {
  const git = gitIn(folder);
  const text = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  const branch = `factory/together-${id}-${(await text("rev-parse", `${line}^{tree}`)).slice(0, 8)}`;
  const isThere = await text("for-each-ref", `refs/heads/${branch}`);
  if (!isThere) await git(["update-ref", `refs/heads/${branch}`, line, "0".repeat(line.length)]);
  return branch;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: OPTIONS });
  const [folder, list] = positionals;
  const { check, setup, accept, red } = values;
  if (!folder || !list || !check) {
    console.error(
      'bun teams/together.ts <folder> tasks.txt --check "bun run check" [--setup "bun install"] [--dollars 10] [--accept <folder>]',
    );
    process.exit(2);
  }
  const tasks = (await Bun.file(list).text())
    .split("\n")
    .map((one) => one.trim())
    .filter(Boolean);
  const git = gitIn(folder);
  const base = new TextDecoder().decode(await git(["rev-parse", "HEAD"])).trim();
  const how = { setup, check, red, ...(accept && { accept: await filesIn(accept) }) };
  const id = keyOf(base, tasks, setup, check, values.name);
  await alone(folder, `together-${id}`);
  const client = service();
  const name = `together:${id}`;
  const options = { name, dollars: Number(values.dollars), say: console.error };
  const { line, failed } = await together(client, { folder, base, tasks, how }, options);
  for (const { task, why } of failed) console.error(`\nNot done: ${titleOf(task)}\n${why}`);
  console.error(`$${(await spent(client, name)).toFixed(2)} so far`);
  if (line === base) process.exit(1);
  // Yours are never touched. Look at it, and merge it like anybody else's.
  console.log(await branchOf(folder, id, line));
  if (failed.length) process.exitCode = 1;
}
