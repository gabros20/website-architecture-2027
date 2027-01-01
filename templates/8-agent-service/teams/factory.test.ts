import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boxes, BOX_KEY } from "../scripts/boxes.ts";
import { stepId, type Task } from "../src/client.ts";
import { changesIn, diffIn, fill, run, type Change } from "../src/features/sandbox/project.server.ts";
import { onOwn } from "../src/server/sandbox.server.ts";
import { tarOf } from "../src/server/tar.server.ts";
import { alone, commit, factory, filesIn, gitIn, reportOf, Unfinished, type Project } from "./factory.ts";
import { branchOf, together } from "./together.ts";

const runner = boxes();
const open = (name: string) => onOwn(runner.url, BOX_KEY, name);
afterAll(() => runner.stop());

const project = {
  tar: tarOf([
    { path: "project/sum.sh", content: "echo 3\n" },
    { path: "project/check.sh", content: 'test "$(sh sum.sh)" = 4\n' },
  ]),
  setup: "touch ready",
  check: "test -e ready && sh check.sh",
  // Three isn't four yet, and that is the task.
  red: true,
};
const base64 = (text: string) => Buffer.from(text).toString("base64");
const added = (content: string): Change[] => [{ path: "b.txt", mode: "100644", content: base64(content) }];
const file = (path: string, content: string) => ({ path, content });

/** What the builder writes in each round, and what the reviewer says. */
function people(rounds: ReturnType<typeof file>[][], verdicts: string[] = []) {
  const told: string[] = [];
  const read: string[] = [];
  /** The project as the reviewer finds it. */
  const found: string[] = [];
  let round = 0;
  const client = {
    async run(agent: string, text: string, { id = "" } = {}) {
      if (agent === "reviewer") {
        const { out } = await run(
          open(`chat-${id}`),
          "cat sum.sh check.sh; git show base:sum.sh; ls -A; git diff --name-only base",
        );
        found.push(out);
        read.push(text);
        return verdicts.shift() ?? '{"ok": true, "remarks": ""}';
      }
      const files = rounds[round++];
      if (files?.length) await open(`chat-${id}`).write(files);
      return `Round ${round}`;
    },
    tell: (_: string, text: string) => (told.push(text), Promise.resolve({} as Task)),
  };
  const name = `test-${crypto.randomUUID()}`;
  const build = (from = open, more: { say?: (line: string) => void } = {}, on: Project = project) =>
    factory(client, { name, dollars: 1, boxes: from, ...more })("Make it four", on);
  return { told, read, found, build };
}

test("only what passes in a fresh sandbox and in the eyes of another agent comes out", async () => {
  const good = file("sum.sh", "echo 4\n");
  const { told, read, build } = people(
    [[], [file("sum.sh", "echo 5\n"), file("ready", "")], [good]],
    ['{"ok": true, "remarks": ""}'],
  );
  const { changes, said, flags, isRead } = await build();
  expect(told).toEqual([
    "Not yet: nothing in the project has changed",
    expect.stringContaining("`test -e ready && sh check.sh` failed in a fresh sandbox") as string,
  ]);
  expect(read).toHaveLength(1);
  expect(read[0]).toContain("+echo 4");
  expect([said, isRead, flags]).toEqual(["Round 3", true, []]);
  expect(changes.map((change) => change.path)).toEqual(["ready", "sum.sh"]);
  // The boxes of the checks are gone, and the one where the work is stays with its task.
  expect([...runner.folders.keys()].filter((name) => name.startsWith("check-"))).toEqual([]);
});

/** The new files, what was there before, the names, and what git says is new. */
const WITH_CHANGE = 'echo 4\ntest "$(sh sum.sh)" = 4\necho 3\n.git\n.gitignore\ncheck.sh\nsum.sh\n.gitignore\nsum.sh\n';

