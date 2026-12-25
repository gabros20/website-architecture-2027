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
import { boxName } from "../src/features/sandbox/tools.server.ts";
import { z } from "../src/lib/zod.ts";
import { Refused } from "../src/server/outside.server.ts";
import { boxOf, type Box } from "../src/server/sandbox.server.ts";
import { as, NotYet, team, type Options } from "./team.ts";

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
}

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
      for (const [line, open] of [
        [setup, true],
        [command, false],
      ] as const) {
        if (!line) continue;
        const { ok, out } = await run(box, line, { seconds: 600, open });
        if (!ok) throw new NotYet(`\`${line}\` failed in a fresh sandbox:\n${out.slice(-8_000)}`);
      }
      return diff;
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
      async (said, id) => {
        const verdict = await as(Verdict)(said, id);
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

  return async function build(task: string, project: Project): Promise<Built> {
    const { setup, check: command } = project;
    const ready = setup ? `Get the project ready with \`${setup}\`. ` : "";
    return ask(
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
        const diff = await check(project, changes, `${id}-${sumOf(changes).slice(0, 8)}`);
        say("The check passed, somebody reads it");
        const shown = diff.slice(0, MOST - task.length);
        const isRead = shown === diff;
        const rest = isRead
          ? ""
          : `\n[Cut here. ${diff.length - shown.length} more characters. \`git diff base\` shows all of it.]`;
        const about = `The task:\n${task}\n\nThe change:\n${shown}${rest}`;
        const { ok, remarks } = await review(about, project, changes);
        if (!ok) throw new NotYet(`somebody who read the change says: ${remarks}`);
        return { changes, said, flags: flagsOf(changes), isRead };
      },
      async (id) => {
        const box = boxes(boxName(id));
        if (!(await isReady(box))) await fill(box, project.tar, []);
      },
    );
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

/** Writes the changes as a commit on a branch of its own, beside whatever you have open. */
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
  const build = factory(connect(AGENT_URL, AGENT_KEY), {
    name: `factory:${id}`,
    dollars: Number(values.dollars),
    say: console.error,
  });

  const { changes, said, flags, isRead } = await build(task, { tar, setup: values.setup, check: values.check });
  const title = task.split("\n")[0]!.slice(0, 70);
  const look = flags.length
    ? `\n\nThese files decide how it is checked, so look at them first: ${flags.join(", ")}`
    : "";
  const text = `${said}${look}\n\nMade by an agent. \`${values.check}\` passed in a fresh sandbox. ${isRead ? "A second agent has read it." : "It was too long for the second agent to read all of it."}`;
  const branch = `factory/${id}`;
  await commit(folder, branch, base, `${title}\n\n${text}`, changes);
  if (values.pr) {
    await git(["push", "--force", "origin", `refs/heads/${branch}`]);
    const gh = Bun.spawn(["gh", "pr", "create", "--draft", "--head", branch, "--title", title, "--body", text], {
      cwd: folder,
      stdout: "inherit",
      stderr: "inherit",
    });
    process.exitCode = await gh.exited;
  } else console.log(branch);
}
