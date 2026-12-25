// bun teams/factory.ts <folder> "task" --check "bun run check" [--setup "bun install"] [--dollars 10] [--pr]
// From a sentence to a branch: one agent builds in a sandbox, code checks the result in a fresh one, another agent reads
// it, and then it is a commit in your project. With --pr also a draft pull request. A person merges.
//
// The keys of git stay with this program. No agent sees them, and no sandbox has a way out except to package registries.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { connect, type Client } from "../src/client.ts";
import {
  changesIn,
  diffIn,
  fill,
  flagsOf,
  isReady,
  run,
  sumOf,
  type Change,
} from "../src/features/sandbox/project.server.ts";
import { shortened } from "../src/features/chat/tool.server.ts";
import { boxName } from "../src/features/sandbox/tools.server.ts";
import { z } from "../src/lib/zod.ts";
import { Refused } from "../src/server/outside.server.ts";
import { boxOf, type Box } from "../src/server/sandbox.server.ts";
import { as, NotYet, spent, team, type Options } from "./team.ts";

export interface Project {
  /** All its files in one folder, as `git archive --prefix=project/` packs them. */
  tar: Uint8Array;
  /** What gets it ready. It reaches the package registries. */
  setup: string;
  /** What has to end well. You write both, never a model. */
  check: string;
}

export interface Built {
  changes: Change[];
  /** What the builder says about it. */
  said: string;
  /** Changed files that decide how it is checked: whoever merges should look at them first. */
  flags: string[];
  /** False when it was too long for whoever read it. */
  isRead: boolean;
  /** The check failed at first and passed when it ran again. */
  isShaky: boolean;
}

/** It didn't work out. What is there so far comes along: it was paid for, and a person may finish it. */
export class Unfinished extends Error {
  constructor(
    message: string,
    readonly changes: Change[],
  ) {
    super(message);
  }
}

/** The project can't even be got ready, so nobody can say anything about the change. */
class NotReady extends NotYet {}

const Verdict = z.object({ ok: z.boolean(), remarks: z.string() });
/** What fits into one task, with some room for our own words. */
const MOST = 95_000;
/** Written last, so a box that was half full when this program died is filled again. */
const FULL = ".git/full";
/** Whatever runs on the machine of somebody else as soon as it is pushed. */
const NEVER = /^(\.github|\.gitlab-ci|\.circleci|\.git|\.githooks|\.husky)(\/|\.|$)/;

/** With many builds at once a place may take long, and the work of the builder is already paid. */
const patient = (name: string) => boxOf(name, Infinity);

interface How extends Options {
  boxes?: (name: string) => Box;
  /** Tells how far it is. */
  say?: (line: string) => void;
}

