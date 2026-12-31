import type { App } from "../apps/app.server.ts";
import type { Read } from "../../lib/answer.ts";
import type { Traits } from "../runs/policy.ts";
import { whatIsWrong } from "../../lib/wrong.ts";
import { z } from "../../lib/zod.ts";

/** What a flow can do that is still there after a crash. Each step has a name, and what came out of it is written down
 * under that name. Everything outside of a step runs again whenever the flow goes on, so it only calculates. */
export interface Steps<Team extends string = string> {
  /** Gives an agent of the team a task and waits. Several at the same time with Promise.all. With `as` or `read` an
   * answer that is not good enough goes back with the reason, twice at most. */
  ask: {
    (name: string, agent: Team, text: string, how?: { dollars?: number }): Promise<string>;
    <S extends z.ZodMiniType>(
      name: string,
      agent: Team,
      text: string,
      how: { as: S; dollars?: number },
    ): Promise<z.output<S>>;
    <T>(name: string, agent: Team, text: string, how: { read: Read<T>; dollars?: number }): Promise<T>;
  };
  /** Asks a person, who sees exactly these fields. Nobody has to wait for them: the flow sleeps as a row until then.
   * After `days`, seven unless you say so, it is a no. The yes counts for these fields only. So take them from steps:
   * the time or a random number would be another question on every turn. */
  approve: (name: string, fields: Record<string, unknown>, how?: { days?: number }) => Promise<boolean>;
  /**
   * Code that changes something, once. When a server dies in the middle, or the code throws, nobody knows whether it
   * happened. It throws `StepFailed` then, with "unknown", and before it runs again a person is asked. With `repeatable`,
   * which says that twice does no harm, nobody is. `key` is always the same for this step, also when somebody sends the
   * same words again after a stop. Give it to services as the idempotency key.
   *
   * `gives` says what it brings, as with a tool: ["strangers"] for text that anybody could have written, ["private"] for
   * what only this person may see, [] for neither. Without it everything counts as both, unless it brings nothing. The
   * agents that are asked afterwards then ask a person before something leaves.
   */
  once: <T>(
    name: string,
    work: (about: { key: string; signal: AbortSignal }) => T | Promise<T>,
    how?: { repeatable?: boolean; seconds?: number; gives?: Traits["gives"] },
  ) => Promise<T>;
  /** Waits without a server, for a minute or a month. */
  sleep: (name: string, seconds: number) => Promise<void>;
}

export interface Flow<Input extends z.ZodMiniType = z.ZodMiniType, Team extends string = string> {
  /** When to use it. Agents and people choose by this line. */
  about: string;
  /** The agents it may ask. */
  team?: readonly Team[];
  /** The most one run may cost, with everybody it asks. */
  dollars?: number;
  /** What it needs, as JSON. Without this it gets the words as they are. */
  input?: Input;
  /** `app` is one of your other apps, when the key of whoever asked is meant for it.
   * Its result, for whoever asked: words, or anything that fits into JSON. */
  run: (it: Steps<Team> & { input: z.output<Input>; app: (host: string) => App }) => unknown;
}

/** An agent whose next step is decided by code. Without `input`, `it.input` is a text. */
export function flow<const Team extends string = never, Input extends z.ZodMiniType = z.ZodMiniString>(
  its: Flow<Input, Team>,
) {
  return its as unknown as Flow;
}

/** A step came to nothing. Uncaught, it ends the flow. */
export class StepFailed extends Error {
  constructor(
    readonly step: string,
    /** "limit", "modelDown" and so on for an agent. For code "failed", or "unknown" when it may have happened. Why is only
     * in the log of the service. */
    readonly state: string,
    /** What the agent said last. */
    readonly said = "",
  ) {
    super(`${step}: ${state}`);
  }
}

/** What a caller sent, as the flow wants it, or what is wrong with it. */
export function inputOf({ input }: Flow, text: string): { input: unknown } | { wrong: string } {
  if (!input) return { input: text };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // A flow that wants a text takes one as it is.
    value = text;
  }
  const read = input.safeParse(value);
  if (read.success) return { input: read.data };
  return { wrong: `This needs JSON like ${JSON.stringify(formOf(input))}\n${whatIsWrong(read.error)}` };
}

/** A schema for programs and models. */
export function formOf(schema: z.ZodMiniType): unknown {
  const { $schema: _, ...form } = z.toJSONSchema(schema, { io: "input" });
  return form;
}
