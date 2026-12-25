import { afterAll, beforeAll, expect, test } from "bun:test";
import { begin, db, until } from "../../app.fake.ts";
import { env } from "../../server/env.server.ts";
import { sendTraces } from "./trace.server.ts";

interface Span {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  attributes: { key: string; value: { stringValue?: string } }[];
}
let got: string[] = [];
const server = Bun.serve({ port: 0, fetch: async (request) => (got.push(await request.text()), Response.json({})) });
beforeAll(() => void (env().OTEL_EXPORTER_OTLP_ENDPOINT = server.url.origin));
afterAll(async () => {
  delete env().OTEL_EXPORTER_OTLP_ENDPOINT;
  await server.stop(true);
});
const spansOf = (text: string) =>
  (JSON.parse(text) as { resourceSpans: [{ scopeSpans: [{ spans: Span[] }] }] }).resourceSpans[0].scopeSpans[0].spans;
const agentOf = (span: Span) => span.attributes.find(({ key }) => key === "gen_ai.agent.name")?.value.stringValue;

test("a task and its helpers are one trace, sent once, and nobody's words are in it", async () => {
  const { id } = await begin("Ask plain: one vermilion. Ask plain: two.", { agent: "lead" });
  await until(id, "done");
  await sendTraces(db);
  // An answer may still get notes.
  expect(got).toEqual([]);
  const soon = new Date(Date.now() + 120_000);
  await Promise.all([sendTraces(db, soon), sendTraces(db, soon)]);
  const all = got.map(spansOf);
  expect(all).toHaveLength(3);
  expect(new Set(all.flat().map((span) => span.traceId))).toEqual(new Set([id.replaceAll("-", "")]));
  const [lead] = all.filter(([root]) => !root!.parentSpanId);
  const helpers = all.filter(([root]) => root!.parentSpanId);
  expect(agentOf(lead![0]!)).toBe("lead");
  // Each helper stands below the call that asked for it.
  const calls = lead!.filter((span) => span.name === "execute_tool ask_agent").map((span) => span.spanId);
  expect(helpers.map(([root]) => root!.parentSpanId!).toSorted()).toEqual(calls.toSorted());
  expect(got.join("")).not.toContain("vermilion");
  got = [];
  await sendTraces(db, soon);
  expect(got).toEqual([]);
});
