import "server-only";
import { refresh } from "next/cache";
import { forVisitors } from "./expected.ts";

/**
 * Runs a change and brings the page up to date in the same answer. Returns a message when it did not work:
 * in production Next.js hides the text of every error an action throws, so a message has to be a value.
 */
export async function change(work: () => Promise<void>): Promise<string | null> {
  let message: string | null = null;
  try {
    await work();
  } catch (error) {
    const shown = forVisitors(error);
    if (shown !== error) console.error(error);
    message = shown instanceof Error ? shown.message : "That did not work.";
  }
  refresh();
  return message;
}
