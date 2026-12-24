import { z } from "../../lib/zod.ts";

export const Opinion = z.object({
  good: z.boolean(),
  reason: z.optional(z.string().check(z.trim(), z.maxLength(500))),
  better: z.optional(z.string().check(z.trim(), z.maxLength(10_000))),
});
export type Opinion = z.infer<typeof Opinion>;
