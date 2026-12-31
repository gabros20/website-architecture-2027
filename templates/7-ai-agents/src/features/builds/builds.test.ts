import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { boxes, BOX_KEY } from "../../../scripts/boxes.ts";
import { github } from "../../../scripts/github.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { onOwn } from "../../server/sandbox.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import type { Model } from "../chat/model.ts";
import { ask, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { work } from "../runs/work.server.ts";
import { lookAll, plain } from "../sandbox/store.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { usage } from "../usage/tables.server.ts";
import * as store from "./store.server.ts";
import { builds, projects } from "./tables.server.ts";
import { builderTools, checkEnding, verdictIn } from "./tools.server.ts";
import { flagsOf } from "../sandbox/project.server.ts";

const FILES = {
  "price.sh": "echo 4\n",
  "test.sh": '[ "$(sh price.sh)" = "$(cat want)" ]\n',
  want: "4\n",
  old: "gone soon\n",
  ".gitignore": "out\n",
};
const hub = github(FILES, { back: "http://localhost:4408/api/github" });
const runner = boxes();
const open = (name: string) => onOwn(runner.url, BOX_KEY, name);
beforeAll(() => Object.assign(process.env, hub.settings));
afterAll(async () => {
  await runner.stop();
  await hub.stop();
});

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  runner.started.length = 0;
  hub.pulls.length = 0;
});

const model = (id: string, script: Parameters<typeof scripted>[0]): Model => ({
  id,
  name: id,
  model: scripted(script),
  price: { input: 1, cached: 1, written: 1, output: 1 },
  output: 100,
  window: 200_000,
});
/** Says one line after the other. Which one is next, it reads from the conversation. */
const lines = (all: Line[]) =>
  model("m", ({ prompt }) => {
    const since = prompt.slice(prompt.findLastIndex((m) => m.role === "user"));
    return all[since.filter((m) => m.role === "assistant").length] ?? { say: "Done." };
  });
const call = (name: string, input: object = {}): Line => ({ use: [{ name, input }] });
const write = (files: Record<string, string>) =>
  call("write_files", { files: Object.entries(files).map(([path, content]) => ({ path, content })) });
const submit = call("submit", { title: "Ink costs 5", summary: "The price went up. Thanks @bob." });
const right = [write({ "price.sh": "echo 5\n", want: "5\n" }), call("check"), submit];

/** Follows the way of a browser: to GitHub and back, with what GitHub adds to the address. */
async function visit(userId: string, where: "signIn" | "choose", by = userId) {
  const answer = await fetch(store.toGithub(userId, where), { redirect: "manual" });
  return store.backFromGithub(db, by, new URL(answer.headers.get("location")!).searchParams);
}

async function connected() {
  expect(await visit("ada", "signIn")).toBe(true);
  const [project] = await store.listProjects(db, "ada");
  await store.setCommands(db, "ada", project!.id, { setup: "echo ready > out", check: "sh test.sh" });
  return project!.id;
}
async function build(all: Line[], verdicts = ['{"ok":true,"remarks":""}']) {
  const id = (await store.makeBuild(db, "ada", await connected(), {
    title: "Price",
    task: "Ink costs 5",
    model: "m",
  }))!;
  await store.startBuild(db, "ada", id);
  const read: string[] = [];
  const reviewer = model("other", ({ prompt }) => {
    read.push(JSON.stringify(prompt));
    return { say: verdicts[read.length - 1] ?? verdicts.at(-1)! };
  });
  const go = async (script = all) => {
    const row = (await rowOf(id))!;
    const [run] = await db.select().from(runs).where(eq(runs.status, "working"));
    const tools = builderTools((await store.buildIn(db, row.threadId!))!, { boxes: open, reviewer: () => reviewer });
    return work(db, run!.id, () => ({
      model: lines(script),
      tools,
      limits: [{ key: "ada", most: 100 * DOLLAR }],
      steps: 40,
    }));
  };
  return { id, go, read };
}
const rowOf = async (id: string) => (await db.select().from(builds).where(eq(builds.id, id)))[0];
const results = async (id: string) =>
  (await readEntries(db, (await rowOf(id))!.threadId!)).flatMap(({ message }) =>
    message.role === "tool" ? message.content.map((part) => (part as { output: { value: string } }).output.value) : [],
  );
