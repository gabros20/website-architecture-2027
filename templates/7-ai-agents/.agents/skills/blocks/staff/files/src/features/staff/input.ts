import { fallback, z } from "../../lib/zod.ts";

/** Why somebody is suspended. Words of the code, so the history can keep them when the account is long gone. */
export const REASONS = ["spam", "abuse", "money", "security", "other"] as const;
export type Reason = (typeof REASONS)[number];

const id = z.string().check(z.regex(/^[\w-]{1,100}$/));
export const isPerson = (text: string) => id.safeParse(text).success;
export const Why = z.object({ reason: z.enum(REASONS, "noReason") });
export const Suspend = z.extend(Why, { id });
export const Restore = z.object({ id });

/** What somebody looks for, from the address of the page. Postgres takes no text with a zero in it. */
export const Search = z.object({
  q: fallback(z.optional(z.coerce.string().check(z.trim(), z.maxLength(100), z.regex(/^[^\0]*$/))), undefined),
});
