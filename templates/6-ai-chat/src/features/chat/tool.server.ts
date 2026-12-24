import { tool as declare, type ToolSet } from "ai";
import type { Db } from "../../server/db.server.ts";
import { z } from "../../lib/zod.ts";

/** Who asks, from the session. A tool never takes this from the model. */
export interface Asker {
  db: Db;
  userId: string;
  threadId: string;
  signal: AbortSignal;
}

export interface Tool<Input extends z.ZodMiniType = z.ZodMiniType> {
  /** Tells the model when to use it, and what comes back. */
  about: string;
  input: Input;
  run: (input: z.output<Input>, asker: Asker) => Promise<unknown>;
}

/** Only checks the types: const search = tool({ about, input: z.object({ query: z.string() }), run }) */
export const tool = <Input extends z.ZodMiniType>(t: Tool<Input>) => t as unknown as Tool;

/** Longer results are cut before the model sees them for the first time. Cutting them later would change the past. */
const LONGEST = 20_000;
const SECONDS = 30;

/** The tools as the model sees them, always in the same order. It can only ask for one: we run it. */
export const declared = (tools: Record<string, Tool>): ToolSet =>
  Object.fromEntries(
    Object.keys(tools)
      .toSorted()
      .map((name) => [name, declare({ description: tools[name]!.about, inputSchema: tools[name]!.input })]),
  );

/** Runs one call and answers with text for the model, also when it fails: then it can try something else. */
export async function use(tools: Record<string, Tool>, name: string, input: unknown, asker: Asker) {
  const signal = AbortSignal.any([asker.signal, AbortSignal.timeout(SECONDS * 1000)]);
  const late = new Promise<never>((_, reject) =>
    signal.addEventListener("abort", () => reject(new Error(`No answer after ${SECONDS} seconds`)), { once: true }),
  );
  late.catch(() => {});
  try {
    const found = Object.hasOwn(tools, name) ? tools[name] : undefined;
    if (!found) throw new Error("There is no such tool");
    const checked = found.input.safeParse(input);
    if (!checked.success) return { ok: false, text: `Wrong input: ${z.prettifyError(checked.error)}` };
    const result = await Promise.race([found.run(checked.data, { ...asker, signal }), late]);
    const text = typeof result === "string" ? result : JSON.stringify(result ?? null);
    const cut = `${text.slice(0, LONGEST)}\n[Cut here. ${text.length - LONGEST} more characters. Ask for a smaller part.]`;
    return { ok: true, text: text.length > LONGEST ? cut : text };
  } catch (error) {
    if (asker.signal.aborted) throw error;
    // The reason goes to our log. The model could repeat it to the person.
    console.error(error);
    return { ok: false, text: signal.aborted ? `No answer after ${SECONDS} seconds` : "The tool failed" };
  }
}
