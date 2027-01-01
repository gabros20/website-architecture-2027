import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { all, ask, begin, code, db, got, parts, until } from "../../app.fake.ts";
import { handle } from "../../app.ts";
import { realtime } from "../../server/line.server.ts";
import { user } from "../account/tables.server.ts";
import { changeKey } from "../callers/store.server.ts";
import { callers } from "../callers/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { holds, usage, windows } from "../usage/tables.server.ts";
import { fakeLine } from "./line.fake.ts";
import { exchange } from "./listen.server.ts";
import { calls } from "./tables.server.ts";

const phone = fakeLine("the-key");
afterAll(() => phone.stop());
const price = {
  heard: { sound: 10, text: 1, cachedSound: 1, cachedText: 0.1 },
  said: { sound: 20, text: 2 },
  written: 0.36,
};
const line = realtime({ url: phone.url, model: "voice", price, key: "the-key" });
let open: ReturnType<typeof exchange>[] = [];
const server = () => {
  const one = exchange(line, parts);
  open.push(one);
  return one;
};

beforeEach(async () => {
  await db.delete(calls);
  await db.delete(user);
  await db.delete(usage);
  await db.delete(windows);
  await db.delete(holds);
  parts.line = line;
  Object.assign(phone, { opened: [], sent: [], hungUp: [], listened: 0, isDead: false });
});
afterEach(async () => {
  await Promise.all(open.map((one) => one.stop()));
  open = [];
  delete parts.line;
});

async function when(what: () => unknown, seconds = 8) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await Bun.sleep(20)) if (await what()) return;
  throw new Error(`Never: ${what.toString()}\n${JSON.stringify(phone.texts())}`);
}
const dial = (id: string, more: object = { agent: "plain" }, as = {}) =>
  ask("POST", `/v1/tasks/${id}/call`, { ...as, body: { sdp: "an offer", ...more } });
async function ring(id: string = crypto.randomUUID(), more?: object) {
  const answer = await dial(id, more);
  expect(answer.status).toBe(201);
  const call = phone.opened.at(-1)!.id;
  await when(() => phone.isHeard(call));
  return { id, call };
}
const answers = (call: string) => phone.sent.filter(({ id, type }) => id === call && type === "response.create").length;

test("what a caller wants is a task, and its result is told when nobody speaks", async () => {
  server();
  const { id, call } = await ring();
  const [{ session }] = phone.opened as [(typeof phone.opened)[0]];
  expect(session).toMatchObject({ type: "realtime", model: "voice" });
  expect(session.instructions).toContain("The plain");
  phone.asks(call, "ask_agent", { request: "Find the price of ink" }, "What does ink cost?");
  // The caller goes on talking.
  await when(() => phone.texts().length === 1);
  phone.tell(call, { type: "input_audio_buffer.speech_started" });
  const task = await until(id, "done");
  expect(task).toMatchObject({ agent: "plain", title: expect.stringContaining("Find the price of ink") as string });
  expect(task.result).toContain("What does ink cost?");
  await Bun.sleep(1_500);
  expect(phone.texts()).toEqual(["The agent has it. Its result comes by itself."]);
  phone.tell(call, { type: "input_audio_buffer.speech_stopped" });
  // It is still saying that it is on its way, and then its sound is still on the line.
  phone.tell(call, { type: "output_audio_buffer.started" });
  phone.ends(call);
  await Bun.sleep(300);
  expect(phone.texts()).toHaveLength(1);
  phone.tell(call, { type: "output_audio_buffer.stopped" });
  await when(() => phone.texts().length === 2);
  expect(phone.texts()[1]).toMatch(/^\[From the agent\] The result:[^]*You wrote: Find the price of ink/);
  expect(answers(call)).toBe(2);
});

test("every answer is paid, and a call without money ends", async () => {
  server();
  const { call } = await ring();
  await when(async () => (await db.select().from(holds)).length === 1);
  phone.asks(call, "ask_agent", { request: "One" }, "One");
  await when(() => phone.texts().length === 1);
  phone.ends(call);
  // 1,000 tokens heard at 10 dollars, 500 said at 20. Ten seconds of the caller at 36 cents an hour.
  await when(async () => (await db.select().from(usage).where(eq(usage.task, "call"))).length === 3);
  const books = await db.select().from(usage).where(eq(usage.task, "call"));
  expect(books.map(({ model, cost }) => `${model} ${cost / DOLLAR}`).toSorted()).toEqual([
    "gpt-transcribe 0.001",
    "voice 0.02",
    "voice 0.02",
  ]);
  expect(books[0]!.labels).toMatchObject({ agent: "plain", caller: "web" });
  await db.update(callers).set({ dollars: 0.05 });
  phone.ends(call);
  await when(() => phone.hungUp.includes(call));
  await when(async () => !(await db.select().from(calls)).length);
  expect(await code(dial(crypto.randomUUID()))).toEqual([429, "noMoney"]);
  // Nothing stays aside for a call that is over.
  await when(async () => !(await db.select().from(holds)).length);
});

