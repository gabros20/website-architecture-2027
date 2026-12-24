import type { ModelMessage, UserModelMessage } from "ai";

/** A file that came with a question. */
export interface Added {
  file: string;
  name: string;
  pages: number;
}

const START = "Added files: ";

/** A question for the conversation. Its files are named in a part of their own, so the words stay as they were written. */
export const asked = (text: string, files: Added[] = []): UserModelMessage => ({
  role: "user",
  content: files.length
    ? [
        { type: "text", text },
        { type: "text", text: START + JSON.stringify(files) },
      ]
    : text,
});

/** The names of the files that came with a question. */
export function filesIn({ content }: ModelMessage) {
  const part = typeof content === "string" ? undefined : content[1];
  if (part?.type !== "text" || !part.text.startsWith(START)) return undefined;
  return (JSON.parse(part.text.slice(START.length)) as Added[]).map((f) => f.name);
}
