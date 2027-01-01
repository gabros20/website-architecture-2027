// What the page does on the server. In Next.js this is a Server Action with the same name.
import type { Decision } from "./form.ts";
import { decide } from "./functions.ts";

export const decideJob = (data: Decision) => decide({ data });
