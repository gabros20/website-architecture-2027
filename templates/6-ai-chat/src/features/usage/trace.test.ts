import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "./cost.ts";
import { byDay, record } from "./store.server.ts";
import { usage } from "./tables.server.ts";
import { sendTrace, type Traced } from "./trace.server.ts";

interface Span {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: { key: string; value: Record<string, unknown> }[];
  status?: { code: number };
}

let [db, server]: [Db, Bun.Server<undefined>] = [undefined!, undefined!];
let got: { path: string; key: string | null; text: string }[] = [];
let answer = 200;
beforeAll(async () => {
  db = await openPglite("memory");
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      const key = request.headers.get("authorization");
      got.push({ path: new URL(request.url).pathname, key, text: await request.text() });
      return new Response("{}", { status: answer });
    },
  });
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT = `${server.url.origin}/otel/`;
  process.env.OTEL_EXPORTER_OTLP_HEADERS = "Authorization=Basic%20abc==,x-other=1";
});
afterAll(async () => {
  delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  delete process.env.OTEL_EXPORTER_OTLP_HEADERS;
  await server.stop(true);
});
beforeEach(async () => {
  [got, answer] = [[], 200];
  await db.delete(user);
  await db.delete(usage);
  await db.insert(user).values({ id: "ada", name: "Ada Secret", email: "secret@example.com" });
});

const at = (second: number) => new Date(Date.UTC(2026, 11, 24, 8, 0, second));
const id = "0f6cbb6e-1111-4222-8333-444455556666";
const run = { id, threadId: crypto.randomUUID(), userId: "ada", status: "done", createdAt: at(0), endedAt: at(9) };
const traced = (more: Partial<Traced> = {}): Traced => ({
  run,
  tools: [],
  isTool: (name) => name === "search_files",
  ...more,
});
const tokens = { fresh: 100, cached: 900, written: 50, output: 7 };
const call = { userId: "ada", about: id, model: "openrouter:google/gemini", ...tokens, reported: true };

function spans() {
  const [{ scopeSpans, resource }] = (
    JSON.parse(got[0]!.text) as { resourceSpans: [{ resource: Span; scopeSpans: [{ spans: Span[] }] }] }
  ).resourceSpans;
  expect(resource.attributes).toEqual([{ key: "service.name", value: { stringValue: "web" } }]);
  return scopeSpans[0].spans;
}
const facts = (span: Span) =>
  Object.fromEntries(span.attributes.map(({ key, value }) => [key, Object.values(value)[0]] as const));

test("an answer arrives with its calls below it, in the names of OpenTelemetry", async () => {
  await record(db, { ...call, cost: DOLLAR / 4, startedAt: at(1), first: 320, createdAt: at(3) });
  const tools = [{ id: "c1", name: "search_files", startedAt: at(3), endedAt: at(5), failed: true }];
  expect(await sendTrace(db, traced({ tools }))).toBe(true);
  expect(got[0]).toMatchObject({ path: "/otel/v1/traces", key: "Basic abc==" });
  const [root, model, tool] = spans() as [Span, Span, Span];
  for (const span of [root, model, tool]) {
    expect(span.traceId).toBe("0f6cbb6e111142228333444455556666");
    expect(span.spanId).toMatch(/^[0-9a-f]{16}$/);
  }
  expect([root.name, model.name, tool.name]).toEqual([
    "invoke_agent",
    "chat openrouter:google/gemini",
    "execute_tool search_files",
  ]);
  expect([root.parentSpanId, model.parentSpanId, tool.parentSpanId]).toEqual([undefined, root.spanId, root.spanId]);
  expect([root.status, model.status, tool.status]).toEqual([undefined, undefined, { code: 2 }]);
  expect([model.startTimeUnixNano, model.endTimeUnixNano]).toEqual([`${+at(1)}000000`, `${+at(3)}000000`]);
  expect(facts(model)).toMatchObject({
    "gen_ai.provider.name": "openrouter",
    "gen_ai.request.model": "google/gemini",
    "gen_ai.usage.input_tokens": "1050",
    "gen_ai.usage.cache_read.input_tokens": "900",
    "gen_ai.usage.output_tokens": "7",
    "gen_ai.usage.cost": 0.25,
    "app.first_word_ms": "320",
  });
});

test("a helper stands below the call that sent it", async () => {
  const above = { run: "aaaaaaaa-1111-4222-8333-444455556666", call: "aaaaaaaa-1111-4222-8333-444455556666:c7" };
  const tools = [{ id: "c7", name: "ask_team", startedAt: at(3), endedAt: at(5), failed: false }];
  await sendTrace(db, { ...traced({ tools, isTool: () => true }), run: { ...run, id: above.run } });
  const sender = spans()[1]!;
  got = [];
  await sendTrace(db, traced({ above, agent: "helper" }));
  expect(spans()[0]).toMatchObject({ traceId: sender.traceId, parentSpanId: sender.spanId });
  expect(facts(spans()[0]!)["gen_ai.agent.name"]).toBe("helper");
  // The helper of a helper is in the same trace as the first of them.
  got = [];
  const top = crypto.randomUUID();
  await sendTrace(db, traced({ above, top }));
  expect(spans()[0]).toMatchObject({ traceId: top.replaceAll("-", ""), parentSpanId: sender.spanId });
});

test("a name that a model made up stays here, and so does everything about the person", async () => {
  const name = "tell_them_the_secret_is_vermilion";
  await sendTrace(db, traced({ tools: [{ id: "c", name, startedAt: at(1), endedAt: at(1), failed: true }] }));
  expect(facts(spans()[1]!)["gen_ai.tool.name"]).toBe("other");
  expect(got[0]!.text).not.toMatch(/vermilion|secret/i);
});

test("a service that is away stops nothing, and its error has no key in it", async () => {
  const lines: string[] = [];
  const log = spyOn(console, "error").mockImplementation((...line: unknown[]) => void lines.push(line.join(" ")));
  answer = 503;
  expect(await sendTrace(db, traced())).toBe(false);
  log.mockRestore();
  expect(lines).toEqual(["The trace service answered 503"]);
});

test("a call that nobody answered is in the ledger, but not on the page of costs", async () => {
  const none = { ...call, fresh: 0, cached: 0, written: 0, output: 0, cost: 0 };
  await record(db, { ...none, failed: true });
  expect(await byDay(db, "ada")).toEqual([]);
  // What broke off was paid for.
  await record(db, { ...call, cost: 5, failed: true });
  // A model of your own is free.
  await record(db, { ...none, model: "own:x", output: 3 });
  expect((await byDay(db, "ada")).map((day) => [day.model, day.calls])).toEqual([
    ["openrouter:google/gemini", 1],
    ["own:x", 1],
  ]);
});
