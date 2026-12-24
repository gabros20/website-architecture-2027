import { z } from "../../lib/zod.ts";

/** The files we can read. `read.ts` has a reader for each. */
export const KINDS = "pdf docx xlsx md txt csv html json jpg jpeg png webp".split(" ");

/** The longest text of a file, and the biggest picture, in bytes as it is sent. Vercel takes 4.5 MB in one request. */
export const MOST = 4_000_000;

const short = (most: number) => z.string().check(z.maxLength(most));

/** What a model saw on a picture. */
export const Picture = z.object({
  summary: short(1_000),
  keywords: z.array(short(60)).check(z.maxLength(20)),
});
export type Picture = z.infer<typeof Picture>;

/** What is known about a file besides its text. */
export type About =
  | (Picture & { kind: "picture" })
  | {
      kind: "link";
      address: string;
      summary?: string | undefined;
      author?: string | undefined;
      published?: string | undefined;
      site?: string | undefined;
    };
