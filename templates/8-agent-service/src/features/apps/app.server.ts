import { z } from "../../lib/zod.ts";
import { env } from "../../server/env.server.ts";
import { outside, Refused } from "../../server/outside.server.ts";

/** What an app says about itself at /api/ops. The recipe "ops" of the full-stack templates answers like this. */
const State = z.object({
  /** Nothing is late, nothing was given up, and nothing is `wrong`. */
  ok: z.boolean(),
  now: z.string(),
  started: z.string(),
  jobs: z.array(
    z.object({
      kind: z.string(),
      error: z.nullable(z.string()),
      count: z.number(),
      /** The most that one of them was tried. */
      tries: z.optional(z.number()),
      since: z.string(),
    }),
  ),
  /** Errors in its code, counted by kind. They have been told already, but they may be the cause. */
  faults: z.prefault(
    z.array(
      z.object({ what: z.string(), place: z.string(), count: z.number(), firstAt: z.string(), lastAt: z.string() }),
    ),
    [],
  ),
  /** What must never be and is, though nothing failed. Without a count, the app couldn't find out. */
  wrong: z.prefault(
    z.array(z.object({ name: z.string(), about: z.string(), count: z.nullable(z.number()), since: z.string() })),
    [],
  ),
  /** Names of settings that have no value. */
  unset: z.array(z.string()),
  /** What may be done there without asking a person. */
  repairs: z.array(z.object({ name: z.string(), about: z.string() })),
});
export type State = z.output<typeof State>;

/** The apps of OPS_KEYS, by the host of their address. */
export const apps = () => new Map(env().OPS_KEYS.map(({ origin, key }) => [new URL(origin).host, { origin, key }]));

export type App = ReturnType<typeof appOf>;

export class NotYours extends Refused {}

/** One of these apps. Whoever calls only says its name, so nobody can send a key to an address of their choice. And it
 * has to be one that the caller's key is meant for: `mine` comes from `callers`, null is every one. */
export function appOf(host: string, mine: string[] | null) {
  if (mine && !mine.includes(host)) throw new NotYours(`This key is not for the app ${host}`);
  const app = apps().get(host);
  if (!app) throw new Refused(`There is no app ${host} in OPS_KEYS`);
  const call = async (signal: AbortSignal, body?: object) => {
    const answer = await outside(new URL("/api/ops", app.origin), {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${app.key}`, ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
      only: app.origin,
      most: 100_000,
      signal,
    });
    if (!answer.ok) {
      await answer.body?.cancel();
      throw new Error(`${host} answered ${answer.status}`);
    }
    return answer.json() as Promise<unknown>;
  };
  return {
    look: async (signal: AbortSignal) => State.parse(await call(signal)),
    repair: async (name: string, signal: AbortSignal) =>
      z.object({ said: z.string() }).parse(await call(signal, { repair: name })).said,
  };
}
