import { expect, test } from "bun:test";
import { Ended, Refusal, type Task } from "../src/client.ts";
import { proven, research } from "./research.ts";
import { swarm } from "./swarm.ts";
import { json, NotYet, spent, team } from "./team.ts";

type Says = (agent: string, text: string, told: string[]) => string;

const end = (state: string, updatedAt = new Date().toISOString()) => new Ended({ state, updatedAt } as Task);
const down = () => Promise.reject(new Error("The sandbox is down"));
const never = () => {
  throw new NotYet("still wrong");
};
const openPaper = (url: string) =>
  url.endsWith("/paper") ? Promise.resolve({ text: PAGE, published: "2025-03-01" }) : Promise.reject(new Error("gone"));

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
    tell(id: string, text: string, { id: message = "" } = {}) {
      const { told } = tasks.get(id)!;
      if (told.has(message) && told.get(message) !== text)
        return Promise.reject(new Refusal(409, "other", "Other words"));
      told.set(message, text);
      return Promise.resolve({} as Task);
    },
  };
  return { client, made: () => made, most: () => most };
}
const run = { name: "test", dollars: 1 };
const same = (said: string) => said;
const takesTheLast = (said: string, _: string, left: number) => {
  if (left) throw new NotYet(`${said} is wrong`);
  return said;
};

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

test("started again, it tries once more where the money was gone the last time", async () => {
  const { client } = service(() => "fine");
  const old = new Date(Date.now() - 60_000).toISOString();
  const told: string[] = [];
  const again = {
    run: (...given: Parameters<typeof client.run>) =>
      told.length ? client.run(...given) : Promise.reject(end("limit", old)),
    tell: (_: string, text: string) => (told.push(text), Promise.resolve({} as Task)),
  };
  expect(await team(again, run).ask("plain", "Try")).toBe("fine");
  expect(told).toEqual([expect.stringContaining("your whole answer") as string]);
  const stopped = { ...again, run: () => Promise.reject(end("stopped", old)) };
  await expect(team(stopped, run).ask("plain", "Try")).rejects.toThrow("stopped");
});

const costing = (id: number, parent: string | null) =>
  ({ id: String(id), parent, dollars: { spent: 0.5, guessed: 0, held: 0, most: 1 } }) as Task;
/** It ran out of money, and this is what it said last. */
const last = (result: string) => ({
  run: () => Promise.reject(new Ended({ state: "limit", result, updatedAt: new Date().toISOString() } as Task)),
  tell: () => Promise.reject(new Error("There is no money for that")),
});
const isLong = (said: string) => {
  if (said.length < 9) throw new NotYet("too short");
  return said;
};
const askLast = (said: string, more: object) => team(last(said), { ...run, ...more }).ask("plain", "Try", isLong);
test("what somebody said last before the money was gone counts only when it is asked for and good enough", async () => {
  expect(await askLast("Long enough", { lastWords: true })).toBe("Long enough");
  await expect(askLast("Short", { lastWords: true })).rejects.toThrow("ended early: limit");
  await expect(askLast("Long enough", {})).rejects.toThrow("ended early: limit");
});

test("what it cost counts everybody once", async () => {
  const all = Array.from({ length: 150 }, (_, i) => costing(i, i % 3 ? null : "0"));
  const tasks = ({ before = "-1" } = {}) => Promise.resolve(all.slice(Number(before) + 1).slice(0, 100));
  expect(await spent({ tasks }, "test")).toBe(50);
});

const PAGE = "Paper was made in Fabriano from 1264. The mill still runs, “with water from the Giano”.";
interface Gap {
  what: string;
  tried?: string;
}
const reply = (quotes: string[], missing: Gap[] = [], reading = "") =>
  JSON.stringify({
    reading,
    findings: quotes.map((words) => ({ claim: "It is old", url: "https://example.com/paper", quote: words })),
    missing: missing.map((one) => ({ tried: "two searches", ...one })),
  });
const claims = (...quotes: string[]) => reply(quotes);
const TRUE = "Paper was made in Fabriano from 1264";

