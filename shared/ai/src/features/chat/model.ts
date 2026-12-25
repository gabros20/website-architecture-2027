import type { LanguageModel, streamText } from "ai";
import type { Price } from "../usage/cost.ts";

/** A model the app can ask. `server/models.server.ts` has the list, tests bring their own. */
export interface Model {
  id: string;
  /** What people see. */
  name: string;
  /** Always an object: a plain name would go to a paid service of Vercel. */
  model: Exclude<LanguageModel, string>;
  price: Price;
  /** The longest answer we pay for in one call, in tokens. */
  output: number;
  /** Tokens for one request with its answer. Before a conversation grows longer, notes take the place of its beginning. */
  window: number;
  /** Seconds without a word after which it counts as gone, instead of 300. */
  patience?: number;
  /** What this provider needs to keep the beginning of a conversation ready. */
  options?: (threadId: string) => Parameters<typeof streamText>[0]["providerOptions"];
  /** What it needs on the instructions, to keep them and the tools ready for other conversations too. */
  shared?: Parameters<typeof streamText>[0]["providerOptions"];
}
