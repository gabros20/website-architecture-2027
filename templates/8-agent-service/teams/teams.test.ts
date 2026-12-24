import { expect, test } from "bun:test";
import { Ended, type Task } from "../src/client.ts";
import { research } from "./research.ts";
import { swarm } from "./swarm.ts";
import { json, NotYet, team } from "./team.ts";

type Says = (agent: string, text: string, told: string[]) => string;

const end = (state: string) => new Ended({ state } as Task);
const down = () => Promise.reject(new Error("The sandbox is down"));
const never = () => {
  throw new NotYet("still wrong");
};
const openPaper = (url: string) => (url.endsWith("/paper") ? Promise.resolve(PAGE) : Promise.reject(new Error("gone")));

/** A service that keeps its tasks like the real one: the same id gives the same answer, more words give a new one. */
function service(says: Says) {
  const tasks = new Map<string, { agent: string; text: string; told: Map<string, string> }>();
  let [running, most, made] = [0, 0, 0];
  const client = {
    async run(agent: string, text: string, { id = "" } = {}) {
      most = Math.max(most, ++running);
      if (!tasks.has(id)) made++;
      const task = tasks.get(id) ?? { agent, text, told: new Map<string, string>() };
      tasks.set(id, task);
      expect([task.agent, task.text]).toEqual([agent, text]);
      await Bun.sleep(1);
      running--;
      const said = says(agent, text, [...task.told.values()]);
      if (said.startsWith("!")) throw end(said.slice(1));
      return said;
    },
    tell(id: string, text: string, message = "") {
      tasks.get(id)!.told.set(message, text);
      return Promise.resolve({} as Task);
    },
  };
  return { client, made: () => made, most: () => most };
}
const run = { name: "test", dollars: 1 };
const same = (said: string) => said;

test("never more at once than allowed, and the same step only once", async () => {
  const { client, made, most } = service((_, text) => text);
  const tasks = Array.from({ length: 40 }, (_, i) => `Task ${i % 30}`);
  const results = await swarm(client, "plain", tasks, { ...run, atOnce: 4, read: same });
  expect(results.map((r) => r.ok && r.result)).toEqual(tasks.slice(0, 30));
  expect([made(), most()]).toEqual([30, 4]);
  await swarm(client, "plain", tasks, { ...run, read: same });
  expect(made()).toBe(30);
  await swarm(client, "plain", tasks, { ...run, name: "again", read: same });
  expect(made()).toBe(60);
});

test("an answer that is not good enough goes back with the reason, twice at most", async () => {
  const { client, made } = service((_, __, told) => (told.length ? `{"told": ${JSON.stringify(told)}}` : "Sure!"));
  const { ask } = team(client, run);
  expect(await ask("plain", "Give me JSON", json(same as never))).toEqual({
    told: ["Not yet: I need JSON and nothing else"],
  } as never);
  await expect(ask("plain", "Try", never)).rejects.toThrow("still wrong");
  expect(made()).toBe(2);
});

test("an error that no agent can mend ends the step, and a step may ask others while it is read", async () => {
  const { client, made } = service((agent, text) => `${agent} ${text}`);
  const { ask } = team(client, { ...run, atOnce: 1 });
  await expect(ask("plain", "Try", down)).rejects.toThrow("The sandbox is down");
  expect(made()).toBe(1);
  const read = (said: string) => ask("other", said, (inner) => inner);
  expect(await Promise.all(["a", "b"].map((text) => ask("plain", text, read)))).toEqual([
    "other plain a",
    "other plain b",
  ]);
});

test("a model that was away gets a second try, an empty budget doesn't, and one that fails stops no other", async () => {
  const states: Record<string, string[]> = { away: ["!modelDown", "here"], poor: ["!limit"], fine: ["ok"] };
  const { client } = service((_, text) => states[text]!.shift()!);
  const results = await swarm(client, "plain", ["away", "poor", "fine"], { ...run, read: same });
  expect(results).toEqual([
    { task: "away", ok: true, result: "here" },
    { task: "poor", ok: false, why: "The task ended early: limit" },
    { task: "fine", ok: true, result: "ok" },
  ]);
});

const PAGE = "Paper was made in Fabriano from 1264. The mill still runs, “with water from the Giano”.";
const claims = (...quotes: string[]) =>
  JSON.stringify(quotes.map((quote) => ({ claim: "It is old", url: "https://example.com/paper", quote })));

function world(findings: string) {
  let written = "";
  const fake = service((agent, text) => {
    if (text.startsWith("Split")) return '["When did it begin?", "Does it still run?"]';
    if (agent === "researcher") return text.includes("begin") ? findings : "[]";
    written = text;
    return "It began in 1264 [1].";
  });
  return { ...fake, open: openPaper, written: () => written };
}

test("an invented quote never reaches the one who writes, and the addresses come from the findings", async () => {
  const { client, open, written } = world(
    claims("Paper was made in\nFabriano from 1264", "The mill closed down in 1890"),
  );
  const answer = await research(client, "How old is it?", { ...run, open });
  expect(answer).toBe("It began in 1264 [1].\n\n[1] https://example.com/paper");
  expect(written()).not.toContain("1890");
  expect(written()).toContain("Nothing was found for:\n- Does it still run?");
});

test("without a single quote that holds there is no answer", async () => {
  const { client, open } = world(claims("The mill closed down in 1890"));
  await expect(research(client, "How old is it?", { ...run, open })).rejects.toThrow("Nobody found anything");
});

test("other quotes, spaces and line breaks are the same words", async () => {
  const { client, open } = world(claims('The mill still runs, "with water   from the Giano"'));
  expect(await research(client, "How old is it?", { ...run, open })).toContain("[1] https://");
});