/** `findings` is what the first researcher says, `better` what they say after it went back, `others` whoever comes later. */
function world(findings: string, better = findings, answer = "It began in 1264 [1].", others = claims()) {
  let written = "";
  const told: string[] = [];
  const tasks: string[] = [];
  const fake = service((agent, text, more) => {
    told.push(...more);
    if (agent === "researcher") {
      if (!more.length) tasks.push(text);
      if (!text.startsWith("Find out: How old is it?")) return others;
      return more.length ? better : findings;
    }
    written = text;
    return more.length ? "It began in 1264 [1]." : answer;
  });
  return { ...fake, open: openPaper, written: () => written, told, tasks };
}

test("an invented quote never reaches the one who writes, and the addresses come from the findings", async () => {
  const { client, open, written } = world(claims(TRUE, "The mill closed down in 1890"));
  const answer = await research(client, "How old is it?", { ...run, open });
  expect(answer).toBe("It began in 1264 [1].\n\n[1] https://example.com/paper");
  expect(written()).not.toContain("1890");
  // Whoever writes sees how old a page is.
  expect(written()).toContain("example.com, 2025-03-01:");
});

test("without a single quote that holds there is no answer, unless somebody says what can't be found", async () => {
  const { client, open } = world(claims("The mill closed down in 1890"));
  await expect(research(client, "How old is it?", { ...run, open })).rejects.toThrow("Nobody found anything");
  const honest = world(reply([], [{ what: "Its age" }]), undefined, "Nobody knows its age.");
  expect(await research(honest.client, "How old is it?", { ...run, open })).toBe("Nobody knows its age.");
  expect(honest.written()).toContain("Not found:\n- Its age (two searches)");
  expect([honest.told, honest.tasks.length]).toEqual([[], 1]);
});

test("an easy question is one researcher and one who writes", async () => {
  const { client, open, tasks, told, written } = world(reply([TRUE], [], "The oldest paper of Fabriano"));
  await research(client, "How old is it?", { ...run, open });
  expect([tasks.length, told]).toEqual([1, []]);
  expect(written()).toContain("taken to mean this, so say that first: The oldest paper of Fabriano");
});

test("others come only for what nobody has looked for yet, and they know what is known", async () => {
  const gaps = [
    { what: "Its smell" },
    { what: "Who owns it?", tried: "" },
    { what: "How many work there?", tried: " " },
  ];
  const wide = world(
    reply([TRUE], gaps),
    undefined,
    undefined,
    reply(["The mill still runs, with water from the Giano"], [{ what: "The year of the sale" }]),
  );
  await research(wide.client, "How old is it?", { ...run, open: wide.open });
  expect([wide.tasks.length, wide.told]).toEqual([3, []]);
  // They start at the same moment, so either can be the first.
  const owner = wide.tasks.find((task) => task.startsWith("Find out: Who owns it?"));
  expect(owner).toContain("one part of this question: How old is it?");
  expect(owner).toContain("known already, so leave it out:\n- It is old (https://example.com/paper)");
  expect(owner).toContain("leave them out too:\n- How many work there?");
  expect(wide.written()).toContain("still runs");
  expect(wide.written()).toContain("Not found:\n- Its smell (two searches)\n- The year of the sale");
  expect(wide.written()).not.toContain("Who owns it?");
});

test("other quotes, spaces and line breaks are the same words", async () => {
  const { client, open } = world(claims('The mill still runs, "with water   from the Giano"'));
  expect(await research(client, "How old is it?", { ...run, open })).toContain("[1] https://");
});

test("a quote that isn't there goes back once, and the good ones are kept when it doesn't get better", async () => {
  const [right, wrong] = ["Paper was made in Fabriano from 1264", "The mill closed down in 1890"];
  const mended = world(claims(right, wrong), claims(right, "The mill still runs, with water from the Giano"));
  await research(mended.client, "How old is it?", { ...run, open: mended.open });
  expect(mended.told).toEqual([expect.stringContaining(`"${wrong}" (https://example.com/paper)`) as string]);
  expect(mended.written()).toContain("still runs");
  const worse = world(claims(right, wrong));
  await research(worse.client, "How old is it?", { ...run, open: worse.open });
  expect(worse.told).toHaveLength(1);
  expect(worse.written()).toContain(right);
  expect(worse.written()).not.toContain(wrong);
});

