// bun teams/research.ts "question" [--dollars 3] [--alone]: many read, one writes, and code checks every quote.
// The answer goes to stdout. Start it again after a crash, and it goes on where it was.
import { parseArgs } from "node:util";
import { connect, type Client } from "../src/client.ts";
import { splitCites } from "../src/features/chat/sources.ts";
import { z } from "../src/lib/zod.ts";
import { readPage } from "../src/server/page.server.ts";
import { as, NotYet, spent, team, type Read } from "./team.ts";

const Parts = z.array(z.string().check(z.minLength(1))).check(z.minLength(1), z.maxLength(8));
const Findings = z.array(z.object({ claim: z.string(), url: z.url(), quote: z.string().check(z.minLength(15)) }));
export type Finding = z.output<typeof Findings>[number];

/** Only letters and digits count: pages use other quotes, spaces and line breaks than models. Where a link leads and the
 * number of a footnote are no words either, and a model leaves them out. Between two words is always one space, also in
 * writing that has none, so half a word is never taken for a whole one. */
const bare = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/!?\[((?:[^[\]]|\[[^[\]]*\])*)\]\([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:\s+"[^"]*")?\)/g, "$1")
    .replace(/\[(?:\d{1,3}|[a-z])\]/g, "")
    .toLowerCase()
    .replace(
      /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]/gu,
      " $& ",
    )
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Fewer words prove nothing. */
const FEW = 3;
const isOn = (page: string, quote: string) => quote.split(" ").length >= FEW && ` ${page} `.includes(` ${quote} `);

export type Open = (url: string) => Promise<string>;

/** Sorts the findings by code, and no model has a say in it: the words are on the page, they are not, or nobody could
 * open the page. The last one is no lie, but it isn't proven either. */
export async function proven(all: Finding[], open: Open) {
  const pages = new Map<string, Promise<string | undefined>>();
  const page = (url: string) => {
    const known = pages.get(url);
    if (known) return known;
    // Once more, because a page that is slow for a moment would make a true quote worthless.
    const opened = open(url)
      .catch(() => open(url))
      .then(bare, () => undefined);
    pages.set(url, opened);
    return opened;
  };
  const texts = await Promise.all(all.map(({ url }) => page(url)));
  const holds = ({ quote }: Finding, i: number) => texts[i] !== undefined && isOn(texts[i], bare(quote));
  return {
    good: all.filter(holds),
    wrong: all.filter((one, i) => texts[i] !== undefined && !holds(one, i)),
    closed: all.filter((_, i) => texts[i] === undefined),
  };
}

export interface Options {
  name: string;
  dollars: number;
  open: Open;
  /** Tells how far it is. */
  say?: (line: string) => void;
}

/** So much of the money is for splitting the question and for writing. Whoever comes last would find nothing left. */
const EDITOR = 0.2;
export const editorOf = (name: string) => `${name}:editor`;

export async function research(client: Pick<Client, "run" | "tell">, question: string, options: Options) {
  const { name, dollars, open, say = () => {} } = options;
  const { ask } = team(client, { name, dollars: dollars * (1 - EDITOR) });
  const editor = team(client, { name: editorOf(name), dollars: dollars * EDITOR });
  const parts = await editor.ask(
    "editor",
    `Split this question into two to six parts that can be looked up separately and don't need each other. One part is enough for a small question. Answer with a JSON list of strings, each a complete question that can be understood on its own.\n\n${question}`,
    as(Parts),
  );
  say(`${parts.length} parts`);

  const found = await Promise.all(
    parts.map(async (part) => {
      const others = parts.filter((other) => other !== part).map((other) => `- ${other}`);
      const rest = others.length ? `\n\nOthers look up these parts, so leave them out:\n${others.join("\n")}` : "";
      const task = `Find out: ${part}\n\nIt is one part of this question: ${question}${rest}\n\nAnswer with a JSON list of up to eight findings: [{"claim": "one sentence", "url": "the page you opened", "quote": "the exact words on that page that prove it, one or two sentences, copied and not changed"}]. When pages don't agree, give both. An empty list when you find nothing.`;
      const read: Read<Finding[]> = async (said, id, left) => {
        const findings = await as(Findings)(said, id, left);
        const { good, wrong, closed } = await proven(findings, open);
        // Once. Whoever invents words a second time is not worth a third.
        if (wrong.length && left === 2) {
          const list = wrong.map(({ url, quote }) => `- "${quote}" (${url})`).join("\n");
          throw new NotYet(
            `these words are not on their pages:\n${list}\nOpen the page and copy the words as they are, or leave the finding out. Then give the whole list again`,
          );
        }
        const not = closed.length ? `, and ${closed.length} on pages that don't open` : "";
        say(`${good.length} of ${findings.length} proven${not}: ${part}`);
        return good;
      };
      try {
        return await ask("researcher", task, read);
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
  // One number for each page, however many findings come from it.
  const urls = [...new Set(all.map(({ url }) => url))];
  const list = all
    .map(({ claim, url, quote }) => `[${urls.indexOf(url) + 1}] ${claim}\n    ${new URL(url).host}: "${quote}"`)
    .join("\n");
  const gap = missing.length ? `\n\nNothing was found for:\n${missing.map((part) => `- ${part}`).join("\n")}` : "";
  const text = await editor.ask(
    "editor",
    `Answer this question from the findings.\n\n${question}\n\n${list}${gap}`,
    (said) => {
      const cites = citesIn(said);
      if (!cites.length) throw new NotYet("it names no finding. Put the number behind what it proves, such as [1]");
      const wrong = cites.filter((n) => n < 1 || n > urls.length);
      if (wrong.length) throw new NotYet(`there is no finding ${wrong.join(", ")}`);
      return said;
    },
  );
  // The addresses come from the findings and never from what was written.
  const used = citesIn(text).toSorted((a, b) => a - b);
  return `${text}\n\n${used.map((n) => `[${n}] ${urls[n - 1]!}`).join("\n")}`;
}

/** The numbers that a text quotes, each once, also those in [1, 2]. */
const citesIn = (text: string) => [
  ...new Set(splitCites(text).flatMap((part) => (typeof part === "string" ? [] : part))),
];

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
  const names = values.alone ? [`${name}:alone`] : [name, editorOf(name)];
  const costs = await Promise.all(names.map((one) => spent(client, one)));
  console.error(`$${costs.reduce((sum, cost) => sum + cost, 0).toFixed(2)}`);
}
