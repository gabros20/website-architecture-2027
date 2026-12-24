import { z } from "../../lib/zod.ts";

export const Mode = z.enum(["off", "ask", "read"]);
/** off: the model doesn't know the tool. ask: it runs after a yes. read: the person says it only reads, so it just runs. */
export type Mode = z.infer<typeof Mode>;

export const Added = z.object({
  url: z.url({ protocol: /^https?$/, error: "connectionUrl" }).check(z.maxLength(2000)),
  /** For services that have no login of their own. */
  token: z.string().check(z.maxLength(5000)),
  /** The page to come back to after a login: this one, in the language of the person. */
  back: z.string().check(z.regex(/^(\/[a-z]{2})?\/assistant\/connections$/)),
});
