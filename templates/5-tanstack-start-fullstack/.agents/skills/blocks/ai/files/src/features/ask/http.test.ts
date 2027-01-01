import { beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { give, left } from "../access/store.server.ts";
import { credits } from "../access/tables.server.ts";
import { answerQuestion, type Ask } from "./http.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(credits);
  await give(db, "stripe:cs_1", "user:ada", { credits: { answer: 1 } });
});

const send = (ask: Ask, userId: string | null = "ada", body = '{"question":"Why?"}') =>
  answerQuestion(new Request("https://site.example/api/ask", { method: "POST", body }), { db, userId, ask });

/** Fails before it even starts. */
const broken: Ask = () => {
  throw new Error("no key");
};
const down: Ask = () => ({ [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("503")) }) });

// oxlint-disable-next-line require-yield
async function* silent() {
  await Bun.sleep(1);
}

async function* because() {
  yield "Because ";
  await Bun.sleep(1);
  yield "of ink.";
}

test("the answer comes in pieces and costs one credit", async () => {
  expect(await (await send(because)).text()).toBe("Because of ink.");
  expect((await send(because)).status).toBe(402);
});

test("a model that is down costs nothing", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  for (const ask of [down, broken, silent]) {
    expect((await send(ask)).status).toBe(502);
    expect(await left(db, "user:ada", "answer")).toBe(1);
  }
  quiet.mockRestore();
});

test("whoever leaves before the first word has used their credit", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const gone = new AbortController();
  const ask: Ask = async function* (_, signal) {
    gone.abort();
    await Bun.sleep(1);
    signal.throwIfAborted();
    yield "Too late";
  };
  const request = new Request("https://site.example/api/ask", {
    method: "POST",
    body: '{"question":"Why?"}',
    signal: gone.signal,
  });
  expect((await answerQuestion(request, { db, userId: "ada", ask })).status).toBe(502);
  expect(await left(db, "user:ada", "answer")).toBe(0);
  quiet.mockRestore();
});

test("without an account or a question the model is never asked", async () => {
  const never = mock(because);
  expect((await send(never, null)).status).toBe(401);
  for (const body of ["", "null", '{"question":" "}']) expect((await send(never, "ada", body)).status).toBe(422);
  expect(never).not.toHaveBeenCalled();
});

test("when the visitor leaves, the model stops", async () => {
  let stopped = false;
  const endless: Ask = async function* () {
    try {
      for (;;) {
        yield "more ";
        await Bun.sleep(1);
      }
    } finally {
      stopped = true;
    }
  };
  const reader = (await send(endless)).body!.getReader();
  await reader.read();
  await reader.cancel();
  expect(stopped).toBe(true);
});
