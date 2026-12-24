import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { talk } from "./talk.server.ts";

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
