import type { Db } from "../../server/db.server.ts";
import { costOf, tokensIn } from "../usage/cost.ts";
import { record, settle } from "../usage/store.server.ts";
import type { callModel } from "./call.server.ts";
import type { Model } from "./model.ts";

interface For {
  userId: string;
  /** The run that pays for it. */
  about: string;
  model: Model;
  /** How many tokens the request has, guessed on the safe side. */
  size: number;
}

/** Writes down what a call cost, and ends its hold. A call that broke off is paid for too. One that nobody answered is
 * free, and its row says that it failed. */
export async function bill(
  tx: Db,
  hold: string,
  call: Awaited<ReturnType<typeof callModel>>,
  { userId, about, model, size }: For,
) {
  const guess = { fresh: size, cached: 0, written: 0, output: tokensIn(call.text) };
  const tokens = call.reached ? (call.tokens ?? guess) : { fresh: 0, cached: 0, written: 0, output: 0 };
  const cost = call.reached ? (call.cost ?? costOf(tokens, model.price)) : 0;
  await settle(tx, hold, cost);
  const { startedAt, first, failed } = call;
  const reported = call.cost !== undefined;
  // Somebody pressed stop before the first word: nothing happened.
  if (call.reached || failed)
    await record(tx, { userId, about, model: model.id, ...tokens, cost, reported, startedAt, first, failed });
}
