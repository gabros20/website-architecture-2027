import type { Status } from "../chat/part.ts";
import type { Task } from "../usage/tables.server.ts";
import type { OperationStatus } from "./tables.server.ts";

interface Step {
  id: string;
  start: Date;
  end: Date;
  failed: boolean;
}

/** One call of a model. */
export interface ModelStep extends Step {
  kind: "model";
  model: string;
  /** Empty for a step of the answer itself. */
  task: Task | null;
  /** Milliseconds until its first word. */
  first: number | null;
  tokens: { fresh: number; cached: number; written: number; output: number };
  cost: number;
  guessed: number;
}

/** One call of a tool. */
export interface ToolStep extends Step {
  kind: "tool";
  tool: string;
  about: string;
  status: OperationStatus;
  /** The helpers it sent, by their runs. */
  helpers: { title: string; run: string; cost: number; guessed: number }[];
}

export interface Trace {
  id: string;
  thread: string;
  title: string;
  status: Status;
  at: Date;
  steps: (ModelStep | ToolStep)[];
}

/**
 * Where each step stands on a line from 0 to 1. The time in which nothing happened is left out: an answer that waited
 * for a yes over night would otherwise be all gap. `worked` is what is left, in milliseconds.
 */
export function timeline(steps: { start: Date; end: Date }[]) {
  const all = steps.map(({ start, end }) => [start.getTime(), Math.max(start.getTime(), end.getTime())] as const);
  const busy: { from: number; to: number; before: number }[] = [];
  for (const [from, to] of all.toSorted((a, b) => a[0] - b[0])) {
    const last = busy.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else busy.push({ from, to, before: last ? last.before + last.to - last.from : 0 });
  }
  const last = busy.at(-1);
  const worked = last ? last.before + last.to - last.from : 0;
  const place = (time: number) => {
    const part = busy.findLast(({ from }) => from <= time)!;
    return worked ? (part.before + time - part.from) / worked : 0;
  };
  return { worked, places: all.map(([from, to]) => ({ from: place(from), to: place(to) })) };
}