test("whoever reads the change has the whole project with it, and a box that nobody else worked in", async () => {
  const work = [file("sum.sh", "echo 4\n"), file(".gitignore", "left\n"), file("left", "")];
  const { found, build } = people([work, []], ["Fine, I think", '{"ok": true, "remarks": ""}']);
  const before = new Set(runner.folders.keys());
  await build();
  // Also when it is asked again because its answer was no JSON.
  expect(found).toEqual([WITH_CHANGE, WITH_CHANGE]);
  // Only the box of the builder stays.
  expect([...runner.folders.keys()].filter((name) => !before.has(name))).toHaveLength(1);
});

test("a box that was half full when the program died is filled again", async () => {
  const { found, build } = people([[file("sum.sh", "echo 4\n")]]);
  let writes = 0;
  // The builder's own box is written by the script above, so these are the check and the reviewer.
  const dying = (name: string) => {
    const box = open(name);
    const write: typeof box.write = (files) => (++writes === 2 ? Promise.reject(new Error("Died")) : box.write(files));
    return { ...box, write };
  };
  await expect(build(dying)).rejects.toThrow("Died");
  await build();
  expect(found).toEqual([expect.stringMatching(/^echo 4\n/) as string]);
});

test("a check never sees what lay around where the work was done", async () => {
  const lines = [file(".gitignore", "fix\n"), file("fix", "4"), file("sum.sh", "cat fix 2>/dev/null || echo 3\n")];
  const { told, build } = people([lines]);
  await expect(build()).rejects.toThrow("failed in a fresh sandbox");
  expect(told).toHaveLength(1);
});

test("remarks go back, and what would run elsewhere as soon as it is pushed never comes out", async () => {
  const good = file("sum.sh", "echo 4\n");
  const { told, build } = people(
    [[good, file(".github/workflows/a.yml", "on: push")], [good], []],
    ['{"ok": false, "remarks": "Say why"}'],
  );
  await expect(build()).rejects.toThrow(".github/workflows/a.yml may not change here");
  expect(told).toHaveLength(2);
  const second = people([[good], [file("why.txt", "Two and two")]], ['{"ok": false, "remarks": "Say why"}']);
  const { changes } = await second.build();
  expect(second.told).toEqual(["Not yet: somebody who read the change says: Say why"]);
  expect(changes).toHaveLength(2);
});

test("what passes the check comes out, also when whoever reads it is never content, and it says so", async () => {
  const { told, build } = people(
    [[file("sum.sh", "echo 4\n")], [file("one.txt", "1")], [file("two.txt", "2")]],
    ["First", "Second", "Third"].map((remarks) => JSON.stringify({ ok: false, remarks })),
  );
  const built = await build();
  expect(told).toHaveLength(2);
  expect(built.changes).toHaveLength(3);
  expect(built.open).toBe("Third");
  expect(reportOf(built, "check").split("\n\n")[1]).toBe(
    "Whoever read it still says: Third\nIt passes the check, so this is for you to decide.",
  );
  // The builder thinks that the reviewer is wrong, and changes nothing.
  const sure = people([[file("sum.sh", "echo 4\n")], []], [JSON.stringify({ ok: false, remarks: "First" })]);
  expect(await sure.build()).toMatchObject({ open: "First", said: "Round 2", sentBack: [expect.any(String)] });
  // What the check says is never a matter of opinion.
  const bad = people([[file("sum.sh", "echo 5\n")], [file("sum.sh", "echo 6\n")], [file("sum.sh", "echo 7\n")]]);
  await expect(bad.build()).rejects.toThrow("failed in a fresh sandbox");
});

test("whoever builds can't hide a line from whoever reads", async () => {
  const good = file("sum.sh", "echo 4\n");
  const quiet = file(".git/info/attributes", "sum.sh -diff\n");
  const { read, build } = people(
    [
      [good, quiet],
      [file(".gitattributes", "sum.sh -diff\n"), good],
    ],
    ['{"ok": false, "remarks": "Again"}'],
  );
  expect((await build()).flags).toEqual([".gitattributes"]);
  expect(read).toHaveLength(2);
  for (const text of read) expect(text).toContain("+echo 4");
});