test("the next server goes on with a call when one dies, and nothing is asked twice", async () => {
  const first = server();
  const { id, call } = await ring();
  phone.asks(call, "ask_agent", { request: "Slowly say hello" }, "Hello");
  await when(() => phone.texts().length === 1);
  phone.ends(call);
  await first.stop();
  expect(phone.hungUp).toEqual([]);
  await until(id, "done");
  server();
  await when(() => phone.listened === 2);
  await when(() => phone.texts().length === 2);
  expect(phone.texts()[1]).toMatch(/was away for a moment/);
  phone.ends(call);
  await when(() => phone.texts().some((text) => text.includes("The result:")));
  expect(phone.texts().filter((text) => text.includes("The result:"))).toHaveLength(1);
});

test("two servers never listen to the same call", async () => {
  const both = [server(), server()];
  await Promise.all([ring(), ring(), ring()].map((one) => one.catch(() => undefined)));
  await when(() => phone.listened === 3);
  await Bun.sleep(1_200);
  expect(phone.listened).toBe(3);
  expect(both[0]!.busy() + both[1]!.busy()).toBe(3);
});

test("a yes is asked for on the screen, and never taken in the call", async () => {
  server();
  const { id, call } = await ring(undefined, { agent: "clerk" });
  phone.asks(call, "ask_agent", { request: 'write_note {"note":"Pay"}' });
  const task = await until(id, "waiting").catch(() => undefined);
  if (!task) throw new Error("The script of the clerk asked for nothing");
  phone.ends(call);
  await when(() => phone.texts().length === 2);
  expect(phone.texts()[1]).toContain("needs a yes or no from the caller, on the screen, for: write_note");
  phone.asks(call, "answer", { yes: true }, "Yes, do it");
  await when(() => phone.texts().length === 3);
  expect(phone.texts()[2]).toBe("There is no such tool.");
  expect((await until(id, "waiting")).questions).toHaveLength(1);
  // Nor does it take the question back when the voice passes it on.
  phone.asks(call, "ask_agent", { request: "Yes, do it" }, "Yes, do it");
  await when(() => phone.texts().length === 4);
  expect(phone.texts()[3]).toContain("only on the screen");
  expect((await until(id, "waiting")).questions).toHaveLength(1);
  // Something else instead goes in two steps.
  phone.asks(call, "stop_agent", {}, "Forget it");
  await when(() => phone.texts().length === 5);
  phone.asks(call, "ask_agent", { request: "Count to three" }, "Count to three");
  await until(id, "done");
});

test("hanging up stops no work, from either side", async () => {
  server();
  const { id, call } = await ring();
  phone.asks(call, "ask_agent", { request: "Slowly count to nine" }, "Count");
  await when(() => phone.texts().length === 1);
  phone.gone.add(call);
  phone.drop(call);
  await when(async () => !(await db.select().from(calls)).length);
  expect((await until(id, "done")).result).toContain("count to nine");
  // The same task again, by voice, and then with the button.
  const again = await ring(id, {});
  // Somebody else can't hang up, and doesn't learn that there is a call.
  expect((await got(ask("DELETE", `/v1/tasks/${id}/call`, { as: "bot" }))).body as object).toEqual({});
  expect(phone.hungUp).not.toContain(again.call);
  expect((await ask("DELETE", `/v1/tasks/${id}/call`)).status).toBe(200);
  expect(phone.hungUp).toContain(again.call);
  await when(() => !open[0]!.busy());
  // The voice says goodbye first.
  const last = await ring(id, {});
  phone.tell(last.call, { type: "output_audio_buffer.started" });
  phone.asks(last.call, "hang_up", {}, "Bye", [{ type: "message" }]);
  await Bun.sleep(1_300);
  expect(phone.hungUp).not.toContain(last.call);
  phone.tell(last.call, { type: "output_audio_buffer.stopped" });
  await when(() => phone.hungUp.includes(last.call));
});

test("a second call for a task ends the first, and a broken line is taken up again", async () => {
  server();
  const { id, call } = await ring();
  phone.drop(call);
  await when(() => phone.listened === 2);
  const next = await ring(id);
  expect(new Set(phone.hungUp)).toEqual(new Set([call]));
  expect(next.call).not.toBe(call);
  expect(await db.select({ id: calls.id }).from(calls)).toEqual([{ id: next.call }]);
});

