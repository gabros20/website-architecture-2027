import type { ModelMessage, UserModelMessage } from "ai";
import { nowIn } from "./now.ts";

/** A file that came with a question. */
export interface Added {
  file: string;
  name: string;
  pages: number;
}

const START = "Added files: ";

/**
 * A question for the conversation. Its files, and when it was asked, are in parts of their own, so the words stay as
 * they were written. The model has no clock, and a conversation can go on for weeks: the date can't be in its
 * instructions, which never change.
 */
export function asked(text: string, files: Added[] = [], zone?: string): UserModelMessage {
  const more = [files.length ? START + JSON.stringify(files) : "", zone ? `Asked on ${nowIn(zone)}` : ""];
  const parts = [text, ...more.filter(Boolean)].map((part) => ({ type: "text" as const, text: part }));
  return { role: "user", content: parts.length > 1 ? parts : text };
}

/** The names of the files that came with a question. */
export function filesIn({ content }: ModelMessage) {
  const part = typeof content === "string" ? undefined : content[1];
  if (part?.type !== "text" || !part.text.startsWith(START)) return undefined;
  return (JSON.parse(part.text.slice(START.length)) as Added[]).map((f) => f.name);
}
