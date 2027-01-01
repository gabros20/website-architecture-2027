import { z } from "../../lib/zod.ts";

/** What can happen, with what its sentence needs. Add yours here, and a sentence for it in every language. */
export type Notice = { kind: "invited"; team: string } | { kind: "answered"; by: string; question: string };

/** Where a click on it leads, such as `/questions/${what.id}`. Null: it only says something. */
export const leadsTo = (_: Notice): string | null => null;

/** Puts the names into a sentence: "{by} answered" becomes "Ben answered". */
export const say = (sentence: string, what: Notice) =>
  sentence.replaceAll(/\{(\w+)\}/g, (gap, name: string) => (what as Record<string, string>)[name] ?? gap);

/** The first one the person was looking at. What came later stays new. */
export const Seen = z.object({ newest: z.uuid() });

/** The page says it, and the bell counts again. */
export const COUNT = "notices";
