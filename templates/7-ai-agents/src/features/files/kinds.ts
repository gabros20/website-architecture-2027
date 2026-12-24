/** The files we can read. `read.ts` has a reader for each. */
export const KINDS = ["pdf", "docx", "xlsx", "md", "txt", "csv", "html", "json"] as const;
export type Kind = (typeof KINDS)[number];

/** The longest text of a file, in bytes as it is sent. Vercel takes 4.5 MB in one request. */
export const MOST = 4_000_000;