test("a change that is too long to read says so", async () => {
  const { read, build } = people([[file("sum.sh", "echo 4\n"), file("long.txt", "ink\n".repeat(40_000))]]);
  expect((await build()).isRead).toBe(false);
  expect(read[0]!.length).toBeLessThan(100_000);
});

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "factory-test-"));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

test("a file that .gitignore names is shown when it goes along", async () => {
  const box = open("hidden-in-ignore");
  const sly: Change[] = [
    { path: ".gitignore", mode: "100644", content: base64("helper.sh\n") },
    { path: "helper.sh", mode: "100644", content: base64("echo sly\n") },
  ];
  // git takes a name that begins like this for a pattern.
  await fill(box, project.tar, [...sly, { path: ":(top)notes", mode: "100644", content: base64("notes\n") }]);
  expect(await diffIn(box)).toContain("echo sly");
  await box.remove();
});

test("the commit lands on a branch of its own, and nothing you have open changes", async () => {
  const git = gitIn(dir);
  const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  await git(["init", "-q", "-b", "main"]);
  await git(["config", "user.name", "Ada"]);
  await git(["config", "user.email", "ada@example.com"]);
  await Bun.write(join(dir, "a.txt"), "one\n");
  await Bun.write(join(dir, "old, name.txt"), "old\n");
  await git(["add", "-A"]);
  await git(["commit", "-qm", "First"]);
  await Bun.write(join(dir, "a.txt"), "half done\n");
  const base = await say("rev-parse", "HEAD");
  const changes: Change[] = [
    { path: "a.txt", mode: "100644", content: base64("two\n") },
    { path: "new, run.sh", mode: "100755", content: base64("echo hi\n") },
    { path: "old, name.txt", mode: "100644", content: null },
  ];
  await commit(dir, "factory/one", base, "Two", changes);
  expect(await say("status", "--porcelain")).toBe("M a.txt");
  expect(await say("rev-parse", "HEAD", "factory/one~1")).toBe(`${base}\n${base}`);
  expect(await say("ls-tree", "-r", "--format=%(objectmode) %(path)", "factory/one")).toBe(
    "100644 a.txt\n100755 new, run.sh",
  );
  expect(await say("show", "factory/one:a.txt")).toBe("two");
  // A program that wrote its way out of the project would write into .git first.
  const out: Change[] = [{ path: ".git/hooks/pre-commit", mode: "100755", content: base64("evil") }];
  await expect(commit(dir, "factory/two", base, "Two", out)).rejects.toThrow("git update-index");
});

test("the check runs before anybody works, and a project that can't be got ready costs nothing", async () => {
  const { build } = people([[file("sum.sh", "echo 4\n")]]);
  const said: string[] = [];
  const opened = new Set<string>();
  await build((name) => (opened.add(name), open(name)), { say: (line) => said.push(line) });
  expect(said[0]).toContain("Before any change the check fails already");
  // Getting a project ready takes longest, so it happens once before the work and once for the change.
  expect([...opened].filter((name) => name.startsWith("check-"))).toHaveLength(2);
  const broken = people([]);
  await expect(broken.build(open, {}, { ...project, setup: "exit 1" })).rejects.toThrow(
    /^The project as it is(?!.*It stays in the sandbox)/s,
  );
  expect(broken.told).toEqual([]);
  // One whose check can't pass costs nothing either, unless the task is to mend it.
  await expect(broken.build(open, {}, { ...project, red: false })).rejects.toThrow("no change could pass it");
  expect(broken.told).toEqual([]);
});

