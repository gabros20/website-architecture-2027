import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { z } from "../../lib/zod.ts";
import type { Traits } from "../runs/policy.ts";

/** Who asks, from the session. A tool never takes this from the model. */
export interface Asker {
  db: Db;
  userId: string;
  threadId: string;
  /** Always the same for this one call. Give it to services as the idempotency key, so nothing happens twice. */
  key: string;
  signal: AbortSignal;
}

export interface Tool<Input extends z.ZodMiniType = z.ZodMiniType> extends Omit<Traits, "sends"> {
  /** Only for the assistant itself, never for a helper. */
  own?: boolean;
  /** The longest it may take, instead of 30. */
  seconds?: number;
  /** Tells the model when to use it, and what comes back. */
  about: string;
  input: Input;
  /** For tools from elsewhere: what the model sees instead of `input`. They check their input themselves. */
  schema?: Record<string, unknown>;
  /** Something leaves for the outside: a mail, or an address with words in it. A function may look at the input, and at
   * what the person wrote. */
  sends?: boolean | ((input: z.output<Input>, said: string) => boolean);
  run: (input: z.output<Input>, asker: Asker) => Promise<unknown>;
}

/** For a tool whose result comes from elsewhere, and much later. The answer leaves its server and goes on when somebody
 * calls `answerCall`. `begin` runs as soon as it is written down that the call is open. */
export class Later {
  constructor(readonly begin: () => Promise<unknown>) {}
}

/** Only checks the types: const search = tool({ about, input: z.object({ query: z.string() }), run }) */
export const tool = <Input extends z.ZodMiniType>(t: Tool<Input>) => t as unknown as Tool;

/** Longer results are cut before the model sees them for the first time. Cutting them later would change the past. */
const LONGEST = 20_000;
const SECONDS = 30;

/** Finds the tool and reads its input. Says what is wrong when that doesn't work. */
export function check(tools: Record<string, Tool>, name: string, input: unknown) {
  const found = Object.hasOwn(tools, name) ? tools[name]! : undefined;
  if (!found) return { problem: "There is no such tool" };
  const read = found.input.safeParse(input);
  return read.success ? { tool: found, input: read.data } : { problem: `Wrong input: ${z.prettifyError(read.error)}` };
}

/** Runs one call and answers with text for the model, also when it fails: then it can try something else. */
export async function use(
  tools: Record<string, Tool>,
  name: string,
  input: unknown,
  asker: Asker,
): Promise<{ ok: boolean; text: string; later?: Later }> {
  const seconds = (Object.hasOwn(tools, name) && tools[name]!.seconds) || SECONDS;
  const signal = AbortSignal.any([asker.signal, AbortSignal.timeout(seconds * 1000)]);
  const late = new Promise<never>((_, reject) =>
    signal.addEventListener("abort", () => reject(new Error(`No answer after ${seconds} seconds`)), { once: true }),
  );
  late.catch(() => {});
  try {
    const found = check(tools, name, input);
    if (!found.tool) return { ok: false, text: found.problem };
    const result = await Promise.race([found.tool.run(found.input, { ...asker, signal }), late]);
    if (result instanceof Later) return { ok: true, text: "", later: result };
    const text = typeof result === "string" ? result : JSON.stringify(result ?? null);
    const cut = `${text.slice(0, LONGEST)}\n[Cut here. ${text.length - LONGEST} more characters. Ask for a smaller part.]`;
    return { ok: true, text: text.length > LONGEST ? cut : text };
  } catch (error) {
    if (asker.signal.aborted) throw asker.signal.reason;
    // Written for the model and the person.
    if (error instanceof Refused) return { ok: false, text: error.message.slice(0, LONGEST) };
    // The reason goes to our log. The model could repeat it to the person.
    console.error(error);
    return { ok: false, text: signal.aborted ? `No answer after ${seconds} seconds` : "The tool failed" };
  }
}
