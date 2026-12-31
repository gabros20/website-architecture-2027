import { z } from "../../lib/zod.ts";

export const NewName = z.object({
  name: z.string().check(z.trim(), z.minLength(2, "name"), z.maxLength(100, "longName")),
});
export const NewEmail = z.object({ newEmail: z.email("email") });
