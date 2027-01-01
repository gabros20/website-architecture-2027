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
    await spend(db, { id, owner: `user:${userId}`, kind: "answer" }, null);
  } catch (error) {
    if (error instanceof Expected) return no(402, error.code);
    throw error;
  }

  try {
    const words = ask(input.data.question, request.signal)[Symbol.asyncIterator]();
    const first = await words.next();
    if (first.done) throw new Error("The model said nothing");
    const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" };
    return new Response(streamed(from(first, words)), { headers });
  } catch (error) {
    console.error(error);
    // Whoever leaves before the first word has asked all the same, and the provider wants its money.
    if (!request.signal.aborted) await giveBack(db, id);
    return no(502, "failed");
  }
}
