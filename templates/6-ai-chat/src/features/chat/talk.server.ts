import { channel, sendEvents } from "../../lib/sse.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { findModel, models } from "../../server/models.server.ts";
import type { Problem } from "../../words/index.ts";
import { namesOf } from "../files/store.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { limitsOf } from "../usage/limits.ts";
import { answer } from "./answer.server.ts";
import { instructionsFor } from "./instructions.ts";
import type { Part } from "./part.ts";
import { ask, follow } from "./store.server.ts";

const Question = z.object({
  id: z.uuid(),
  threadId: z.uuid(),
  text: z.string().check(z.trim(), z.minLength(1), z.maxLength(50_000)),
  model: z.optional(z.string()),
  files: z.optional(z.array(z.uuid()).check(z.maxLength(20))),
});

const problem = (code: Problem, status: number) => Response.json({ code }, { status });

/** POST: takes a question and sends the answer while it is made. Request in, response out: works in any framework. */
export async function talk(db: Db, userId: string, request: Request) {
  const body = Question.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem("question", 400);
  const { model = models()[0]!.id, files = [], ...question } = body.data;
  const asked = await ask(db, userId, {
    ...question,
    files: await namesOf(db, userId, files),
    model: findModel(model).id,
    instructions: instructionsFor(),
  });
  if (asked === "missing") return problem("noConversation", 404);
  if (asked === "busy") return problem("stillAnswering", 409);
  // The same question again, after a lost connection: show the answer that is already being made.
  if (asked.again) return sendEvents(follow(db, userId, asked.run.id));

  const { run, thread } = asked;
  const parts = channel<Part>();
  const work = answer({
    db,
    run,
    instructions: thread.instructions,
    model: findModel(thread.model),
    tools: fileTools,
    limits: limitsOf(userId),
    onPart: (part) => parts.push(part),
  })
    .catch((error: unknown) => console.error(error))
    .finally(() => parts.close());
  // Vercel stops a function when its visitor leaves, unless it is told to wait.
  (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(work);
  return sendEvents(parts);
}
