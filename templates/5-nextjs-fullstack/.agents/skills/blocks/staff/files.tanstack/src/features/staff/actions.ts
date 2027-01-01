// What the pages of staff do on the server. In Next.js these are Server Actions with the same names.
import type { z } from "../../lib/zod.ts";
import { closeAccount, openAccount } from "./functions.ts";
import type { Restore, Suspend } from "./input.ts";

export const suspendPerson = (data: z.input<typeof Suspend>) => closeAccount({ data });
export const restorePerson = (data: z.input<typeof Restore>) => openAccount({ data });
