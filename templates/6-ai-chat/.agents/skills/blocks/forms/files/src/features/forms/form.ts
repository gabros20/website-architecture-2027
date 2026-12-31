import { z } from "../../lib/zod.ts";

const text = (most: number) => z.string().check(z.trim(), z.minLength(1, "empty"), z.maxLength(most, "tooLong"));

/**
 * The forms that anybody may send, each at /api/forms/<name>. A new one is a line here, and its fields on a page. Each
 * has an `email`, for the answer. What a visitor sends beyond these fields is not kept.
 */
export const forms = {
  contact: z.object({
    name: text(100),
    email: z.string().check(z.trim(), z.maxLength(200, "tooLong"), z.email("email")),
    message: text(5000),
  }),
};
export const isForm = (name: string): name is keyof typeof forms => Object.hasOwn(forms, name);

/** A form of another website, see sites.ts. Nobody here knows its fields, so any will do, up to 30 of them. */
export const anyForm = z
  .catchall(
    z.object({ email: z.optional(z.string().check(z.trim(), z.maxLength(200, "tooLong"), z.email("email"))) }),
    text(5000),
  )
  .check(
    z.refine((fields) => {
      const names = Object.keys(fields);
      return names.length > 0 && names.length <= 30 && names.every((name) => /^[\p{L}\p{N} _-]{1,50}$/u.test(name));
    }, "failed"),
  );

/** A field that people don't see. Programs fill it in, and so do some password managers: it is a hint, not a proof. */
export const TRAP = "website";
/** The path of the page with the form. Another website sends it along, because browsers keep it to themselves. */
export const BACK = "_back";

/** Why a message waits for somebody to look at it, or null. Nothing is thrown away: every rule is wrong sometimes. */
export function suspicion(fields: Record<string, string>, trap: string, isElsewhere: boolean) {
  const all = Object.values(fields).join("\n");
  if (trap) return "trap";
  if (isElsewhere) return "elsewhere";
  if (/<a\s|\[url|\[link/i.test(all) || (all.match(/https?:\/\//gi) ?? []).length > 3) return "links";
  if (/https?:|www\./i.test(fields.name ?? "")) return "links";
  return null;
}

/** What staff do with a message: mail it after all, or delete it. */
export const Move = z.object({ id: z.uuid(), to: z.enum(["mail", "nowhere"]) });
export type Move = z.infer<typeof Move>;
