// What the page of the keys does on the server. In Next.js these are Server Actions with the same names.
import type { z } from "../../lib/zod.ts";
import { dropKey, saveKey } from "./functions.ts";
import type { NewKey, OldKey } from "./input.ts";

export const makeKey = (data: z.input<typeof NewKey>) => saveKey({ data });
export const removeKey = (data: z.input<typeof OldKey>) => dropKey({ data });
