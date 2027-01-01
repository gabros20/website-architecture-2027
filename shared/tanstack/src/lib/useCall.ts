import { useRouter } from "@tanstack/react-router";

/** What useCall and useChange run: a server function. */
export type Run<T = unknown> = () => Promise<T>;

/**
 * Runs something on the server and brings the page up to date, also when the server said no: then something is different
 * from what the page shows. Gives the code of the problem, or null. What the function brought goes to `got`. With `leaves` another page follows, and this one
 * stays as it is.
 */
export function useCall() {
  const router = useRouter();
  return async <T>(
    run: Run<T>,
    { leaves = false, got }: { leaves?: boolean; got?: (answer: T) => void } = {},
  ): Promise<string | null> => {
    let problem: string | null = null;
    try {
      const answer = await run();
      got?.(answer);
    } catch (error) {
      problem = error instanceof Error ? error.message : "failed";
    }
    // Without an answer there is no connection, and asking again would take the page away.
    const isAnswered = !problem || Object.hasOwn(router.options.context.words.problems, problem);
    if (isAnswered && !(leaves && !problem)) await router.invalidate();
    return problem;
  };
}
