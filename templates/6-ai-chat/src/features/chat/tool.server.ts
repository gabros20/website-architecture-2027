import type { Db } from "../../server/db.server.ts";
import { storable } from "../../lib/storable.ts";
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
/** So much of that is the end, which often says how to get the rest. */
const END = 5_000;
const SECONDS = 30;

/** The beginning and the end of a text that is too long, with what is missing between them. */
const shortened = (text: string) =>
  text.length <= LONGEST
    ? text
    : `${text.slice(0, LONGEST - END)}\n[${text.length - LONGEST} characters left out here. Ask for a smaller part to see them.]\n${text.slice(-END)}`;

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
    return {
      ok: true,
      text: storable(shortened(typeof result === "string" ? result : JSON.stringify(result ?? null))),
    };
  } catch (error) {
    if (asker.signal.aborted) throw error;
    // The reason goes to our log. The model could repeat it to the person.
    console.error(error);
    return { ok: false, text: signal.aborted ? `No answer after ${SECONDS} seconds` : "The tool failed" };
  }
}
