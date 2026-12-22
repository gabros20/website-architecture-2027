import * as z from "zod/mini";

export const Kind = z.enum(["press", "cutter"]);
export const Item = z.object({ id: z.string(), name: z.string(), kind: z.string(), free: z.boolean() });
export const Booking = z.object({ id: z.string().check(z.minLength(1)), day: z.iso.date() });
