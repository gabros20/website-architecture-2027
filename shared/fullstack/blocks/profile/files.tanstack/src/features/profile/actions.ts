// What the account page does on the server. In Next.js this is a Server Action with the same name.
import type { z } from "../../lib/zod.ts";
import { saveName } from "./functions.ts";
import type { NewName } from "./input.ts";

export const changeName = (data: z.input<typeof NewName>) => saveName({ data });
