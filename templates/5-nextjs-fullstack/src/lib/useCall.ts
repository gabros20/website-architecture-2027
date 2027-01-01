import { lost } from "./lost.ts";

/** What useCall and useChange run: a Server Action made with `change`. */
export type Run = () => Promise<string | null>;

/** Runs a Server Action. Its answer brings the page up to date, see `change` in features/account/change.server.ts. Gives
 * the code of the problem, or null. */
const call = (run: Run, _: { leaves?: boolean } = {}) => run().catch(lost);

/** In TanStack Start this needs the router. Here it is only a name, so that the same components run in both. */
export const useCall = () => call;