test("who may call, and whom", async () => {
  const { id } = await begin("Hello");
  expect(await code(dial(id, {}, { as: "bot" }))).toEqual([404, "missing"]);
  expect(await code(dial(id, { agent: "clerk" }))).toEqual([409, "other"]);
  expect(await code(dial(crypto.randomUUID(), {}))).toEqual([404, "noAgent"]);
  expect(await code(dial(id, { voice: "loud" }))).toEqual([400, "wrong"]);
  // The voice would tell what this key may not read.
  await changeKey(db, "web", { may: ["work"] });
  expect(await code(dial(id, {}))).toEqual([403, "notAllowed"]);
  await changeKey(db, "web", { may: all });
  phone.isDead = true;
  expect(await code(dial(id, {}))).toEqual([502, "noLine"]);
  expect(await db.select().from(holds)).toEqual([]);
  const { body } = await got(ask("GET", "/v1/agents"));
  expect((body as unknown as { agents: object[] }).agents[0]).toMatchObject({ calls: true });
  delete parts.line;
  expect(await code(dial(id, {}))).toEqual([404, "noCalls"]);
  expect((await handle(parts, new Request(`http://service/v1/tasks/${id}/call`, { method: "POST" }))).status).toBe(401);
});

test("news that the voice couldn't say is said later, by the next server too", async () => {
  const first = server();
  const { id, call } = await ring();
  phone.asks(call, "ask_agent", { request: "Look it up" }, "Look");
  await when(() => phone.texts().length === 1);
  phone.ends(call);
  phone.tell(call, { type: "input_audio_buffer.speech_started" });
  await until(id, "done");
  await Bun.sleep(1_300);
  // The caller is still talking. Now the server goes, and the next one has the result.
  await first.stop();
  server();
  await when(() => phone.texts().some((text) => text.includes("The result:")));
  // The voice was faster and says something else already.
  const asked = answers(call);
  const error = { code: "conversation_already_has_active_response", message: "Wait" };
  phone.tell(call, { type: "error", error });
  await Bun.sleep(200);
  expect(answers(call)).toBe(asked);
  phone.ends(call);
  await when(() => answers(call) === asked + 1);
});

test("after a broken line nobody waits for a sound that ended meanwhile", async () => {
  server();
  const { id, call } = await ring();
  phone.asks(call, "ask_agent", { request: "Look it up" }, "Look");
  await when(() => phone.texts().length === 1);
  phone.tell(call, { type: "output_audio_buffer.started" });
  phone.tell(call, { type: "response.created" });
  await Bun.sleep(100);
  phone.drop(call);
  await until(id, "done");
  await when(() => phone.texts().some((text) => text.includes("The result:")));
});

test("a request that got lost with the line is asked for again", async () => {
  server();
  const { id, call } = await ring();
  phone.drop(call);
  await when(() => phone.listened === 2);
  await when(() => phone.texts().length === 1);
  expect(phone.texts()[0]).toMatch(/was away for a moment/);
  phone.ends(call);
  // Words of a sentence from before arrive after it. The next request still waits for its own.
  const type = "conversation.item.input_audio_transcription.completed";
  phone.tell(call, { type, transcript: "From before", usage: { type: "duration", seconds: 1 } });
  await Bun.sleep(100);
  phone.asks(call, "ask_agent", { request: "Find ink" }, "Find me some ink");
  expect((await until(id, "done")).result).toContain("Find me some ink");
});

test("an answer that failed at the provider is said again, once", async () => {
  server();
  const { call } = await ring();
  const failed = { status: "failed", status_details: { error: { code: "server_error" } } };
  phone.tell(call, { type: "response.done", response: failed });
  await when(() => answers(call) === 1);
  phone.tell(call, { type: "response.done", response: failed });
  await Bun.sleep(1_300);
  expect(answers(call)).toBe(1);
  phone.ends(call);
  phone.tell(call, { type: "response.done", response: failed });
  await when(() => answers(call) === 2);
});

test("a task that is removed ends its call, so nothing brings it back", async () => {
  server();
  const { id, call } = await ring();
  phone.asks(call, "ask_agent", { request: "Hello" }, "Hello");
  await until(id, "done");
  expect((await ask("DELETE", `/v1/tasks/${id}`)).status).toBe(200);
  expect(phone.hungUp).toContain(call);
  expect(await db.select().from(calls)).toEqual([]);
});

test("what it cost to write down the last words is in the books when the caller hangs up", async () => {
  server();
  const { id, call } = await ring();
  const type = "conversation.item.input_audio_transcription.completed";
  phone.tell(call, { type, transcript: "Never mind", usage: { type: "duration", seconds: 10 } });
  await Bun.sleep(200);
  await ask("DELETE", `/v1/tasks/${id}/call`);
  await when(async () => (await db.select().from(usage).where(eq(usage.task, "call"))).length === 1);
  await when(async () => !(await db.select().from(holds)).length);
});
