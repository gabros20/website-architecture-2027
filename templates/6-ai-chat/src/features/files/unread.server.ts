import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import type { Line } from "../../server/scripted.server.ts";

/** What comes back for a picture while no model is connected. It says so, instead of making something up. */
export function unread({ prompt }: LanguageModelV4CallOptions): Line {
  const [top] = prompt;
  const wantsJson = top?.role === "system" && top.content.includes("Answer with JSON");
  const text = "No model is connected yet, so nobody could read this.";
  return { say: wantsJson ? JSON.stringify({ summary: text, keywords: ["picture"], text: "" }) : text };
}
