import { z } from "../../lib/zod.ts";

/** What is to be done, without when. */
export const Task = z.object({
  title: z.string().check(z.trim(), z.minLength(1, "scheduleTitle"), z.maxLength(80, "scheduleTitle")),
  question: z.string().check(z.trim(), z.minLength(1, "scheduleTask"), z.maxLength(5_000, "scheduleTask")),
  mail: z.boolean(),
});
