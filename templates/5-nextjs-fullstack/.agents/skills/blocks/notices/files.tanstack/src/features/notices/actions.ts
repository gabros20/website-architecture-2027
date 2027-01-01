// What the page of the notices does on the server. In Next.js this is a Server Action with the same name.
import type { z } from "../../lib/zod.ts";
import { saveRead } from "./functions.ts";
import type { Seen } from "./notice.ts";

export const haveRead = (data: z.input<typeof Seen>) => saveRead({ data });
