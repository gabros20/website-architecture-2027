import { sendEvents } from "../../lib/sse.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { addPart, type Part } from "../chat/part.ts";
import { follow, readPieces } from "../chat/store.server.ts";
import { askFor, idFor, pageOf, reasons, type Start } from "./ask.server.ts";

// The assistant behind the screen of another app, over AG-UI. Our saved parts become the events of that protocol.

const Input = z.object({
  threadId: z.string().check(z.minLength(1), z.maxLength(200)),
  runId: z.string().check(z.minLength(1), z.maxLength(200)),
  // Only the newest question counts. The conversation before it is here, and nobody rewrites it from outside.
  messages: z.optional(
    z.array(
      z.looseObject({
        role: z.string(),
        content: z.optional(
          z.union([z.string(), z.array(z.looseObject({ type: z.string(), text: z.optional(z.string()) }))]),
        ),
      }),
    ),
  ),
  resume: z.optional(z.array(z.looseObject({ interruptId: z.string() }))),
});

/** What a question is called at the other side: the run, how many calls the app has seen by then, and the call. */
const QUESTION = /^([0-9a-f-]{36})\/(\d{1,4})\/./;

function questionIn(messages: z.infer<typeof Input>["messages"]) {
  const last = messages?.at(-1);
  if (last?.role !== "user" || !last.content) return "";
  if (typeof last.content === "string") return last.content.trim();
  if (last.content.some((part) => part.type !== "text")) throw new Refused("Only text");
  return last.content
    .map((part) => part.text ?? "")
    .join("\n\n")
    .trim();
}

/** The events of one answer. A part is known by its id, or by its place between the calls: when another server goes on,
 * the parts come again and in another order. `shown` calls were there before the person had to decide, with everything
 * that was said until then. */
export async function* eventsOf(answer: AsyncIterable<Part>, run: string, shown = 0) {
  const parts: Part[] = [];
  const sent = new Set<string>();
  const texts = new Map<string, string>();
  let open: { id: string; place: string } | undefined;
  let round = 0;
  const close = () => {
    const end = open ? [{ type: "TEXT_MESSAGE_END", messageId: open.id }] : [];
    open = undefined;
    return end;
  };
  for await (const part of answer) {
    addPart(parts, part);
    let [calls, words] = [0, 0];
    for (const now of parts) {
      if (now.type === "text") {
        const place = `${calls}-${words++}`;
        const said = texts.get(place) ?? "";
        if (calls < shown || now.text === said) continue;
        // Another server began this one again, with other words. That is a new message.
        const goesOn = open?.place === place && now.text.startsWith(said);
        if (!goesOn) {
          yield* close();
          open = { id: `${run}-${place}-${round++}`, place };
          yield { type: "TEXT_MESSAGE_START", messageId: open.id, role: "assistant" };
        }
        yield { type: "TEXT_MESSAGE_CONTENT", messageId: open!.id, delta: now.text.slice(goesOn ? said.length : 0) };
        texts.set(place, now.text);
      }
      if (now.type === "tool") {
        [calls, words] = [calls + 1, 0];
        if (calls <= shown || sent.has(now.id)) continue;
        sent.add(now.id);
        yield* close();
        yield { type: "TOOL_CALL_START", toolCallId: now.id, toolCallName: now.name };
        yield { type: "TOOL_CALL_ARGS", toolCallId: now.id, delta: JSON.stringify({ about: now.about }) };
        yield { type: "TOOL_CALL_END", toolCallId: now.id };
      }
      // What the tool found stays here: it can hold what only the assistant should see. The same one twice, before and
      // after a yes, has the same id, so the app counts it once.
      if (now.type === "result" && !sent.has(`${now.id}-result`)) {
        sent.add(`${now.id}-result`);
        yield* close();
        const content = now.ok ? "Done" : "Failed";
        yield { type: "TOOL_CALL_RESULT", messageId: `${now.id}-result`, toolCallId: now.id, content, role: "tool" };
      }
    }
  }
  yield* close();
  return parts;
}

const wrong = (message: string, status = 400) => Response.json({ error: message }, { status });

/** Answers one request of a screen: a new question, or whether the person has decided by now. */
export async function answerScreen(db: Db, userId: string, app: string, request: Request, start: Start) {
  const read = Input.safeParse(await request.json().catch(() => null));
  if (!read.success) return wrong("This is no request of AG-UI");
  const { threadId, runId, messages, resume } = read.data;
  // Made from the names of the app, so it only ever reaches conversations that it began for this person.
  const conversation = idFor(userId, app, "thread", threadId);
  let run = idFor(userId, app, "run", threadId, runId);
  let shown = 0;
  try {
    if (resume?.length) {
      const [, about = "", seen] = QUESTION.exec(resume[0]!.interruptId) ?? [];
      [run, shown] = [about, Number(seen)];
      const known = z.uuid().safeParse(run).success && (await readPieces(db, userId, run, 0));
      if (!known || known.threadId !== conversation) return wrong("There is no such question", 404);
    } else {
      const question = questionIn(messages);
      if (!question || question.length > 50_000) return wrong("The last message has to be a question of the person");
      await askFor(db, userId, run, conversation, question, start);
    }
  } catch (error) {
    if (error instanceof Refused) return wrong(error.message, 409);
    throw error;
  }

  return sendEvents(
    (async function* events() {
      yield { type: "RUN_STARTED", threadId, runId };
      const parts = yield* eventsOf(follow(db, userId, run), run, shown);
      const end = parts.at(-1);
      const status = end?.type === "end" ? end.status : "interrupted";
      const finished = (outcome: object) => ({ type: "RUN_FINISHED", threadId, runId, outcome });
      if (status === "done") yield finished({ type: "success" });
      else if (status === "stopped") yield finished({ type: "cancelled" });
      else if (status === "waiting") {
        // The app can show the question. The answer comes from the person, on our page.
        const calls = parts.filter((part) => part.type === "tool").length;
        const interrupts = parts.flatMap((part) =>
          part.type === "ask"
            ? [
                {
                  id: `${run}/${calls}/${part.id}`,
                  reason: "tool_call",
                  message: `${reasons.waiting} ${pageOf(conversation)}`,
                  toolCallId: part.id,
                },
              ]
            : [],
        );
        yield finished({ type: "interrupt", interrupts });
      } else yield { type: "RUN_ERROR", code: status, message: reasons[status] ?? "It broke off" };
    })(),
  );
}
