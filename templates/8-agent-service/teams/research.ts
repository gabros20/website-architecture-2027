// bun teams/research.ts "question" [--dollars 3] [--alone]: many read, one writes, and code checks every quote.
// The answer goes to stdout. Start it again after a crash, and it goes on where it was.
import { parseArgs } from "node:util";
import { connect, type Client } from "../src/client.ts";
import { whatIsWrong } from "../src/lib/wrong.ts";
import { z } from "../src/lib/zod.ts";
import { readPage } from "../src/server/page.server.ts";
import { json, team } from "./team.ts";

const Parts = z.array(z.string().check(z.minLength(1))).check(z.minLength(1), z.maxLength(8));
const Findings = z.array(z.object({ claim: z.string(), url: z.url(), quote: z.string().check(z.minLength(15)) }));
export type Finding = z.output<typeof Findings>[number];

const as =
  <S extends z.ZodMiniType>(schema: S) =>
  (value: unknown): z.output<S> => {
    const read = schema.safeParse(value);
    if (read.success) return read.data;
    throw new Error(whatIsWrong(read.error));
  };

/** Only letters and digits count: pages use other quotes, spaces and line breaks than models. */
const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

export type Open = (url: string) => Promise<string>;

/** Leaves the findings whose words really are on the page. No model has a say in this. */
export async function proven(all: Finding[], open: Open) {
  const pages = new Map<string, Promise<string>>();
  const page = (url: string) => {
    if (!pages.has(url))
      pages.set(
        url,
        open(url).then(bare, () => ""),
      );
    return pages.get(url)!;
  };
  const right = await Promise.all(all.map(async ({ url, quote }) => (await page(url)).includes(bare(quote).trim())));
  return all.filter((_, i) => right[i]);
}

export interface Options {
  name: string;
  dollars: number;
  open: Open;
  /** Tells how far it is. */
  say?: (line: string) => void;
}

export async function research(client: Pick<Client, "run" | "tell">, question: string, options: Options) {
  const { open, say = () => {} } = options;
  const { ask } = team(client, options);
  const parts = await ask(
    "editor",
    `Split this question into two to six parts that can be looked up separately and don't need each other. One part is enough for a small question. Answer with a JSON list of strings, each a complete question that can be understood on its own.\n\n${question}`,
    json(as(Parts)),
  );
  say(`${parts.length} parts`);

  const found = await Promise.all(
    parts.map(async (part) => {
      const task = `Find out: ${part}\n\nAnswer with a JSON list of up to eight findings: [{"claim": "one sentence", "url": "the page you opened", "quote": "the exact words on that page that prove it, one or two sentences, copied and not changed"}]. An empty list when you find nothing.`;
      try {
        const findings = await ask("researcher", task, json(as(Findings)));
        const good = await proven(findings, open);
        say(`${good.length} of ${findings.length} proven: ${part}`);
        return good;
      } catch (error) {
        // One that fails doesn't take the others along. The answer says what is missing.
        say(`Nothing, because ${error instanceof Error ? error.message : String(error)}: ${part}`);
        return [];
      }
    }),
  );
  const all = found.flat();
  if (!all.length) throw new Error("Nobody found anything whose words are really on the page");
  const missing = parts.filter((_, i) => !found[i]!.length);
  const list = all.map(({ claim, quote }, i) => `[${i + 1}] ${claim}\n    "${quote}"`).join("\n");
  const gap = missing.length ? `\n\nNothing was found for:\n${missing.map((part) => `- ${part}`).join("\n")}` : "";
  const text = await ask(
    "editor",
    `Answer this question from the findings.\n\n${question}\n\n${list}${gap}`,
    (said) => {
      const wrong = [...said.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])).filter((n) => n < 1 || n > all.length);
      if (wrong.length) throw new Error(`there is no finding ${wrong.join(", ")}`);
      return said;
    },
  );
  // The addresses come from the findings and never from what was written.
  const used = [...new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  return `${text}\n\n${used.map((n) => `[${n}] ${all[n - 1]!.url}`).join("\n")}`;
}

const fromTheWeb: Open = async (url) => (await readPage(url)).text;

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { dollars: { type: "string", default: "3" }, name: { type: "string" }, alone: { type: "boolean" } },
  });
  const question = positionals.join(" ").trim();
  if (!question) {
    console.error('bun teams/research.ts "question" [--dollars 3] [--name again] [--alone]');
    process.exit(2);
  }
  const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
  const client = connect(AGENT_URL, AGENT_KEY);
  const dollars = Number(values.dollars);
  // The same question is the same research. Another name does it again.
  const name = `research:${values.name ?? ""}${new Bun.CryptoHasher("sha256").update(question).digest("hex").slice(0, 16)}`;
  // One agent with the same money. Try both before you keep a team: it costs more, and is not always better.
  const answer = values.alone
    ? await team(client, { name: `${name}:alone`, dollars }).ask("researcher", question)
    : await research(client, question, { name, dollars, open: fromTheWeb, say: (line) => console.error(line) });
  console.log(answer);
}
