import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Expected, forVisitors } from "../../lib/expected.ts";
import type { z } from "../../lib/zod.ts";
import type { Problem } from "../../words/index.ts";
import { signedIn, type User } from "./user.server.ts";

/**
 * Makes a Server Action for somebody with an account. Anyone can call an action with anything, so it checks who asks
 * and what they sent before `work` runs. It returns null, or the code of the problem: in production Next.js hides the
 * text of every error an action throws. The answer brings the page up to date, and pages visited before are read again.
 * With `leaves` the page goes to another document when it worked, so until then it stays as it is.
 */
export const change =
  <S extends z.ZodMiniType>(
    schema: S,
    work: (input: z.output<S>, user: User) => Promise<void>,
    { leaves = false } = {},
  ) =>
  async (input: z.input<S>): Promise<Problem | null> => {
    let problem: Problem | null = null;
    try {
      const user = await signedIn();
      const checked = schema.safeParse(input);
      // The form checks with the same schema, so this is somebody who went around it.
      if (!checked.success) throw new Expected("failed");
      await work(checked.data, user);
    } catch (error) {
      // redirect() and notFound() are errors that Next.js itself is waiting for.
      unstable_rethrow(error);
      if (error !== forVisitors(error)) console.error(error);
      problem = error instanceof Expected ? error.code : "internal";
    }
    if (problem || !leaves) revalidatePath("/", "layout");
    return problem;
  };