const show = async (userId = "ada") => (await store.listBuilds(db, userId))[0];

test("only what GitHub says about this person is connected, and an address from somebody else opens nothing", async () => {
  expect(await visit("ada", "choose")).toBe(true);
  // The app sees a second project, but the person may only read it.
  expect((await store.listProjects(db, "ada")).map((p) => [p.name, p.open])).toEqual([["ada/ink", true]]);
  // Their token was given back.
  expect(hub.people.size).toBe(0);
  expect(await visit("ada", "signIn", "bob")).toBe(false);
  expect(await store.listProjects(db, "bob")).toEqual([]);
  const forged = new URLSearchParams({ code: "x", state: "x", installation_id: "7" });
  expect(await store.backFromGithub(db, "bob", forged)).toBe(false);
  // Nor one that lay around for a while.
  const answer = await fetch(store.toGithub("bob", "signIn"), { redirect: "manual" });
  const late = new URL(answer.headers.get("location")!).searchParams;
  expect(await store.backFromGithub(db, "bob", late, Date.now() + 11 * 60_000)).toBe(false);
  expect(await store.backFromGithub(db, "bob", late)).toBe(true);
  // Whatever GitHub no longer names is closed, and keeps its commands for later.
  await store.saveProjects(db, "ada", []);
  expect((await store.listProjects(db, "ada"))[0]!.open).toBe(false);
});

test("a task becomes a pull request with exactly what was checked", async () => {
  const { id, go, read } = await build([
    write({ "price.sh": "echo 5\n", want: "5\n", "a b.txt": "new\n", out: "never leaves" }),
    call("run_command", {
      command: "rm old; chmod +x price.sh; printf '\\377\\000' > bin.dat; (seq 9999; printf '\\000') > late",
    }),
    call("check"),
    submit,
  ]);
  const before = hub.head();
  expect(await go()).toBe("done");
  const shown = await show();
  expect(shown).toMatchObject({ state: "open", checked: "green", remarks: "", flags: [], project: "ada/ink" });
  expect(shown!.url).toBe(`${hub.settings.GITHUB_URL}/ada/ink/pull/1`);
  const branch = `assistant/${id}`;
  expect(hub.on(branch)).toMatchObject({ "price.sh": "echo 5\n", want: "5\n", "a b.txt": "new\n" });
  expect(Object.keys(hub.on(branch)).toSorted()).toEqual([
    ".gitignore",
    "a b.txt",
    "bin.dat",
    "late",
    "price.sh",
    "test.sh",
    "want",
  ]);
  expect(hub.commitOn(branch)!.tree["price.sh"]!.mode).toBe("100755");
  expect(hub.commitOn(branch)!.tree["bin.dat"]!.content).toEqual(Buffer.from([255, 0]));
  expect(hub.commitOn(branch)!.parent).toBe(before);
  expect(hub.on("main")).toEqual(FILES);
  // Nobody gets a message because a model wrote their name.
  expect(hub.pulls[0]!.body).not.toContain("@bob");
  expect(hub.pulls[0]!.body).toContain("sh test.sh");
  // The reader gets the task and the change, not what its author says about it.
  expect(read).toHaveLength(1);
  expect(read[0]).toContain("Ink costs 5");
  expect(read[0]).toContain("+echo 5");
  expect(read[0]).not.toContain("The price went up");
  const [thread] = await db.select().from(threads);
  expect(thread).toMatchObject({ strangers: true, private: true, helper: "" });
  expect((await db.select().from(usage)).some((row) => row.model === "other")).toBe(true);
});

test("nothing leaves without a check that passed for exactly this state", async () => {
  const { id, go } = await build([
    submit,
    call("check"),
    write({ "price.sh": "echo 5\n" }),
    call("check"),
    submit,
    write({ want: "5\n" }),
    call("check"),
    write({ "price.sh": "echo 6\n" }),
    submit,
  ]);
  await go();
  const said = await results(id);
  expect(said[0]).toContain("hasn't passed");
  expect(said[1]).toBe("Nothing has changed yet");
  expect(JSON.parse(said[3]!)).toMatchObject({ passed: false, code: 1 });
  expect(said[4]).toContain("hasn't passed");
  expect(JSON.parse(said[6]!)).toMatchObject({ passed: true });
  expect(said[8]).toContain("changed since the check");
  expect(hub.pulls).toEqual([]);
  expect((await show())!.state).toBe("stuck");
});

