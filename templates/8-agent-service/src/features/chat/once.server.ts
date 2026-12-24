import type { ModelMessage, streamText } from "ai";
import type { Db } from "../../server/db.server.ts";
import { costOf, mostOf, tokensIn } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { pay } from "../usage/pay.server.ts";
import type { Limit } from "../usage/store.server.ts";
import type { Task } from "../usage/tables.server.ts";
import { callModel } from "./call.server.ts";
import type { Model } from "./model.ts";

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
  limits?: Limit[];
  signal?: AbortSignal | undefined;
}

/** One question to a model outside of a conversation, paid like every other call. Half an answer counts as none. */
export async function askOnce(db: Db, once: Once) {
  const { userId, model, name, about, task, limits = limitsOf(userId), signal = AbortSignal.timeout(120_000) } = once;
  const { instructions, tools, messages } = once;
  const { size = tokensIn(JSON.stringify([instructions, messages])) } = once;
  const paid = await pay(
    db,
    userId,
    model.id,
    mostOf(size, model.output, model.price),
    async () => {
      const request = { instructions, tools, messages };
      const made = await callModel(model, name, request, { last: true, tell: () => {}, signal });
      if (!made.reached) throw made.error;
      const tokens = made.tokens ?? { fresh: size, cached: 0, written: 0, output: tokensIn(made.text) };
      const cost = made.cost ?? costOf(tokens, model.price);
      // Postgres takes no zero in a text.
      const text = made.text.replaceAll("\0", "").trim();
      return {
        got: made.error ? undefined : text,
        cost,
        tokens,
        reported: made.cost !== undefined,
        first: made.first,
        failed: made.failed,
      };
    },
    { ...(about && { about }), ...(task && { task }), limits },
  );
  if (!paid.ok) return paid;
  return paid.got === undefined
    ? { ok: false as const, why: "modelDown" as const }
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
