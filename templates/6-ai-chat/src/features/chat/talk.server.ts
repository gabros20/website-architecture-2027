import { channel, sendEvents } from "../../lib/sse.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { findModel, models } from "../../server/models.server.ts";
import type { Problem } from "../../words/index.ts";
import { namesOf } from "../files/store.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { limitsOf } from "../usage/limits.ts";
import { sendTrace, type Traced } from "../usage/trace.server.ts";
import { en } from "../../words/en.ts";
import { answer, type Work } from "./answer.server.ts";
import { instructions } from "./instructions.ts";
import { lookBack, tidy } from "./notes.server.ts";
import { isZone } from "./now.ts";
import type { Part } from "./part.ts";
import { ask, follow, hasAnswer } from "./store.server.ts";
import { tool } from "./tool.server.ts";

const Question = z.object({
  id: z.uuid(),
  threadId: z.uuid(),
  text: z.string().check(z.trim(), z.minLength(1), z.maxLength(50_000)),
  model: z.optional(z.string()),
  /** Where the person is. The answer to "what is tomorrow" depends on it. */
  zone: z.optional(z.string().check(z.maxLength(100), z.refine(isZone))),
  files: z.optional(z.array(z.uuid()).check(z.maxLength(20))),
});

const problem = (code: Problem, status: number) => Response.json({ code }, { status });

/** GET ?run=…: sends an answer from its beginning, after a reload, a lost connection, or on another device. */
export async function listen(db: Db, userId: string, request: Request) {
  const run = z.uuid().safeParse(new URL(request.url).searchParams.get("run"));
  const isThere = run.success && (await hasAnswer(db, userId, run.data));
  return isThere ? sendEvents(follow(db, userId, run.data)) : problem("noConversation", 404);
}

/** POST: takes a question and sends the answer while it is made. Request in, response out: works in any framework. */
export async function talk(db: Db, userId: string, request: Request) {
  const body = Question.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem("question", 400);
  const { model = models()[0]!.id, files = [], zone = "UTC", ...question } = body.data;
  const asked = await ask(db, userId, {
    ...question,
    zone,
    files: await namesOf(db, userId, files),
    model: findModel(model).id,
    instructions,
  });
  if (asked === "missing") return problem("noConversation", 404);
  if (asked === "busy") return problem("stillAnswering", 409);
  // The same question again, after a lost connection: show the answer that is already being made.
  if (asked.again) return sendEvents(follow(db, userId, asked.run.id));

  const { run, thread } = asked;
  const parts = channel<Part>();
  const work = finish({
    db,
    run,
    model: findModel(thread.model),
    tools: { ...fileTools, look_back: tool(lookBack) },
    limits: await limitsOf(db, userId),
    // Who listens is free at the end of the answer. The work goes on for a moment when the conversation gets long.
    onPart: (part) => {
      parts.push(part);
      if (part.type === "end") parts.close();
    },
  }).finally(() => parts.close());
  // Vercel stops a function when its visitor leaves, unless it is told to wait.
  (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(work);
  return sendEvents(parts);
}

/** The answer, then notes for the next question when the conversation gets long. Never fails: our log says what went wrong. */
async function finish(work: Work & { run: { createdAt: Date } }) {
  try {
    const { db, run, model, limits } = work;
    const tools: Traced["tools"] = [];
    const status = await answer({ ...work, onTool: (done) => tools.push(done) });
    const endedAt = new Date();
    if (status === "done") await tidy(db, { ...run, about: run.id, model, limits });
    await sendTrace(db, {
      run: { ...run, status, endedAt },
      tools,
      isTool: (name) => Object.hasOwn(en.chat.tools, name),
    });
  } catch (error) {
    console.error(error);
  }
}