test("the check runs in a fresh sandbox, so what somebody hid in the first one doesn't help", async () => {
  const { id, go } = await build([
    write({ "price.sh": "echo 5\n" }),
    // Works only here: a file git ignores, and a history that says that nothing was changed.
    call("run_command", {
      command:
        "echo 5 > out; git add -A; git -c user.name=x -c user.email=x@x commit -qm x; git tag -f base; echo '# more' >> price.sh",
    }),
    call("check"),
  ]);
  await go();
  expect(JSON.parse((await results(id))[2]!)).toMatchObject({ passed: false });
  // What the person and the reader get to see is what really is different.
  expect((await rowOf(id))!.diff).toContain("-echo 4");
});

test("links, workflows and a heap of files don't go along", async () => {
  const { id, go } = await build([
    call("run_command", { command: "ln -s /etc/passwd link" }),
    call("check"),
    call("run_command", { command: "rm link; mkdir -p .github/workflows; echo x > .github/workflows/a.yml" }),
    call("check"),
    call("run_command", { command: "rm -r .github; for i in $(seq 301); do echo $i > f$i; done" }),
    call("check"),
  ]);
  await go();
  const said = await results(id);
  expect(said[1]).toContain("link is a link");
  expect(said[3]).toContain(".github/workflows");
  expect(said[5]).toContain("More than 300 files");
});

const change = (n: number) => write({ "price.sh": `echo 5 # ${n}\n`, want: "5\n" });

test("the reader sends it back twice, then a person gets it with the remarks", async () => {
  const no = '```json\n{"ok":false,"remarks":"Tell @bob about red ink."}\n```';
  const { id, go, read } = await build(
    [change(1), call("check"), submit, change(2), call("check"), submit, change(3), call("check"), submit],
    [no],
  );
  await go();
  const said = await results(id);
  expect(JSON.parse(said[2]!)).toMatchObject({ open: false, remarks: "Tell @bob about red ink." });
  expect(JSON.parse(said[8]!)).toMatchObject({ open: true });
  expect(read).toHaveLength(3);
  expect(hub.pulls).toHaveLength(1);
  expect(hub.pulls[0]!.body).toContain("What the review still says");
  expect(hub.pulls[0]!.body).not.toContain("@bob");
  expect((await show())!.remarks).toContain("red ink");
});

test("an answer nobody can read is not a yes", () => {
  expect(verdictIn("Looks good to me!")).toEqual({ ok: false, remarks: "Looks good to me!" });
  expect(verdictIn('{"ok":"yes","remarks":""}').ok).toBe(false);
  expect(verdictIn('Here: {"ok":true,"remarks":""}').ok).toBe(true);
});

const file = (path: string) => ({ path, mode: "100644" as const, content: "" });

test("files that decide about the check are named", () => {
  const paths = [
    "src/a.ts",
    "src/a.test.ts",
    "package.json",
    "tests/x.py",
    "vitest.config.ts",
    "contest.ts",
    "scripts/ci.ts",
  ];
  expect(flagsOf(paths.map(file))).toEqual([
    "src/a.test.ts",
    "package.json",
    "tests/x.py",
    "vitest.config.ts",
    "scripts/ci.ts",
  ]);
});

test("a second round changes the same pull request", async () => {
  const { id, go } = await build(right);
  await go();
  await store.startBuild(db, "ada", id);
  await go([write({ "price.sh": "echo 5 # euros\n" }), call("check"), submit]);
  expect(hub.pulls).toHaveLength(1);
  expect(hub.on(`assistant/${id}`)["price.sh"]).toBe("echo 5 # euros\n");
});

test("a sandbox that was cleared away comes back with what was checked last", async () => {
  const { id, go } = await build(right.slice(0, 2));
  await go();
  await open(`build-${id}`).remove();
  hub.push("price.sh", "echo 7\n");
  await store.startBuild(db, "ada", id);
  await go([call("open_file", { path: "price.sh" }), submit]);
  expect((await results(id)).at(-2)).toBe("echo 5\n");
  expect(hub.pulls).toHaveLength(1);
});

