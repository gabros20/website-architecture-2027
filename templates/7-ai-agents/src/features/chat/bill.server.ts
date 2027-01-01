import type { Db, Tx } from "../../server/db.server.ts";
import { costOf, longestFor, mostOf, tokensIn } from "../usage/cost.ts";
import { holdInLine, settle, type Limit } from "../usage/store.server.ts";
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
  /** So many tokens longer the next request may be, because tools give something back. There has to be room for it, or
   * the work would end with what a tool gave and without a word about it. */
  grows?: number;
  seconds?: number;
  goOn?: () => boolean;
}

/**
 * Puts money aside for one call. With little left, the model comes back with a lower limit for its answer: otherwise a
 * budget would end while most of it is still there. `less` says that this happened.
 */
export async function holdFor(
  db: Db,
  { userId, about, labels, limits, model, size, last, grows = 0, ...line }: Wanted,
) {
  const { price, output } = model;
  const asked = size + ADDED;
  const least = mostOf(asked + grows, Math.min(last ? LAST : SHORT, output), price);
  const held = await holdInLine(db, userId, limits, Math.max(least, mostOf(asked, output, price)), {
    least,
    call: { model: model.id, about, labels },
    ...line,
  });
  if (!held.ok) return held;
  const longest = Math.min(output, longestFor(held.amount, asked, price));
  return { ok: true as const, id: held.id, model: { ...model, output: longest }, less: longest < output };
}

/** Writes down what a call cost, and ends its hold. A call that broke off is paid for too, also before its first word when
 * the provider may have been at work. One that it refused is free, and its row says that it failed. */
export async function bill(tx: Tx, hold: string, call: Called, { userId, about, labels, model, size }: For) {
  const guess = { fresh: size, cached: 0, written: 0, output: tokensIn(call.heard) };
  const isPaid = call.reached || call.doubt;
  const tokens = isPaid ? (call.tokens ?? guess) : { fresh: 0, cached: 0, written: 0, output: 0 };
  const cost = isPaid ? (call.cost ?? costOf(tokens, model.price)) : 0;
  const { startedAt, first, failed } = call;
  const reported = call.cost !== undefined;
  const row = {
    userId,
    about,
    labels,
    model: model.id,
    ...tokens,
    cost,
    guessed: call.tokens || reported ? 0 : cost,
    reported,
    startedAt,
    first,
    failed,
  };
  // Neither of the two: somebody pressed stop before the request was on its way, and nothing happened.
  await settle(tx, hold, cost, isPaid || failed ? [row] : []);
}
