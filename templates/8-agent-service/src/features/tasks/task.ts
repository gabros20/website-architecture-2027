// What leaves the server. The client imports these types and nothing else, so it can be copied into any project.
import type { Part, Status } from "../chat/part.ts";

export type { Part, Status };

/** Somebody has to say yes to exactly this call. */
export interface Question {
  /** Where to answer: this task, or one that works for it. */
  task: string;
  call: string;
  tool: string;
  fields: [name: string, value: string][];
  /** After that it counts as a no. */
  until: string;
}

export interface Task {
  id: string;
  agent: string;
  /** Which state of the agent's folder it began with. */
  version: string;
  group: string | null;
  /** The task that this one works for. */
  parent: string | null;
  title: string;
  state: Status;
  questions: Question[];
  /** Only once it rests: what the agent said last. */
  result?: string;
  /** What stopped it, when it ended otherwise than with an answer: "provider 429", "silent", "steps", "length",
   * "crashes", "too long", or the key of the budget that is empty, such as "task:…" or "day:everybody". */
  why?: string;
  /** Of the task and its helpers, when you ask for one task. The first three are the input. */
  tokens?: { fresh: number; cached: number; written: number; output: number };
  /** With its helpers. `guessed` is a part of `spent`: calls broke off, and nobody said what they cost. `held` is set
   * aside for calls that are running. What may still be spent is `most - spent - held`. */
  dollars: { spent: number; guessed: number; held: number; most: number };
  createdAt: string;
  updatedAt: string;
}

/** One change. Keep the biggest `n` and ask for what comes after it. */
export interface Event {
  n: number;
  /** The id of the question it belongs to: that of the task, or of a later message. */
  turn: string;
  parts: Part[];
}