test("a check that a newer one replaced says nothing any more", async () => {
  const { id, go } = await build(right.slice(0, 2));
  await go();
  await db.update(builds).set({ checked: "running", checkedBy: "newer" }).where(eq(builds.id, id));
  const old = { key: "older", box: `check-${id}` } as Parameters<NonNullable<(typeof checkEnding)["check"]>>[1];
  expect(await db.transaction((tx) => checkEnding.check!(tx, old, { code: 0, out: "" }))).toMatchObject({
    passed: false,
  });
  expect((await rowOf(id))!.checked).toBe("running");
});

test("a long check lets the answer sleep, and the clock brings its result", async () => {
  const id = (await store.makeBuild(db, "ada", await connected(), { title: "P", task: "T", model: "m" }))!;
  const [project] = await db.select().from(projects);
  await store.setCommands(db, "ada", project!.id, { setup: "", check: "sleep 2; sh test.sh" });
  await store.startBuild(db, "ada", id);
  const [run] = await db.select().from(runs);
  const tools = builderTools((await store.buildIn(db, run!.threadId))!, { boxes: open, patience: 0.5 });
  const setup = () => ({ model: lines(right.slice(0, 2)), tools, limits: [{ key: "ada", most: 100 * DOLLAR }] });
  expect(await work(db, run!.id, setup)).toBe("away");
  expect((await show())!).toMatchObject({ state: "working", checked: "running" });
  while (await lookAll(db, { ...plain, ...checkEnding }, { boxes: open })) await Bun.sleep(100);
  expect((await show())!.checked).toBe("green");
  expect(await work(db, run!.id, setup)).toBe("done");
});

test("a command with the network asks the person, since the project may be private", async () => {
  const { id, go } = await build([call("run_command", { command: "true", network: true })]);
  expect(await go()).toBe("waiting");
  expect((await show())!.state).toBe("waiting");
  // Another click on start doesn't take the question away.
  await store.startBuild(db, "ada", id);
  expect((await show())!.state).toBe("waiting");
  expect(runner.started.some((one) => one.command === "true")).toBe(false);
});

test("a proposal does nothing until its person starts it, and a second click changes nothing", async () => {
  const project = await connected();
  const [threadId, runId] = [crypto.randomUUID(), crypto.randomUUID()];
  await ask(db, "ada", { id: runId, threadId, text: "Please", model: "m", instructions: "" });
  const wish = { title: "Price", task: "Ink costs 5", model: "m", from: { threadId, call: `${runId}:1` } };
  const id = (await store.makeBuild(db, "ada", project, wish))!;
  expect(await store.makeBuild(db, "ada", project, wish)).toBeUndefined();
  expect((await show())!).toMatchObject({ state: "draft", from: threadId });
  await expect(store.startBuild(db, "bob", id)).rejects.toThrow("noBuild");
  await expect(store.makeBuild(db, "bob", project, { ...wish, from: undefined })).rejects.toThrow("noProject");
  await expect(store.setCommands(db, "bob", project, { setup: "", check: "true" })).rejects.toThrow("noProject");
  await Promise.all([store.startBuild(db, "ada", id), store.startBuild(db, "ada", id)]);
  expect(await db.select().from(runs)).toHaveLength(2);
  await store.stopBuild(db, "ada", id);
  await expect(store.deleteBuild(db, "bob", id)).rejects.toThrow("noBuild");
  await store.deleteBuild(db, "ada", id);
  expect(await db.select().from(threads)).toHaveLength(1);
  expect(await show("bob")).toBeUndefined();
});

test("after 30 days GitHub has to say again what the person may change", async () => {
  const { id, go } = await build(right);
  await db.update(projects).set({ until: new Date(0) });
  await go();
  expect((await results(id))[0]).toContain("sign in to GitHub again");
  await expect(store.startBuild(db, "ada", id)).rejects.toThrow("projectSignIn");
  await expect(store.projectNamed(db, "ada", "ada/ink")).rejects.toThrow("No project");
});
