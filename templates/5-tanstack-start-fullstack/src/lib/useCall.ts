import { useRouter } from "@tanstack/react-router";

/** What useCall and useChange run: a server function. */
export type Run = () => Promise<unknown>;

/**
 * Runs something on the server and brings the page up to date, also when the server said no: then something is different
 * from what the page shows. Gives the code of the problem, or null. With `leaves` another page follows, and this one
 * stays as it is.
 */
export function useCall() {
  const router = useRouter();
  return async (run: Run, { leaves = false } = {}): Promise<string | null> => {
    let problem: string | null = null;
    try {
      await run();
    } catch (error) {
      problem = error instanceof Error ? error.message : "failed";
    }
    // Without an answer there is no connection, and asking again would take the page away.
    const isAnswered = !problem || Object.hasOwn(router.options.context.words.problems, problem);
    if (isAnswered && !(leaves && !problem)) await router.invalidate();
    return problem;
  };
}
