// bun factory.ts <folder> <round> <project.tar> [tasks] [--dry]: the factory against one agent, on real faults of an older
// version of templates/8-agent-service. The first answer of the builder is what one agent alone would have given. The
// tests in tasks/*.hidden.ts are ours, and no agent sees them.
import { connect } from "../../templates/8-agent-service/src/client.ts";
import { changesIn, fill, run, type Change } from "../../templates/8-agent-service/src/features/sandbox/project.server.ts";
import { boxName } from "../../templates/8-agent-service/src/features/sandbox/tools.server.ts";
import { boxOf } from "../../templates/8-agent-service/src/server/sandbox.server.ts";
import { factory } from "../../templates/8-agent-service/teams/factory.ts";
import { spent } from "../../templates/8-agent-service/teams/team.ts";

const [folder = ".", round = "1", tarFile = "", only = "", dry = ""] = process.argv.slice(2);
const client = connect(process.env.AGENT_URL!, process.env.AGENT_KEY!);
const tar = await Bun.file(tarFile).bytes();
const setup = "bun install --frozen-lockfile";
// Without the tests that need a browser: a sandbox has none.
const check = "bun run types && bun run lint && bun run formatted && bun test src teams --parallel --timeout 20000";
const tasks = only.split(",");
const here = import.meta.dir;

/** Runs the hidden tests on a change, in a sandbox of its own. */
async function judge(task: string, arm: string, changes: Change[]) {
  const box = boxOf(`judge-${round}-${task}-${arm}`, 300);
  await box.remove();
  try {
    await fill(box, tar, changes);
    await run(box, setup, { seconds: 300, open: true });
    const hidden = await Bun.file(`${here}/tasks/${task}.hidden.ts`).text();
    const path = /^\/\/ (\S+)/.exec(hidden)![1]!;
    await box.write([{ path, content: hidden }]);
    // One by one: the first zero ends the whole process. Not in /tmp, where older sandboxes start no program.
    const names = [...hidden.matchAll(/^test\("([^"]+)"/gm)].map(([, name]) => name!);
    const failed: string[] = [];
    let text = "";
    for (const name of names) {
      const { ok, out } = await run(box, `mkdir -p .tmp && TMPDIR=$PWD/.tmp bun test ./${path} --timeout 20000 -t '${name.replaceAll("'", ".")}'`, { seconds: 120 });
      if (!ok) failed.push(name), (text += `${name}\n${out.slice(-1_200)}\n`);
    }
    return { ok: !failed.length, all: names.length, failed, text };
  } finally {
    await box.remove().catch(() => {});
  }
}

async function one(task: string) {
  const start = performance.now();
  const seconds = () => Math.round((performance.now() - start) / 1000);
  const name = `real:${round}:factory:${task}`;
  const log: string[] = [];
  let first: { changes: Change[]; dollars: number; seconds: number } | undefined;
  let error = "";
  let last: Change[] | undefined;
  if (dry) {
    const { ok, failed } = await judge(task, "dry", []);
    return console.log(`${task} untouched: ${ok ? "GREEN, so the test is no good" : `red as it should be, ${failed.length} fail`} ${seconds()}s`);
  }
  const watched: Pick<typeof client, "run" | "tell"> = {
    async run(agent, words, how) {
      const said = await client.run(agent, words, how);
      log.push(`${seconds()}s ${agent}: ${said}`);
      if (agent === "builder")
        first ??= { changes: await changesIn(boxOf(boxName(how!.id!), 300)), dollars: (await client.task(how!.id!)).dollars.spent, seconds: seconds() };
      return said;
    },
    tell(id, words, message) {
      log.push(`${seconds()}s back: ${words}`);
      return client.tell(id, words, message);
    },
  };
  const build = factory(watched, { name, dollars: Number(process.env.DOLLARS ?? 0.9), say: (line) => void log.push(`${seconds()}s ${line}`) });
  await build((await Bun.file(`${here}/tasks/${task}.txt`).text()).trim(), { tar, setup, check }).then(
    ({ changes }) => (last = changes),
    (problem: unknown) => (error = String(problem).slice(0, 1_500)),
  );
  const time = seconds();
  const total = await spent(client, name);
  const same = JSON.stringify(first?.changes) === JSON.stringify(last);
  const single = first && (await judge(task, "single", first.changes));
  const made = last && (same ? single : await judge(task, "made", last));
  await Bun.write(`${folder}/${round}-factory-${task}.json`, JSON.stringify({ task, first, last, single, made, error, total, time, log }, null, 1));
  const mark = (x?: typeof single) => (x ? (x.ok ? `right ${x.all}/${x.all}` : `WRONG ${x.all - x.failed.length}/${x.all}: ${x.failed.join("; ")}`) : "none");
  console.log(`${task} | one agent: ${mark(single)} $${first?.dollars.toFixed(3)} ${first?.seconds}s | factory: ${mark(made)} $${total.toFixed(3)} ${time}s | sent back ${log.filter((l) => / back: /.test(l)).length} ${error}`);
}
await Promise.all(tasks.map(one));
