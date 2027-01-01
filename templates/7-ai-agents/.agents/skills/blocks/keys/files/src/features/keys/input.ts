import { z } from "../../lib/zod.ts";

/** So long a key may work, in days. */
export const TERMS = [30, 90, 365] as const;

export const NewKey = z.object({
  name: z.string().check(z.trim(), z.minLength(1, "keyName"), z.maxLength(100, "longName")),
  may: z.enum(["read", "write"], "keyMay"),
  days: z.coerce.number("keyDays").check(z.refine((days) => TERMS.some((one) => one === days), "keyDays")),
});
export const OldKey = z.object({ id: z.uuid() });