const quote = (url: string, words: string) => ({ claim: "Old", url, quote: words });
test("links and footnotes in a page are no words, and a page that doesn't open proves nothing against anybody", async () => {
  const page =
    'Paper was [made](https://en.example/wiki/Paper_(craft) "Paper") in\u00a0Fabriano[[3]](#cite-3) from 1264 [4].';
  let tries = 0;
  const open = (url: string) => {
    if (url.endsWith("gone")) return Promise.reject(new Error("503"));
    return tries++ ? Promise.resolve({ text: page }) : Promise.reject(new Error("One moment"));
  };
  const all = [
    quote("https://a.example/", "Paper was made in Fabriano from 1264"),
    quote("https://a.example/", "Paper was made in Bologna from 1264"),
    quote("https://a.example/gone", "Paper was made in Fabriano from 1264"),
  ];
  const { good, wrong, closed } = await proven(all, open);
  expect([good, wrong, closed]).toEqual([[all[0]!], [all[1]!], [all[2]!]]);
});

test("one page has one number, [1, 2] counts too, and an answer without any goes back", async () => {
  const both = claims("Paper was made in Fabriano from 1264", "The mill still runs, with water from the Giano");
  const { client, open, written, told } = world(both, both, "It is old.");
  expect(await research(client, "How old is it?", { ...run, open })).toEndWith("[1].\n\n[1] https://example.com/paper");
  expect(written().match(/\[1\]/g)).toHaveLength(2);
  expect(told).toEqual([expect.stringContaining("it names no finding") as string]);
  const lists = world(both, both, "It is old [1, 2].");
  await research(lists.client, "How old is it?", { ...run, open });
  expect(lists.told).toEqual(["Not yet: there is no finding 2"]);
});

test("half a word, a missing not and a handful of signs prove nothing", async () => {
  const page =
    "The plant was unable to ship in 2025. The design is [not] approved [12] by the board. 製紙は1264年に始まった。";
  const good = ["unable to ship in 2025", "is [not] approved by the board", "製紙は1264年に始まった"];
  const bad = ["able to ship in 2025", "The design is approved", "... --- ... --- ...", "in 2025"];
  const all = [...good, ...bad].map((words) => quote("https://a.example/", words));
  const found = await proven(all, () => Promise.resolve({ text: page }));
  expect(found.good.map((one) => one.quote)).toEqual(good);
  expect(found.wrong.map((one) => one.quote)).toEqual(bad);
});

test("started again, it asks nobody anew, also when it took the best of a bad answer", async () => {
  const asked: string[] = [];
  const { client } = service((_, __, told) => `answer ${told.length}`);
  const counted = {
    ...client,
    tell: (...all: Parameters<typeof client.tell>) => (asked.push(all[1]), client.tell(...all)),
  };
  expect(await team(counted, run).ask("plain", "Try", takesTheLast)).toBe("answer 2");
  expect(asked).toEqual(["Not yet: answer 0 is wrong", "Not yet: answer 1 is wrong"]);
  expect(await team(counted, run).ask("plain", "Try", takesTheLast)).toBe("answer 2");
});

const says = async (text: string, words: string) => {
  const url = "https://example.com/";
  return (await proven([{ claim: "x", url, quote: words }], () => Promise.resolve({ text }))).good.length === 1;
};
const hindi = "यह काम नामुमकिन है और कठिन भी है";
const wheel = "The mill [![a wheel](https://x.io/w.png)](https://x.io/big) still runs today.";
test.each([
  ["The yard said it can't ship before May.", "The yard said it can", false],
  ["The yard said it can\u2019t ship before May.", "The yard said it can't ship", true],
  ["Tickets are non-refundable after May.", "refundable after May", false],
  ["It costs 3.5 million euros.", "It costs 3", false],
  ["It took 5 days, 3 of them at sea.", "It took 5 days, 3 of them", true],
  [hindi, "मुमकिन है और कठिन भी है", false],
  [hindi, "काम नामुमकिन है और कठिन", true],
  ["It is a _very old_ mill in town.", "It is a very old mill in town.", true],
  ["据说纸张是在法布里亚诺制造出来的，很早。", "纸张是在法布里亚诺制造出来的", true],
  [wheel, "The mill still runs today.", true],
])("a quote can't begin or end inside a word and say the opposite: %s | %s", async (text, words, isThere) => {
  expect(await says(text, words)).toBe(isThere);
});
