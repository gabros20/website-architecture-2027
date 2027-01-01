import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "./tables.server.ts";
import { listen, talk } from "./talk.server.ts";

let [db, server]: [Db, Bun.Server<undefined>] = [undefined!, undefined!];
const got: string[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      got.push(await request.text());
      return new Response("{}");
    },
  });
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT = server.url.origin;
});
afterAll(async () => {
  delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  await server.stop(true);
});

test("an answer goes to the service for traces when it is over, with its tools and without its words", async () => {
  const question = { id: crypto.randomUUID(), threadId: crypto.randomUUID(), text: "vermilion ink?" };
  const request = new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify(question) });
  let working: Promise<unknown> = Promise.resolve();
  Object.assign(request, { waitUntil: (work: Promise<unknown>) => (working = work) });
  const heard = await (await talk(db, "ada", request)).text();
  expect(heard).toContain("vermilion");
  await working;
  expect(got).toHaveLength(1);
  expect(got[0]).toContain(question.id.replaceAll("-", ""));
  expect(got[0]).toContain("invoke_agent");
  expect(got[0]).toContain("chat scripted");
  expect(got[0]).toContain("execute_tool search_files");
  expect(got[0]).toContain("gen_ai.usage.output_tokens");
  expect(got[0]).not.toContain("vermilion");
});

const from = (run: string) => new Request(`http://localhost/api/chat?run=${run}`);
test("only an answer that is there, and only one's own, can be listened to", async () => {
  const question = { id: crypto.randomUUID(), threadId: crypto.randomUUID(), text: "vermilion ink?" };
  // Before the question has arrived, an empty answer would look like a broken connection, and the page would try for ever.
  expect((await listen(db, "ada", from(question.id))).status).toBe(404);
  expect((await listen(db, "ada", from("nothing"))).status).toBe(404);
  const ask = () =>
    talk(db, "ada", new Request("http://localhost", { method: "POST", body: JSON.stringify(question) }));
  await (await ask()).text();
  expect(await (await listen(db, "ada", from(question.id))).text()).toContain("vermilion");
  expect((await listen(db, "ben", from(question.id))).status).toBe(404);
  // The same question again is the same answer.
  expect(await (await ask()).text()).toContain("vermilion");
  expect(await db.$count(runs)).toBe(2);
});
