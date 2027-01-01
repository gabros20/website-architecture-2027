// What the page of the files does on the server. In Next.js these are Server Actions with the same names.
import type { z } from "../../lib/zod.ts";
import { removeUpload, saveStart, saveUpload } from "./functions.ts";
import type { Sent, Upload } from "./input.ts";

export const startUpload = (data: z.input<typeof Upload>) => saveStart({ data });
export const keepUpload = (data: z.input<typeof Sent>) => saveUpload({ data });
export const dropUpload = (data: z.input<typeof Sent>) => removeUpload({ data });