test("checks that the builder never saw count, and whoever reads the change doesn't see them either", async () => {
  await Bun.write(join(dir, "hidden/hidden.sh"), "echo SECRET-17; ! grep -q echo sum.sh\n");
  const accept = await filesIn(join(dir, "hidden"));
  const check = `${project.check} && { [ ! -e hidden.sh ] || sh hidden.sh; }`;
  const { told, read, found, build } = people([[file("sum.sh", "echo 4\n")], [file("sum.sh", "printf 4\n")]]);
  const lines: string[] = [];
  const built = await build(open, { say: (line) => lines.push(line) }, { ...project, check, accept });
  expect(told).toHaveLength(1);
  // Whoever builds hears that something is wrong, and only the person sees what.
  expect(built.sentBack).toEqual([expect.stringContaining("a check that you can't see") as string]);
  expect(told.join()).not.toContain("SECRET-17");
  expect(lines.join()).toContain("SECRET-17");
  expect(built.changes.map(({ path }) => path)).toEqual(["sum.sh"]);
  expect([...read, ...found].join()).not.toContain("hidden");
});

test("new tests that also pass without the change are called what they are", async () => {
  const good = file("sum.sh", "echo 4\n");
  const check = `${project.check} && for test in *_test.sh; do [ ! -e "$test" ] || sh "$test" || exit 1; done`;
  const green = { ...project, check: check.replace(" && sh check.sh", ""), red: false };
  const blind = await people([[good, file("a_test.sh", "true\n")]]).build(open, {}, green);
  expect(blind.isBlind).toBe(true);
  expect(reportOf(blind, "check", 1.5)).toMatch(/also pass without the change.*Cost: \$1\.50$/s);
  const seeing = await people([[good, file("a_test.sh", 'test "$(sh sum.sh)" = 4\n')]]).build(open, {}, green);
  expect(seeing.isBlind).toBe(false);
});

/** Whoever builds has put the work aside when it is looked at first. */
const aside = (name: string) => {
  const box = open(name);
  // The first look finds the project as it was.
  const start: typeof box.start = async (command, how) => {
    if (name.startsWith("chat-") && command.includes("--raw") && !(await box.read(".git/aside"))) {
      await run(box, "git -c user.name=a -c user.email=a@b.c stash -qu && touch .git/aside");
    }
    return box.start(command, how);
  };
  return { ...box, start };
};
test("work that was put aside isn't lost", async () => {
  const { build } = people([[file("sum.sh", "echo 4\n")]]);
  expect((await build(aside)).changes.map(({ path }) => path)).toEqual(["sum.sh"]);
});

test("an answer without a new change is not checked again", async () => {
  const { told, build } = people([[file("sum.sh", "echo 5\n")], []]);
  await expect(build()).rejects.toThrow("Nothing has changed since it went back. It says: Round 2");
  expect(told).toHaveLength(1);
});

test("a check that fails once and then passes is no mistake of the builder, and the person hears of it", async () => {
  const { told, build } = people([[file("sum.sh", "echo 4\n")]]);
  const check = "sh check.sh && { test -e tried || { touch tried; false; }; }";
  expect((await build(open, {}, { ...project, check })).isShaky).toBe(true);
  expect(told).toEqual([]);
});

test("what is there when it doesn't work out comes along", async () => {
  const { build } = people([[file("sum.sh", "echo 5\n"), file(".github/a.yml", "on: push")], [], []]);
  const error: unknown = await build().catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(Unfinished);
  expect((error as Unfinished).changes.map((change) => change.path)).toEqual(["sum.sh"]);
});

test("a warning of git is no change, and a file and a folder can change places", async () => {
  const tar = tarOf([
    { path: "project/a", content: "a file" },
    { path: "project/d/e/x", content: "in a folder" },
  ]);
  const box = open(`check-${crypto.randomUUID()}`);
  await fill(box, tar, []);
  const lines =
    "printf '* text=auto\\n' > .gitattributes; printf 'a\\r\\nb\\r\\n' > w; rm -r a d; mkdir a; echo 1 > a/b; echo 2 > d";
  await run(box, lines);
  const changes = await changesIn(box);
  expect(changes.map(({ path }) => path)).toEqual([".gitattributes", "a", "a/b", "d", "d/e/x", "w"]);
  await box.remove();
  await fill(box, tar, changes);
  expect((await run(box, "cat a/b d; ls -A")).out).toBe("1\n2\n.git\n.gitattributes\na\nd\nw\n");
  await box.remove();
});

