import type { ModelMessage, streamText } from "ai";
import type { Db } from "../../server/db.server.ts";
import { costOf, mostOf, tokensIn } from "../usage/cost.ts";
import { pay } from "../usage/pay.server.ts";
import type { Limit } from "../usage/store.server.ts";
import type { Labels, Task } from "../usage/tables.server.ts";
import { callModel } from "./call.server.ts";
import type { Model } from "./model.ts";
import { Empty, rest, waitBefore } from "./trouble.ts";

interface Once extends Pick<Parameters<typeof streamText>[0], "instructions" | "tools"> {
  messages: ModelMessage[];
  /** Whose limits it counts against. */
  userId: string;
  model: Model;
  /** Requests of the same name share what the provider keeps ready. */
  name: string;
  /** How many tokens the request has, guessed on the safe side. */
  size?: number;
  /** The run that pays for it. */
  about?: string;
  task?: Task;
  labels?: Labels | undefined;
  limits?: Limit[];
  signal?: AbortSignal | undefined;
}

/** So often it tries again when a provider is busy. */
const TRIES = 3;

/** One question to a model outside of a conversation, paid like every other call. Half an answer counts as none. */
export async function askOnce(db: Db, once: Once) {
  const { userId, model, name, about, task, labels, limits } = once;
  const { instructions, tools, messages, signal = AbortSignal.timeout(120_000) } = once;
  const { size = tokensIn(JSON.stringify([instructions, messages])) } = once;
  /** The provider found it too long, or the answer had no end. With a shorter request it can go right. */
  let shorter = false;
  const paid = await pay(
    db,
    userId,
    model.id,
    mostOf(size, model.output, model.price),
    async () => {
      const request = { instructions, tools, messages };
      const ask = () => callModel(model, name, request, { last: true, tell: () => {}, signal });
      let made = await ask();
      // What a provider refused was free. A try that broke off counts as if the request had been read.
      let [lost, tries] = [0, 0];
      for (; !made.reached; tries++) {
        if (made.doubt) lost += mostOf(size, 0, model.price);
        const wait = made.trouble === "again" ? waitBefore(made.error, tries, TRIES) : undefined;
        shorter = made.trouble === "tooLong";
        if (wait === undefined) {
          if (!lost) throw made.error;
          console.error(made.error);
          return { got: undefined, cost: lost, guessed: lost, failed: true };
        }
        await rest(wait, () => !signal.aborted);
        made = await ask();
      }
      shorter = made.cut;
      const tokens = made.tokens ?? { fresh: size, cached: 0, written: 0, output: tokensIn(made.heard) };
      const last = made.cost ?? costOf(tokens, model.price);
      const isKnown = made.tokens || made.cost !== undefined;
      // Postgres takes no zero in a text.
      const text = made.text.replaceAll("\0", "").trim();
      return {
        // Nothing can be an answer too, such as the words on an empty page. Whoever asked knows.
        got: (made.error && !(made.error instanceof Empty)) || made.cut ? undefined : text,
        cost: lost + last,
        guessed: isKnown ? lost : lost + last,
        tokens,
        reported: made.cost !== undefined && !lost,
        first: made.first,
        failed: made.failed,
      };
    },
    { ...(about && { about }), ...(task && { task }), labels, ...(limits && { limits }) },
  );
  if (!paid.ok) return { ...paid, shorter };
  return paid.got === undefined
    ? { ok: false as const, why: "modelDown" as const, shorter }
    : { ok: true as const, text: paid.got };
}

/** The first thing in braces in an answer. Models like to write a sentence around it. */
export function jsonIn(text: string): unknown {
  try {
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return undefined;
  }
}