export function factory(client: Pick<Client, "run" | "tell">, { boxes = patient, say = () => {}, ...options }: How) {
  // One team for all tasks, so they share the budget and the places.
  const { ask } = team(client, options);

  /** The check of the person, on exactly these changes, in a box where nobody has worked. It gives back the change as
   * text, from there too: in the other box git may tell what the builder wants it to. */
  async function check({ tar, setup, check: command }: Project, changes: Change[], id: string) {
    const box = boxes(`check-${id}`);
    // One from before a crash could hold anything.
    await box.remove();
    try {
      await fill(box, tar, changes);
      const diff = await diffIn(box, Infinity);
      let isShaky = false;
      for (const [line, open] of [
        [setup, true],
        [command, false],
      ] as const) {
        if (!line) continue;
        const how = { seconds: 600, open };
        const first = await run(box, line, how);
        if (first.ok) continue;
        // A test that sometimes fails would send the builder after a mistake that isn't there.
        const { ok, out } = await run(box, line, how);
        if (!ok) {
          const why = `\`${line}\` failed in a fresh sandbox:\n${shortened(out, 8_000, 6_000)}`;
          throw line === setup ? new NotReady(why) : new NotYet(why);
        }
        isShaky = true;
      }
      return { diff, isShaky };
    } finally {
      await box.remove().catch(() => {});
    }
  }

  /** Another agent reads the change, with the whole project beside it: some mistakes only show in what didn't change. It
   * has a box of its own, because in the one of the check the new code has already run. */
  async function review(about: string, { tar }: Project, changes: Change[]) {
    return ask(
      "reviewer",
      about,
      async (said, id, left) => {
        const verdict = await as(Verdict)(said, id, left);
        await boxes(boxName(id))
          .remove()
          .catch(() => {});
        return verdict;
      },
      async (id) => {
        const box = boxes(boxName(id));
        if (await box.read(FULL)) return;
        await box.remove();
        await fill(box, tar, changes);
        // git shows and finds new files only after it knows them.
        const { ok, out } = await run(box, `git add -A && echo yes > ${FULL}`);
        if (!ok) throw new Error(`In the sandbox: ${out}`);
      },
    );
  }

  /** Before anybody works on it. A project that can't even be got ready is nothing that a builder could mend. */
  async function tryFirst(project: Project, id: string) {
    await check(project, [], `${id}-first`).catch((error: unknown) => {
      if (error instanceof NotReady) throw new Error(`The project as it is: ${error.message}`);
      if (!(error instanceof NotYet)) throw error;
      say(`Before any change the check fails already. That is fine when the task is to mend it.\n${error.message}`);
    });
  }

  return async function build(task: string, project: Project): Promise<Built> {
    const { setup, check: command } = project;
    let builder = "";
    const ready = setup ? `Get the project ready with \`${setup}\`. ` : "";
    const made = ask(
      "builder",
      `${task}\n\n${ready}The check is \`${command}\`.`,
      async (said, id) => {
        const box = boxes(boxName(id));
        const changes = await changesIn(box).catch((error: unknown) => {
          throw error instanceof Refused ? new NotYet(error.message) : error;
        });
        if (!changes.length) throw new NotYet("nothing in the project has changed");
        const wrong = changes.filter((change) => NEVER.test(change.path)).map((change) => change.path);
        if (wrong.length) throw new NotYet(`${wrong.join(", ")} may not change here. Take that back.`);
        say(`Files changed: ${changes.length}. Now the check`);
        const { diff, isShaky } = await check(project, changes, `${id}-${sumOf(changes).slice(0, 8)}`);
        say(`The check passed${isShaky ? ", but only the second time" : ""}. Somebody reads it`);
        const shown = diff.slice(0, MOST - task.length);
        const isRead = shown === diff;
        const rest = isRead
          ? ""
          : `\n[Cut here. ${diff.length - shown.length} more characters. \`git diff base\` shows all of it.]`;
        const about = `The task:\n${task}\n\nThe change:\n${shown}${rest}`;
        const { ok, remarks } = await review(about, project, changes);
        if (!ok) throw new NotYet(`somebody who read the change says: ${remarks}`);
        return { changes, said, flags: flagsOf(changes), isRead, isShaky };
      },
      async (id) => {
        const box = boxes(boxName(id));
        if (!(await isReady(box))) {
          await tryFirst(project, id);
          // It can be half full from before a crash.
          await box.remove();
          await fill(box, project.tar, []);
        }
        builder = id;
      },
    );
    return made.catch(async (error: unknown) => {
      if (!builder) throw error;
      const why = error instanceof Error ? error.message : String(error);
      const changes = await changesIn(boxes(boxName(builder))).catch((problem: unknown) => {
        const reason = problem instanceof Error ? problem.message : String(problem);
        throw new Error(
          `${why}\nWhat is there can't be taken out: ${reason}\nIt stays in the sandbox ${boxName(builder)}`,
        );
      });
      if (!changes.length) throw error;
      const kept = changes.filter((change) => !NEVER.test(change.path));
      throw new Unfinished(why, kept);
    });
  };
}

/** git in a folder, without its hooks: one that tests before a push would run the new code outside of a sandbox. */
export function gitIn(folder: string) {
  return async (args: string[], { stdin, env }: { stdin?: Uint8Array; env?: Record<string, string> } = {}) => {
    const git = Bun.spawn(["git", "-C", folder, "-c", "core.hooksPath=/dev/null", ...args], {
      env: { ...process.env, ...env },
      stdin: stdin ?? "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([
      new Response(git.stdout).bytes(),
      new Response(git.stderr).text(),
      git.exited,
    ]);
    if (code) throw new Error(`git ${args[0]}: ${err.trim()}`);
    return out;
  };
}

