// One plan for every island on the page, kept in localStorage and in step with other tabs.
// Islands cannot share React context, so they share this module instead.
import { useSyncExternalStore } from "react";
import { emptyPlan, parsePlan, type Plan } from "./plan.ts";

const KEY = "plan";
const listeners = new Set<() => void>();
let plan: Plan | undefined;

function read(): Plan {
  try {
    plan ??= parsePlan(localStorage.getItem(KEY));
  } catch {}
  return plan ?? emptyPlan;
}

export function changePlan(change: (plan: Plan) => Plan) {
  plan = change(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(plan));
  } catch {}
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    plan = parsePlan(event.newValue);
    listener();
  };
  listeners.add(listener);
  addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", fromOtherTab);
  };
}

/** The server and the first client render both see an empty plan, so hydration always matches. */
export const usePlan = () => useSyncExternalStore(subscribe, read, () => emptyPlan);
