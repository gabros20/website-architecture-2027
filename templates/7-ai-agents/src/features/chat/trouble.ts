import { setTimeout as sleep } from "node:timers/promises";
import { APICallError } from "ai";

/**
 * What a call of the model that went wrong means for the next one:
 * - `again`: the provider is busy, or the connection broke. The same request can go right in a moment.
 * - `tooLong`: it has to be shorter first.
 * - `refused`: the provider won't answer exactly this. Asking again doesn't help.
 * - `down`: a wrong key, or an account without money. Somebody has to look after it.
 */
export type Trouble = "again" | "tooLong" | "refused" | "down";

/** The model sent nothing for so long that nobody can be there any more. */
export class Silent extends Error {}
/** It ended without a word and without a call of a tool. */
export class Empty extends Error {}

const LONG = /too long|too large|context.{0,20}(length|window|size|limit)|(maximum|too many).{0,20}tokens/i;
const MONEY = /insufficient_quota|billing|credit balance|spending limit/i;

export function troubleOf(error: unknown): Trouble {
  // Without a number from the provider the connection broke, or the answer did.
  if (!APICallError.isInstance(error)) return "again";
  const { statusCode: status = 0, isRetryable, message, responseBody = "" } = error;
  const said = `${message} ${responseBody}`;
  if ([400, 413, 422].includes(status)) return LONG.test(said) ? "tooLong" : MONEY.test(said) ? "down" : "refused";
  return isRetryable && !MONEY.test(said) ? "again" : "down";
}

/** The same for the books of whoever runs this, in a word: the number that the provider answered with, or what happened.
 * Never its sentence, because that can have words of the person in it. */
export function whyOf(error: unknown) {
  if (APICallError.isInstance(error)) return error.statusCode ? `provider ${error.statusCode}` : "no connection";
  return error instanceof Silent ? "silent" : error instanceof Empty ? "empty" : "broken";
}

/** The longest that a provider may let us wait. One that names more has no room for us today. */
const LONGEST = 120;

/** Seconds until the next try, or nothing when it is not worth it. The provider knows best, and otherwise it is twice
 * as long each time. Not exactly, or everybody who was sent away comes back at the same moment. */
export function waitBefore(error: unknown, tries: number, most: number) {
  // Each of these took minutes already, so it gets one more chance.
  if (tries >= most || (error instanceof Silent && tries)) return undefined;
  // Nobody was busy, so there is nothing to wait for. But it was paid for.
  if (error instanceof Empty) return tries < 3 ? 0 : undefined;
  const headers = (APICallError.isInstance(error) && error.responseHeaders) || {};
  const [ms, after] = [Number(headers["retry-after-ms"] || NaN), headers["retry-after"] ?? ""];
  const named = ms / 1000 || Number(after || NaN) || (Date.parse(after) - Date.now()) / 1000;
  if (named > LONGEST) return undefined;
  return named > 0 ? named : 2 ** (tries + 1) * (0.75 + Math.random() / 2);
}

/** Waits, and looks now and then whether it still has to. */
export async function rest(seconds: number, goOn: () => boolean) {
  const end = Date.now() + seconds * 1000;
  for (let left = seconds * 1000; left > 0 && goOn(); left = end - Date.now()) await sleep(Math.min(left, 200));
}