test("a box that was half full after a crash is filled anew, and work that can't be taken out is not called nothing", async () => {
  const seen: string[] = [];
  const client = {
    async run(_: string, __: string, { id = "" } = {}) {
      seen.push((await run(open(`chat-${id}`), "ls; ln -sf sum.sh link")).out);
      return "Done";
    },
    tell: () => Promise.resolve({} as Task),
  };
  const name = `test-${crypto.randomUUID()}`;
  const about = `Make it four\n\nGet the project ready with \`${project.setup}\`. The check is \`${project.check}\`.`;
  const box = `chat-${await stepId(name, "builder", about)}`;
  await open(box).write([file("half/x", "1")]);
  const built = factory(client, { name, dollars: 1, boxes: open })("Make it four", project);
  await expect(built).rejects.toThrow(`It stays in the sandbox ${box}`);
  expect(seen[0]).toBe("check.sh\nsum.sh\n");
});

test("a folder can become a file", async () => {
  const git = gitIn(dir);
  const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  const base = await say("rev-parse", "main");
  const folder = await commit(dir, "factory/folder", base, "Folder", [
    { path: "x/y", mode: "100644", content: base64("y\n") },
  ]);
  const made = await commit(dir, "factory/file", folder, "File", [
    { path: "x", mode: "100644", content: base64("x\n") },
    { path: "x/y", mode: "100644", content: null },
  ]);
  expect(await say("show", `${made}:x`)).toBe("x");
});

test("two starts of the same work don't get in each other's way", async () => {
  const other = Bun.spawn(["sleep", "30"]);
  const git = gitIn(dir);
  const at = join(dir, ".git/factory-one.pid");
  await Bun.write(at, String(other.pid));
  await expect(alone(dir, "factory-one")).rejects.toThrow(`process ${other.pid}`);
  other.kill();
  await other.exited;
  const free = await alone(dir, "factory-one");
  expect(await Bun.file(at).text()).toBe(String(process.pid));
  free();
  expect(await Bun.file(at).exists()).toBe(false);
  expect(new TextDecoder().decode(await git(["status", "--porcelain"]))).not.toContain("pid");
});

test("a branch goes on from where it is, and only from there", async () => {
  const git = gitIn(dir);
  const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  const one = await say("rev-parse", "factory/one");
  const two = await commit(dir, "factory/one", one, "More", added("b\n"));
  expect(await say("rev-parse", "factory/one", "factory/one~1")).toBe(`${two}\n${one}`);
  await expect(commit(dir, "factory/one", one, "Late", added("c\n"))).rejects.toThrow("is there already");
});

