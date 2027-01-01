import { z } from "../../lib/zod.ts";

/** What a browser would run, such as SVG and HTML, stays out. */
export const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const LARGEST = 20_000_000;

export const NewFile = z.object({
  type: z.enum(TYPES, "uploadType"),
  size: z.int().check(z.gte(1, "uploadEmpty"), z.lte(LARGEST, "uploadSize")),
});
export const Upload = z.extend(NewFile, { name: z.string().check(z.trim(), z.minLength(1), z.maxLength(200)) });
export const Sent = z.object({ id: z.uuid() });
