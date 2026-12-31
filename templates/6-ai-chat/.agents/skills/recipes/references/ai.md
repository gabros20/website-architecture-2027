# Answers from a model

Needs [limits.md](limits.md) and the credits of [access.md](access.md). The model is one function that gives text in pieces, so tests need no key and changing the provider touches one line.

- Every question costs you money. Check the person, the limit and the credits before you ask, and give the model a longest answer.
- Wait for the first piece before answering. A provider that is down then gives a real error, and the credit goes back.
- When the visitor leaves, `request.signal` stops the model. Pass it on.
- **What comes back is text of a stranger.** Show it as text. For Markdown use a component that builds elements, never `dangerouslySetInnerHTML`, and allow no pictures from other sites: their address can carry data away. The security policy already refuses them.
- **The model has the rights of the person who asks**, not yours. A tool it can call goes through the same `store.server.ts` with their id. Anything that sends, buys or deletes waits for a click.
- With the AI SDK, `ask` returns the `textStream` of `streamText({ model, prompt, abortSignal, maxOutputTokens })`. Read in its documentation how your version reports an error in the stream, and throw it.
- Longer than a minute? Write the answer into a row from a job ([jobs.md](jobs.md)), and let the page read the row.

## What is in it

| | |
| --- | --- |
| Brings along | [access](access.md), [limits](limits.md) |
| Pages | none |
| To call from your code | `answerQuestion` |
| Tests | `src/features/ask/http.test.ts` |

## Where it stops

- One question gets one answer. There is no conversation, nothing is saved, and the model has no tools.
- The box for the question and the function that calls the model are yours.
- Each question takes one credit of the kind `answer`, so somebody has to `give` them first.
- When the server stops in the middle, the answer is lost and its credit is used.
- For a chat with saved conversations and costs in dollars start from `6-ai-chat` instead.

## Build on it

- **Another provider** is another function of the type `Ask`. Nothing else knows it.
- **Free answers every month** are `give` from [access.md](access.md) with a source for each month.
- **A longer piece of work** is a job that writes its answer into a row, and the page reads the row.
- **Keep:** limit, credit, then model, in this order. The tests hold it.

## The code

```ts title="src/features/ask/http.server.ts"
import { Expected } from "../../lib/expected.ts";
import { streamed } from "../../lib/streamed.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { giveBack, spend } from "../access/store.server.ts";
import { allow } from "../limits/store.server.ts";

export const Question = z.object({ question: z.string().check(z.trim(), z.minLength(1), z.maxLength(4000)) });

/** The model: a question goes in, pieces of text come out. */
export type Ask = (question: string, signal: AbortSignal) => AsyncIterable<string>;

const no = (status: number, error: string) => Response.json({ error }, { status });

async function* from(first: IteratorResult<string>, rest: AsyncIterator<string>) {
  try {
    for (let part = first; !part.done; part = await rest.next()) yield part.value;
  } finally {
    await rest.return?.();
  }
}

/** Answers with text that grows. The codes are keys of `problems`, with 402 when the credits are used up. */
export async function answerQuestion(
  request: Request,
  { db, userId, ask }: { db: Db; userId: string | null; ask: Ask },
) {
  if (!userId) return no(401, "signInFirst");
  const input = Question.safeParse(await request.json().catch(() => null));
  if (!input.success) return no(422, "failed");
  if (!(await allow(db, `ask:${userId}`, { most: 20, seconds: 60 }))) return no(429, "tooMany");
  const id = crypto.randomUUID();
  try {
    await spend(db, id, `user:${userId}`, "answer", 1, null);
  } catch (error) {
    if (error instanceof Expected) return no(402, error.code);
    throw error;
  }

  try {
    const words = ask(input.data.question, request.signal)[Symbol.asyncIterator]();
    const first = await words.next();
    const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" };
    return new Response(streamed(from(first, words)), { headers });
  } catch (error) {
    console.error(error);
    await giveBack(db, id);
    return no(502, "failed");
  }
}
```

```ts title="src/lib/streamed.ts"
/** Sends text while it is still being made. It is made only as fast as the visitor takes it, and stops when they leave. */
export function streamed(parts: AsyncIterator<string>) {
  const bytes = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await parts.next();
      if (part.done) controller.close();
      else controller.enqueue(bytes.encode(part.value));
    },
    async cancel() {
      await parts.return?.();
    },
  });
}
```

```ts title="src/features/ask/http.test.ts"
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
  for (const ask of [down, broken]) {
    expect((await send(ask)).status).toBe(502);
    expect(await left(db, "user:ada", "answer")).toBe(1);
  }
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
```
