import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Expected, forVisitors } from "../../lib/expected.ts";
import type { z } from "../../lib/zod.ts";
import type { Problem } from "../../words/index.ts";
import { signedIn, type User } from "./user.server.ts";

/** What comes back when it worked. */
type Answer<T> = T extends void ? null : { answer: T };

/**
 * Makes a Server Action for somebody with an account. Anyone can call an action with anything, so it checks who asks
 * and what they sent before `work` runs. It returns null, what `work` gave as `answer`, or the code of the problem: in
 * production Next.js hides the text of every error an action throws. Each call brings the page up to date, and pages
 * visited before are read again. With `leaves` the page goes to another document when it worked, so until then it stays
 * as it is.
 */
export const change =
  <S extends z.ZodMiniType, T = void>(
    schema: S,
    work: (input: z.output<S>, user: User) => Promise<T>,
    { leaves = false } = {},
  ) =>
  async (input: z.input<S>): Promise<Problem | Answer<T>> => {
    let problem: Problem | null = null;
    let answer: T | undefined;
    try {
      const user = await signedIn();
      const checked = schema.safeParse(input);
      // The form checks with the same schema, so this is somebody who went around it.
      if (!checked.success) throw new Expected("failed");
      answer = await work(checked.data, user);
    } catch (error) {
      // redirect() and notFound() are errors that Next.js itself is waiting for.
      unstable_rethrow(error);
      if (error !== forVisitors(error)) console.error(error);
      problem = error instanceof Expected ? error.code : "internal";
    }
    if (problem || !leaves) revalidatePath("/", "layout");
    return problem ?? ((answer === undefined ? null : { answer }) as Answer<T>);
  };
