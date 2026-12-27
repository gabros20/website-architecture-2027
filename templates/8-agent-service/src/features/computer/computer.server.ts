import { and, eq, inArray } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { boxOf, type Box } from "../../server/sandbox.server.ts";
import type { Model } from "../chat/model.ts";
import { runs } from "../chat/tables.server.ts";
import { tool, type Asker, type Tool } from "../chat/tool.server.ts";
import { operations } from "../runs/tables.server.ts";
import { lookAt } from "../sandbox/look.server.ts";
import { boxName } from "../sandbox/tools.server.ts";
import { HEIGHT, Step, WIDTH, type Hands } from "./step.ts";

interface How {
  boxes?: (name: string) => Box;
  /** The hosts that the computer may reach. Empty is none. */
  hosts?: () => string;
  eyes?: () => Model | undefined;
}
const hostsOf = () => env().COMPUTER_HOSTS;

function deskOf(threadId: string, { boxes = boxOf, hosts = hostsOf }: How) {
  const { desk } = boxes(boxName(threadId));
  if (!desk) throw new Refused("There is no computer here: it needs a runner of your own, see deploy/SANDBOX.md");
  const where = hosts();
  return {
    isOnline: !!where,
    ask: async (path: string, body?: unknown, signal?: AbortSignal) => {
      const answer = await desk(path, { hosts: where, ...(body !== undefined && { body }), ...(signal && { signal }) });
      if (!answer.ok && answer.status !== 404) throw new Error(`Computer: ${answer.status}`);
      return answer;
    },
  };
}

/** Whatever answers in there may be a program of a stranger. More than a picture or a page of words is no answer. */
const MOST = 4 * 1024 ** 2;
async function bytesOf(answer: Response) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of answer.body ?? []) {
    size += part.length;
    if (size > MOST) throw new Error("Computer: the answer is too long");
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts));
}
const Told = z.object({ text: z.string(), held: z.boolean() });

async function work(asker: Asker, steps: unknown[], how: How, whole = false) {
  const desk = deskOf(asker.threadId, how);
  // Without a way out nothing in there can buy or send anything.
  const answer = await desk.ask("work", { steps, whole, careful: desk.isOnline }, asker.signal);
  const { text, held } = Told.parse(JSON.parse(new TextDecoder().decode(await bytesOf(answer))));
  if (held)
    throw new Refused(`${text} A person is at the computer right now. Try again, it is theirs for a while.`.trim());
  return { text, desk };
}

export const computerTools = (how: How = {}): Record<string, Tool> => ({
  computer: tool({
    risk: "safe_write",
    gives: ["strangers"],
    sends: () => !!(how.hosts ?? hostsOf)(),
    seconds: 180,
    about: `Uses a computer of your own with a screen, a mouse and a keyboard, the way a person does: a web browser, an editor, files, a terminal, and whatever else is installed. Prefer another tool when one does the job. It is the same machine as that of run_command, with the same files.

Give the next steps that you are sure of in one call, up to 12. They stop at the first that doesn't work, and you get the new screen in words, so never ask for it separately. Things to use have a number that stays theirs: [12] button "Save". After the first time you only get what is new. Without steps you get everything again.

Steps: {"open": "https://…"} for a page, or a program such as "mousepad notes.txt". {"click": 12}, with "times": 2 for a double click. {"type": "words", "into": 12} replaces what stands in a field. {"key": "ctrl+s"}. {"scroll": 5}, below zero for up. {"drag": [12, 14]}. {"window": "title"} brings one to the front. {"wait": "words"} waits until they are on the screen. You only read what is on it: scroll for the rest of a page.

"ask" shows the picture to a model that sees and brings its answer: for what has no words, and to check how something looks. It names places as [x, y], which you can use instead of a number.`,
    input: z.object({
      steps: z.prefault(z.array(Step).check(z.maxLength(12)), []),
      ask: z.optional(z.string().check(z.minLength(1), z.maxLength(1_000))),
    }),
    run: async ({ steps, ask }, asker) => {
      const { text, desk } = await work(asker, steps, how);
      if (!ask) return text;
      const picture = await bytesOf(await desk.ask("picture", undefined, asker.signal));
      const question = `${ask}\n\nThis is a screen of ${WIDTH} × ${HEIGHT} dots. When you name something on it, say where its middle is, as [x, y] in dots from the top left.`;
      return `${text}\n\nThe picture: ${await lookAt(asker, picture, question, how.eyes)}`;
    },
  }),
  press: tool({
    risk: "confirm",
    gives: ["strangers"],
    sends: true,
    seconds: 180,
    about:
      "Presses a button on the computer that can hardly be taken back: to buy, send, publish, delete or agree. A person says yes first. `says` is what stands on it, `why` tells the person in one sentence what will happen, with the amount or the name of who gets it.",
    input: z.object({
      element: z.int().check(z.gte(1)),
      says: z.string().check(z.minLength(1), z.maxLength(400)),
      why: z.string().check(z.minLength(1), z.maxLength(600)),
    }),
    run: async ({ element, says }, asker) => (await work(asker, [{ click: element, says }], how)).text,
  }),
});

/** With a computer that reaches the outside, everything that runs on this machine does. */
export function onOneMachine(has: Record<string, Tool>, hosts = hostsOf): Record<string, Tool> {
  if (!has.computer || !has.run_command) return has;
  const { sends } = has.run_command;
  const before = typeof sends === "function" ? sends : () => sends === true;
  return { ...has, run_command: { ...has.run_command, sends: (input, said) => !!hosts() || before(input, said) } };
}

/** Whether this task has used a computer. Looking at one that nobody has would start it. */
async function hasUsed(db: Db, id: string) {
  const [row] = await db
    .select({ id: runs.id })
    .from(operations)
    .innerJoin(runs, eq(runs.id, operations.runId))
    .where(and(eq(runs.threadId, id), inArray(operations.tool, ["computer", "press"])))
    .limit(1);
  return !!row;
}

/** The picture for a person who watches. It waits up to 20 seconds for one that is newer than `after`. */
export async function pictureOf(db: Db, id: string, after: number, how: How = {}) {
  const nothing = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (!(await hasUsed(db, id))) return nothing;
  const answer = await deskOf(id, how).ask(`picture?after=${after}`);
  if (!answer.ok) return nothing;
  const version = Number(answer.headers.get("x-version"));
  return new Response(await bytesOf(answer), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Version": `${Number.isSafeInteger(version) ? version : 0}`,
      "X-Held": answer.headers.get("x-held") === "yes" ? "yes" : "no",
    },
  });
}

/** What a person does at it. The agent waits until they give it back, or haven't done anything for a minute. */
export async function handsOn(db: Db, id: string, hands: z.output<typeof Hands>, how: How = {}) {
  if (!(await hasUsed(db, id))) return false;
  await deskOf(id, how).ask("person", hands);
  return true;
}
