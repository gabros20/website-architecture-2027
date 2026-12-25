import type { Db } from "../../server/db.server.ts";
import { costOf, longestFor, mostOf, tokensIn } from "../usage/cost.ts";
import { holdInLine, record, settle, type Limit } from "../usage/store.server.ts";
import type { Labels } from "../usage/tables.server.ts";
import type { Called } from "./call.server.ts";
import type { Model } from "./model.ts";

interface For {
  userId: string;
  /** The run that pays for it. */
  about: string;
  labels?: Labels | undefined;
  model: Model;
  /** How many tokens the request has, guessed on the safe side. */
  size: number;
}

/** An answer shorter than this many tokens is rarely worth asking for. */
const SHORT = 4_000;
/** Enough to say what came out so far, when it is the last one. */
const LAST = 1_000;
/** What providers add to a request themselves, such as how to use tools. It costs too, and nobody here sees it. */
const ADDED = 1_000;

interface Wanted extends For {
  limits: Limit[];
  /** There is no other call after it. */
  last?: boolean;
  seconds?: number;
  goOn?: () => boolean;
}

/**
 * Puts money aside for one call. With little left, the model comes back with a lower limit for its answer: otherwise a
 * budget would end while most of it is still there. `less` says that this happened.
 */
export async function holdFor(db: Db, { userId, about, labels, limits, model, size, last, ...line }: Wanted) {
  const { price, output } = model;
  const asked = size + ADDED;
  const least = mostOf(asked, Math.min(last ? LAST : SHORT, output), price);
  const held = await holdInLine(db, userId, limits, mostOf(asked, output, price), {
    least,
    call: { model: model.id, about, labels },
    ...line,
  });
  if (!held.ok) return held;
  const longest = Math.min(output, longestFor(held.amount, asked, price));
  return { ok: true as const, id: held.id, model: { ...model, output: longest }, less: longest < output };
}

/** Writes down what a call cost, and ends its hold. A call that broke off is paid for too. One that nobody answered is
 * free, and its row says that it failed. */
export async function bill(tx: Db, hold: string, call: Called, { userId, about, labels, model, size }: For) {
  const guess = { fresh: size, cached: 0, written: 0, output: tokensIn(call.heard) };
  const tokens = call.reached ? (call.tokens ?? guess) : { fresh: 0, cached: 0, written: 0, output: 0 };
  const cost = call.reached ? (call.cost ?? costOf(tokens, model.price)) : 0;
  await settle(tx, hold, cost);
  const { startedAt, first, failed } = call;
  const reported = call.cost !== undefined;
  // Somebody pressed stop before the first word: nothing happened.
  if (call.reached || failed)
    await record(tx, {
      userId,
      about,
      labels,
      model: model.id,
      ...tokens,
      cost,
      reported,
      startedAt,
      first,
      failed,
    });
}
