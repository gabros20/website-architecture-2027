import { z } from "../../lib/zod.ts";

/** What staff decide about a job. `tries` is what the page showed. */
export const Decision = z.object({ id: z.uuid(), tries: z.int(), what: z.enum(["again", "gone"]) });
export type Decision = z.infer<typeof Decision>;
