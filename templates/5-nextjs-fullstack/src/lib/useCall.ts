import { lost } from "./lost.ts";

/** What useCall and useChange run: a Server Action made with `change`. */
export type Run<T = unknown> = () => Promise<string | null | { answer: T }>;

/** Runs a Server Action. Its answer brings the page up to date, see `change` in features/account/change.server.ts. Gives
 * the code of the problem, or null. What the action brought goes to `got`. */
async function call<T>(run: Run<T>, { got }: { leaves?: boolean; got?: (answer: T) => void } = {}) {
  const back = await run().catch(lost);
  if (back === null || typeof back === "string") return back;
  got?.(back.answer);
  return null;
}

/** In TanStack Start this needs the router. Here it is only a name, so that the same components run in both. */
export const useCall = () => call;
