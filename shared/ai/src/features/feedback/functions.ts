import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { Opinion } from "./opinion.ts";
import { rate } from "./store.server.ts";

/** Without an opinion it takes the last one back. */
export const rateAnswer = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ run: z.uuid(), opinion: z.optional(Opinion) }))
  .handler(async ({ context, data }) => {
    await rate(await getDb(), context.user.id, data.run, data.opinion);
  });