test("tasks are built at the same time and come together one by one, and whoever doesn't fit begins again on top", async () => {
  const folder = await mkdtemp(join(tmpdir(), "together-"));
  const git = gitIn(folder);
  const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  await git(["init", "-q", "-b", "main"]);
  await git(["config", "user.name", "Ada"]);
  await git(["config", "user.email", "ada@example.com"]);
  // All numbers together may be 9 at most.
  await Bun.write(
    join(folder, "check.sh"),
    "sum=0; for one in $(cat [a-z]); do sum=$((sum + one)); done; test $sum -le 9\n",
  );
  await Bun.write(join(folder, "a"), "1\n");
  await git(["add", "-A"]);
  await git(["commit", "-qm", "First"]);
  const base = await say("rev-parse", "HEAD");
  const asked: string[] = [];
  /** Each task names a file and a number. The second time it takes a smaller one. */
  const client = {
    async run(agent: string, words: string, { id = "" } = {}) {
      if (agent === "reviewer") return '{"ok": true, "remarks": ""}';
      asked.push(words);
      const [, name = "", number = ""] = /^(\w) (\d)/.exec(words)!;
      const again = words.includes("Others have changed");
      if (name !== "x") await open(`chat-${id}`).write([file(name, again ? "2\n" : `${number}\n`)]);
      return "Done";
    },
    tell: () => Promise.resolve({} as Task),
  };
  const how = { setup: "", check: "sh check.sh" };
  // b and c change different files, but not both fit. d and a second d are in each other's way. Nobody does x.
  const tasks = ["b 5", "c 6", "d 1", "d 3", "x 1", "b 5"];
  const options = { name: `test-${crypto.randomUUID()}`, dollars: 1, boxes: open };
  const { line, failed } = await together(client, { folder, base, tasks, how }, options);
  expect(failed.map(({ task, why }) => [task, why])).toEqual([
    ["x 1", expect.stringContaining("nothing in the project has changed") as string],
    // 1 + 5 + 2 + 2 is more than 9.
    ["d 3", expect.stringContaining("failed in a fresh sandbox") as string],
  ]);
  // It was paid for, so it is kept, and the reason says where.
  const [, kept = ""] = /(factory\/\w+-unfinished-\w+)/.exec(failed[1]!.why) ?? [];
  expect(await say("show", `${kept}:d`)).toBe("2");
  expect(await say("show", `${line}:b`)).toBe("5");
  expect(await say("show", `${line}:c`)).toBe("2");
  expect(await say("show", `${line}:d`)).toBe("1");
  expect(new Set(asked.filter((words) => words.includes("Others have changed"))).size).toBe(2);
  // Nothing that was open has moved.
  expect(await say("rev-parse", "main")).toBe(base);
  expect(await say("status", "--porcelain")).toBe("");
  await rm(folder, { recursive: true });
});

test("started again after somebody else got ready too, whoever begins on top begins on the new top", async () => {
  const folder = await mkdtemp(join(tmpdir(), "again-"));
  const git = gitIn(folder);
  const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();
  await git(["init", "-q", "-b", "main"]);
  await git(["config", "user.name", "Ada"]);
  await git(["config", "user.email", "ada@example.com"]);
  await Bun.write(join(folder, "p"), "1\n2\n3\n4\n5\n");
  await git(["add", "-A"]);
  await git(["commit", "-qm", "First"]);
  const base = await say("rev-parse", "HEAD");
  let canA = false;
  const client = {
    async run(agent: string, words: string, { id = "" } = {}) {
      if (agent === "reviewer") return '{"ok": true, "remarks": ""}';
      const [name] = words;
      if (name === "a" && !canA) throw new Error("No money");
      const box = open(`chat-${id}`);
      const [line, text] = name === "a" ? [1, "by a"] : [5, words.includes("Others") ? "by b and c" : `by ${name}`];
      // Like a task that is over: asked again, it does nothing new.
      if (!(await run(box, "git diff --quiet")).ok) return "Done";
      await run(box, `sed -i.bak '${line}s/.*/${text}/' p && rm p.bak`);
      return "Done";
    },
    tell: () => Promise.resolve({} as Task),
  };
  const how = { setup: "", check: "true" };
  const options = { name: `test-${crypto.randomUUID()}`, dollars: 1, boxes: open };
  const wanted = { folder, base, tasks: ["a", "b", "c"], how };
  const first = await together(client, wanted, options);
  expect(first.failed.map(({ task }) => task)).toEqual(["a"]);
  canA = true;
  const second = await together(client, wanted, options);
  expect(second.failed).toEqual([]);
  expect(await say("show", `${second.line}:p`)).toBe("by a\n2\n3\n4\nby b and c");
  // Each result has a branch of its own, so what somebody added to the first one stays.
  const one = await branchOf(folder, "x", first.line);
  const mine = await say("commit-tree", `${one}^{tree}`, "-p", one, "-m", "Mine");
  await git(["update-ref", `refs/heads/${one}`, mine]);
  expect(await branchOf(folder, "x", second.line)).not.toBe(one);
  expect(await branchOf(folder, "x", first.line)).toBe(one);
  expect(await say("rev-parse", one)).toBe(mine);
  await rm(folder, { recursive: true });
});
