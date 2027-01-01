import type { ReactNode } from "react";
import type { Words } from "../words/index.ts";

/**
 * For a file states.tsx beside a component: how it can look, each with its name, and with data that nobody had to put into
 * a database. `bun run states` shows them all, and a browser test looks at each. No page ever loads such a file.
 */
export type States = (words: Words) => Record<string, ReactNode>;

/** A moment so many days from now, or before it. */
export const inDays = (days: number) => new Date(Date.now() + days * 24 * 3600 * 1000);
