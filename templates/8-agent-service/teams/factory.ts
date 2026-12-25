// bun teams/factory.ts <folder> "task" --check "bun run check" [--setup "bun install"] [--dollars 10] [--pr]
//   --issue 12         the task is an issue on GitHub
//   --again <branch>   the task is what is wrong with a branch from before, and the commit goes on top of it
//   --accept <folder>  checks of yours that the builder never sees. They are laid over the project in the fresh sandbox
//   --red              the check may fail before any change, because the task is to mend it
// From a sentence to a branch: one agent builds in a sandbox, code checks the result in a fresh one, another agent reads
// it, and then it is a commit in your project. With --pr also a draft pull request. A person merges.
//
// The keys of git stay with this program. No agent sees them, and no sandbox has a way out except to package registries.
import { rmSync } from "node:fs";
import { link, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
  testsIn,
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
  /** Files of yours that nobody hears of who works on it, such as tests for what you asked for. */
  accept?: Change[];
  /** The check may fail before any change. Otherwise that is the end: nobody could pass it, and it would cost money. */
  red?: boolean;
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
  /** It has new tests, and they pass without the rest of the change as well. */
  isBlind: boolean;
  /** Why it went back to the builder, each time. */
  sentBack: string[];
  /** What whoever read it still says after the last try. Empty when it is fine. */
  open: string;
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

/** What the builder changed. Some put their work aside for a moment, to see how the project was before, and end there. */
async function workIn(box: Box) {
  const changes = await changesIn(box);
  if (changes.length || !(await run(box, "git stash pop -q")).ok) return changes;
  return changesIn(box);
}

/** With many builds at once a place may take long, and the work of the builder is already paid. */
const patient = (name: string) => boxOf(name, Infinity);

export interface How extends Options {
  boxes?: (name: string) => Box;
  /** Tells how far it is. */
  say?: (line: string) => void;
}

export function factory(client: Pick<Client, "run" | "tell">, { boxes = patient, say = () => {}, ...options }: How) {
  // One team for all tasks, so they share the budget and the places.
  // The check says whether the work is done, also when its builder ran out of money before saying so.
  const { ask } = team(client, { ...options, lastWords: true });

  /** The check of the person, on exactly these changes, in a box where nobody has worked. It gives back the change as
   * text, from there too: in the other box git may tell what the builder wants it to. */
  async function check(
    project: Project,
    changes: Change[],
    id: string,
    tries = 2,
  ): Promise<{ diff: string; isShaky: boolean }> {
    const { tar, setup, check: command, accept = [] } = project;
    const box = boxes(`check-${id}`);
    // One from before a crash could hold anything.
    await box.remove();
    try {
      await fill(box, tar, changes);
      const diff = await diffIn(box, Infinity);
      if (accept.length)
        await box.write(accept.map(({ path, content }) => ({ path, content: Buffer.from(content!, "base64") })));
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
        const { ok, out } = tries > 1 ? await run(box, line, how) : first;
        if (!ok) {
          const why = `\`${line}\` failed in a fresh sandbox:\n${shortened(out, 8_000, 6_000)}`;
          if (accept.length) {
            // What a hidden check says is for the person. The builder only hears what fails without it.
            say(`With your own checks ${why}`);
            await check({ ...project, accept: [] }, changes, id, tries);
            throw new NotYet(
              "the check of the project passes, but a check that you can't see doesn't. Read the task again, sentence by sentence, and look for what is missing or wrong",
            );
          }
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
    await check({ ...project, accept: [] }, [], `${id}-first`).catch((error: unknown) => {
      if (error instanceof NotReady) throw new Error(`The project as it is: ${error.message}`);
      if (!(error instanceof NotYet)) throw error;
      if (!project.red)
        throw new Error(
          `Before any change the check fails already, so no change could pass it. When the task is to mend that, say so with --red.\n${error.message}`,
        );
      say("Before any change the check fails already");
    });
  }

  /** Whether new tests also pass on the code from before. Then they don't show that the change does anything. */
  async function seesNothing(project: Project, changes: Change[], id: string) {
    const tests = testsIn(changes);
    if (!tests.length || tests.length === changes.length) return false;
    const old = check({ ...project, accept: [] }, tests, `${id}-old`, 1);
    return old.then(
      () => true,
      (error: unknown) => {
        if (error instanceof NotYet) return false;
        throw error;
      },
    );
  }

  async function build(task: string, project: Project): Promise<Built> {
    const { setup, check: command } = project;
    const sentBack: string[] = [];
    let last: { sum: string; said: string; passed?: Omit<Built, "said" | "sentBack"> } = { sum: "", said: "" };
    let builder = "";
    const ready = setup ? `Get the project ready with \`${setup}\`. ` : "";
    /** What came out of the box: the change is good enough, or NotYet says why not. */
    const judge = async (said: string, id: string, left: number) => {
      const box = boxes(boxName(id));
      const changes = await workIn(box).catch((error: unknown) => {
        throw error instanceof Refused ? new NotYet(error.message) : error;
      });
      if (!changes.length) throw new NotYet("nothing in the project has changed");
      const wrong = changes.filter((change) => NEVER.test(change.path)).map((change) => change.path);
      if (wrong.length) throw new NotYet(`${wrong.join(", ")} may not change here. Take that back.`);
      const sum = sumOf(changes);
      // Another answer with the same files. A check and a reviewer would say the same again. The same answer once more
      // is no such thing: this program was started again.
      if (sum === last.sum && said !== last.said) {
        // It passed the check, and the two don't agree. That is for a person too.
        if (last.passed) return { ...last.passed, said, sentBack };
        throw new Error(`Nothing has changed since it went back. It says: ${said}

It went back because ${sentBack.at(-1)}`);
      }
      last = { sum, said };
      const place = `${id}-${sum.slice(0, 8)}`;
      say(`Files changed: ${changes.length}. Now the check`);
      const { diff, isShaky } = await check(project, changes, place);
      say(`The check passed${isShaky ? ", but only the second time" : ""}. Somebody reads it`);
      const shown = diff.slice(0, MOST - task.length);
      const isRead = shown === diff;
      const rest = isRead
        ? ""
        : `\n[Cut here. ${diff.length - shown.length} more characters. \`git diff base\` shows all of it.]`;
      const about = `The task:\n${task}\n\nThe change:\n${shown}${rest}`;
      const [{ ok, remarks }, isBlind] = await Promise.all([
        review(about, project, changes),
        seesNothing(project, changes, place),
      ]);
      // The check is a fact and stays the last word. What a reader thinks after the last try is for a person.
      const passed = { changes, flags: flagsOf(changes), isRead, isShaky, isBlind, open: ok ? "" : remarks };
      last = { sum, said, passed };
      if (!ok && left) throw new NotYet(`somebody who read the change says: ${remarks}`);
      return { ...passed, said, sentBack };
    };
    const made = ask(
      "builder",
      `${task}\n\n${ready}The check is \`${command}\`.`,
      (said, id, left) =>
        judge(said, id, left).catch((error: unknown) => {
          if (error instanceof NotYet) sentBack.push(error.message);
          throw error;
        }),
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
      const changes = await workIn(boxes(boxName(builder))).catch((problem: unknown) => {
        const reason = problem instanceof Error ? problem.message : String(problem);
        throw new Error(
          `${why}\nWhat is there can't be taken out: ${reason}\nIt stays in the sandbox ${boxName(builder)}`,
        );
      });
      if (!changes.length) throw error;
      const kept = changes.filter((change) => !NEVER.test(change.path));
      throw new Unfinished(why, kept);
    });
  }
  return Object.assign(build, { check });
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

/** Writes the changes as a commit on a branch, beside whatever you have open. The branch is new, or ends at `base` and
 * grows. A second run with the same changes finds its commit, and what somebody added is never thrown away. */
export async function commit(folder: string, branch: string, base: string, message: string, changes: Change[]) {
  const git = gitIn(folder);
  const text = async (...given: Parameters<typeof git>) => new TextDecoder().decode(await git(...given)).trim();
  const dir = await mkdtemp(join(tmpdir(), "factory-"));
  const env = { GIT_INDEX_FILE: join(dir, "index") };
  try {
    await git(["read-tree", base], { env });
    // First what is gone: a file can have taken the place of a folder.
    const gone = changes.filter((change) => change.content === null);
    for (const { path, mode, content } of new Set([...gone, ...changes])) {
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
    if (known && known !== base)
      throw new Error(`The branch ${branch} is there already with something else. Rename or delete it`);
    const made = await text(["commit-tree", tree, "-p", base, "-m", message]);
    // Only when nobody moved it meanwhile. Nothing but zeros means that it isn't there yet.
    await git(["update-ref", `refs/heads/${branch}`, made, known ?? "0".repeat(base.length)]);
    return made;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Keeps what is there of a task that didn't work out, and says where. */
export async function keep(folder: string, id: string, base: string, title: string, { message, changes }: Unfinished) {
  const branch = `factory/${id}-unfinished-${sumOf(changes).slice(0, 6)}`;
  await commit(folder, branch, base, `Unfinished: ${title}\n\n${message}`, changes);
  return `What is there so far is in ${branch}`;
}

/** The same work twice at once would use the same sandboxes. So a second start ends here, while the first one runs. */
export async function alone(folder: string, id: string) {
  const path = new TextDecoder().decode(await gitIn(folder)(["rev-parse", "--git-path", `${id}.pid`])).trim();
  const lock = resolve(folder, path);
  const mine = `${lock}.${process.pid}`;
  await writeFile(mine, String(process.pid));
  try {
    // A link is there or not, and never half written.
    while (
      !(await link(mine, lock).then(
        () => true,
        () => false,
      ))
    ) {
      const pid = Number(await readFile(lock, "utf8").catch(() => ""));
      if (pid && pid !== process.pid && isAlive(pid)) throw new Error(`This is running already, as process ${pid}`);
      await rm(lock, { force: true });
    }
  } finally {
    await rm(mine, { force: true });
  }
  const free = () => rmSync(lock, { force: true });
  process.once("exit", free);
  return free;
}
function isAlive(pid: number) {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** What programs of this kind take from the command line. */
export const OPTIONS = {
  check: { type: "string" },
  setup: { type: "string", default: "" },
  accept: { type: "string" },
  red: { type: "boolean" },
  dollars: { type: "string", default: "10" },
  name: { type: "string", default: "" },
} as const;

/** The project as it stands in one commit. What isn't committed doesn't come along. */
export async function projectAt(folder: string, commitId: string, how: Omit<Project, "tar">): Promise<Project> {
  return { ...how, tar: await gitIn(folder)(["archive", "--format=tar", "--prefix=project/", commitId]) };
}

/** Every file in a folder, for `accept`. */
export async function filesIn(folder: string): Promise<Change[]> {
  const files: Change[] = [];
  for await (const path of new Bun.Glob("**/*").scan({ cwd: folder, dot: true }))
    files.push({
      path,
      mode: "100644",
      content: Buffer.from(await Bun.file(join(folder, path)).bytes()).toString("base64"),
    });
  if (!files.length) throw new Error(`There is no file in ${folder}`);
  return files;
}

export const keyOf = (...parts: unknown[]) =>
  new Bun.CryptoHasher("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
export const service = () => {
  const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
  return connect(AGENT_URL, AGENT_KEY);
};
export const titleOf = (task: string) => task.split("\n")[0]!.slice(0, 70);

const firstLine = (text: string) => shortened(text.split("\n")[0]!, 200);

/** What whoever merges should know. It becomes the message of the commit and the text of the pull request. */
export function reportOf(
  { said, flags, isRead, isShaky, isBlind, sentBack, open }: Built,
  check: string,
  dollars?: number,
) {
  return [
    said,
    open && `Whoever read it still says: ${open}\nIt passes the check, so this is for you to decide.`,
    flags.length && `These files decide how it is checked, so look at them first: ${flags.join(", ")}`,
    isBlind && "The new tests also pass without the change, so they don't show that it works.",
    sentBack.length &&
      `It went back ${sentBack.length} times:\n${sentBack.map((why) => `- ${firstLine(why)}`).join("\n")}`,
    `Made by an agent. \`${check}\` passed in a fresh sandbox${isShaky ? ", but only the second time" : ""}. ${isRead ? "A second agent has read it." : "It was too long for the second agent to read all of it."}`,
    dollars !== undefined && `Cost: $${dollars.toFixed(2)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const outputOf = async (command: string[], cwd: string) => {
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "inherit" });
  const out = await new Response(child.stdout).text();
  if (await child.exited) throw new Error(`${command.slice(0, 3).join(" ")} failed`);
  return out.trim();
};

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ...OPTIONS, pr: { type: "boolean" }, again: { type: "string" }, issue: { type: "string" } },
  });
  const [folder, ...rest] = positionals;
  const words = rest.join(" ").trim();
  if (!folder || !values.check || !(words || values.issue)) {
    console.error(
      'bun teams/factory.ts <folder> "task" --check "bun run check" [--setup "bun install"] [--dollars 10] [--pr] [--issue 12] [--again <branch>] [--accept <folder>] [--red]',
    );
    process.exit(2);
  }
  const { check, setup, again, issue, pr, accept, red } = values;
  const git = gitIn(folder);
  const text = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  // Somebody may have pushed something to it. git takes only what goes on from here, and says so when it doesn't.
  if (again && pr) await git(["fetch", "origin", `${again}:${again}`]);
  const base = await text("rev-parse", again ? `refs/heads/${again}` : "HEAD");
  let task = words;
  if (issue) {
    const asked = await outputOf(
      ["gh", "issue", "view", issue, "--json", "title,body", "--jq", '.title + "\n\n" + .body'],
      folder,
    );
    task = `${asked}\n\n${words}`.trim();
  }
  const title = titleOf(task);
  if (again)
    task = `This was done, and it is in the project already:\n\n${await text("log", "-1", "--format=%B", base)}\n\nNow it needs this:\n\n${task}`;
  const own = { setup, check, red, ...(accept && { accept: await filesIn(accept) }) };
  const id = keyOf(base, task, setup, check, values.name);
  await alone(folder, `factory-${id}`);
  const client = service();
  const name = `factory:${id}`;
  const build = factory(client, { name, dollars: Number(values.dollars), say: console.error });

  const made = await build(task, await projectAt(folder, base, own)).catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    if (error instanceof Unfinished && error.changes.length) console.error(await keep(folder, id, base, title, error));
  });
  const dollars = await spent(client, name);
  console.error(`$${dollars.toFixed(2)} so far`);
  if (!made) process.exit(1);
  const report = `${reportOf(made, check, dollars)}${issue ? `\n\nCloses #${issue}` : ""}`;
  const branch = again ?? `factory/${id}`;
  await commit(folder, branch, base, `${title}\n\n${report}`, made.changes);
  if (pr) {
    // Without --force: whatever a person added there stays, and git says that it is there.
    await git(["push", "origin", `refs/heads/${branch}`]);
    const gh = (...args: string[]) =>
      Bun.spawn(["gh", "pr", ...args], { cwd: folder, stdout: "inherit", stderr: "inherit" }).exited;
    // This program was here before, or the branch goes on.
    if (await gh("view", branch, "--json", "url", "--jq", ".url"))
      process.exitCode = await gh("create", "--draft", "--head", branch, "--title", title, "--body", report);
  } else console.log(branch);
}