/** Writes the changes as a commit on a branch of its own, beside whatever you have open. A second run with
 * the same changes finds its commit, and what somebody added to the branch is never thrown away. */
export async function commit(folder: string, branch: string, base: string, message: string, changes: Change[]) {
  const git = gitIn(folder);
  const text = async (...given: Parameters<typeof git>) => new TextDecoder().decode(await git(...given)).trim();
  const dir = await mkdtemp(join(tmpdir(), "factory-"));
  const env = { GIT_INDEX_FILE: join(dir, "index") };
  try {
    await git(["read-tree", base], { env });
    for (const { path, mode, content } of changes) {
      if (content === null) await git(["update-index", "--force-remove", "--", path], { env });
      else {
        const sha = await text(["hash-object", "-w", "--stdin"], { stdin: Buffer.from(content, "base64") });
        await git(["update-index", "--add", "--cacheinfo", `${mode},${sha},${path}`], { env });
      }
    }
    const tree = await text(["write-tree"], { env });
    const there = await text(["for-each-ref", "--format=%(objectname) %(tree)", `refs/heads/${branch}`]);
    const [known, same] = there.split(" ");
    if (known && same === tree) return known;
    if (known) throw new Error(`The branch ${branch} is there already with something else. Rename or delete it`);
    const made = await text(["commit-tree", tree, "-p", base, "-m", message]);
    await git(["update-ref", `refs/heads/${branch}`, made]);
    return made;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      check: { type: "string" },
      setup: { type: "string", default: "" },
      dollars: { type: "string", default: "10" },
      name: { type: "string", default: "" },
      pr: { type: "boolean" },
    },
  });
  const [folder, ...rest] = positionals;
  const task = rest.join(" ").trim();
  if (!folder || !task || !values.check) {
    console.error(
      'bun teams/factory.ts <folder> "task" --check "bun run check" [--setup "bun install"] [--dollars 10] [--pr]',
    );
    process.exit(2);
  }
  const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
  const git = gitIn(folder);
  const base = new TextDecoder().decode(await git(["rev-parse", "HEAD"])).trim();
  const tar = await git(["archive", "--format=tar", "--prefix=project/", base]);
  const own = JSON.stringify([base, task, values.setup, values.check, values.name]);
  const id = new Bun.CryptoHasher("sha256").update(own).digest("hex").slice(0, 12);
  const client = connect(AGENT_URL, AGENT_KEY);
  const name = `factory:${id}`;
  const build = factory(client, { name, dollars: Number(values.dollars), say: console.error });
  const title = task.split("\n")[0]!.slice(0, 70);

  const made = await build(task, { tar, setup: values.setup, check: values.check }).catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    if (error instanceof Unfinished && error.changes.length) {
      const branch = `factory/${id}-unfinished-${sumOf(error.changes).slice(0, 6)}`;
      await commit(folder, branch, base, `Unfinished: ${title}\n\n${error.message}`, error.changes);
      console.error(`What is there so far is in ${branch}`);
    }
  });
  console.error(`$${(await spent(client, name)).toFixed(2)} so far`);
  if (!made) process.exit(1);
  const { changes, said, flags, isRead, isShaky } = made;
  const look = flags.length
    ? `\n\nThese files decide how it is checked, so look at them first: ${flags.join(", ")}`
    : "";
  const text = `${said}${look}\n\nMade by an agent. \`${values.check}\` passed in a fresh sandbox${isShaky ? ", but only the second time" : ""}. ${isRead ? "A second agent has read it." : "It was too long for the second agent to read all of it."}`;
  const branch = `factory/${id}`;
  await commit(folder, branch, base, `${title}\n\n${text}`, changes);
  if (values.pr) {
    // Without --force: whatever a person added there stays, and git says that it is there.
    await git(["push", "origin", `refs/heads/${branch}`]);
    const gh = (...args: string[]) =>
      Bun.spawn(["gh", "pr", ...args], { cwd: folder, stdout: "inherit", stderr: "inherit" }).exited;
    // This program was here before.
    if (await gh("view", branch, "--json", "url", "--jq", ".url"))
      process.exitCode = await gh("create", "--draft", "--head", branch, "--title", title, "--body", text);
  } else console.log(branch);
}
