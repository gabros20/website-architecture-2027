// bun teams/research.ts "question" [--dollars 3] [--alone]: one agent looks everything up, others look for what it could
// not find, another one writes, and code checks every quote. The answer goes to stdout. Start it again after a crash,
// and it goes on where it was.
//
// One first, because nobody knows before the first look whether a question has parts that stand on different pages. A
// team that splits it at once pays several times for the same pages, see docs/agent-architecture.md in the collection.
import { parseArgs } from "node:util";
import { connect, type Client } from "../src/client.ts";
import { splitCites } from "../src/features/chat/sources.ts";
import { z } from "../src/lib/zod.ts";
import { readPage } from "../src/server/page.server.ts";
import { as, NotYet, spent, team, type Read } from "./team.ts";

const Finding = z.object({ claim: z.string(), url: z.url(), quote: z.string().check(z.minLength(15)) });
export type Finding = z.output<typeof Finding>;
const Reply = z.object({
  /** How an unclear question was understood. */
  reading: z.string(),
  findings: z.array(Finding),
  /** With nothing in `tried`, nobody has looked for it yet. */
  missing: z.array(z.object({ what: z.string(), tried: z.string() })),
});
type Reply = z.output<typeof Reply>;

/** Words in brackets with an address behind them. Each part can only be read in one way, so no page makes this slow. */
const LINK = /\[((?:[^[\]]|\[[^[\]]*\])*)\]\([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:\s+"[^"]*")?\)/g;

/** Only letters and digits count: pages use other quotes, spaces and line breaks than models. Where a link leads and the
 * number of a footnote are no words either, and a model leaves them out. Between two words is always one space, also in
 * writing that has none, so half a word is never taken for a whole one. */
const bare = (text: string) =>
  text
    .normalize("NFKC")
    // Pictures go first: one inside a link would keep the link from being read.
    .replace(new RegExp(`!${LINK.source}`, "g"), " ")
    .replace(LINK, "$1")
    .replace(/\[(?:\d{1,3}|[a-z])\]/g, "")
    .toLowerCase()
    // Marks that can't be seen, and then the ones of our own, which no page may bring.
    .replace(/[\u00ad\u200b-\u200d\ue000]/g, "")
    // What is written together stays one word: can't, non-refundable, 3.5. Otherwise "it can" would be on a page that
    // says "it can't".
    .replace(/(?<=[\p{L}\p{M}])['’\-‐‑](?=\p{L})|(?<=\p{N})[.,](?=\p{N})/gu, "\ue000")
    .replace(
      /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]\p{M}*/gu,
      " $& ",
    )
    .replace(/[^\p{L}\p{M}\p{N}\ue000]+/gu, " ")
    .trim();

/** Fewer words prove nothing. */
const FEW = 3;
const isOn = (page: string, quote: string) => quote.split(" ").length >= FEW && ` ${page} `.includes(` ${quote} `);

export type Open = (url: string) => Promise<{ text: string; published?: string }>;

/** Sorts the findings by code, and no model has a say in it: the words are on the page, they are not, or nobody could
 * open the page. The last one is no lie, but it isn't proven either. */
export async function proven(all: Finding[], open: Open) {
  const pages = new Map<string, Promise<{ words: string; published?: string } | undefined>>();
  const page = (url: string) => {
    const known = pages.get(url);
    if (known) return known;
    // Once more, because a page that is slow for a moment would make a true quote worthless.
    const opened = open(url)
      .catch(() => open(url))
      .then(
        ({ text, published }) => ({ words: bare(text), ...(published && { published }) }),
        () => undefined,
      );
    pages.set(url, opened);
    return opened;
  };
  const opened = await Promise.all(all.map(({ url }) => page(url)));
  const texts = opened.map((one) => one?.words);
  const holds = ({ quote }: Finding, i: number) => texts[i] !== undefined && isOn(texts[i], bare(quote));
  return {
    // With the date of the page: otherwise whoever writes can't tell an old one from a new one.
    good: all.flatMap((one, i) => (holds(one, i) ? [{ ...one, published: opened[i]!.published }] : [])),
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

/** So much of the money is for writing. Whoever comes last would find nothing left. */
const EDITOR = 0.2;
export const editorOf = (name: string) => `${name}:editor`;

/** So many others at most. */
const MORE = 5;
const FORM = `Answer with JSON and nothing else: {"reading": "what you took the question to mean when it can mean several things, otherwise empty", "findings": [{"claim": "one sentence", "url": "the page you opened", "quote": "the exact words on that page that prove all of the claim by themselves, one or two sentences, copied and not changed"}], "missing": [{"what": "something the question asks for that no page proved", "tried": "where you looked for it. Empty when you have not looked, because it needs many pages of its own: then others look for it at the same time"}]}. Twenty findings at most. When pages don't agree, give both.`;

type Proven = Awaited<ReturnType<typeof proven>>["good"][number];
type Found = Omit<Reply, "findings"> & { good: Proven[] };

const isUntried = ({ tried }: { tried: string }) => !tried.trim();

export async function research(client: Pick<Client, "run" | "tell">, question: string, options: Options) {
  const { name, dollars, open, say = () => {} } = options;
  // Whoever runs out of money still says what they found, and code checks it like everything else.
  const { ask } = team(client, { name, dollars: dollars * (1 - EDITOR), lastWords: true });
  const editor = team(client, { name: editorOf(name), dollars: dollars * EDITOR });

  /** One researcher. Invented words go back once: whoever makes them up a second time is not worth a third. What they
   * looked for and didn't find doesn't go back. With real questions the second look found the same every time. */
  const look = async (task: string, about: string): Promise<Found> => {
    const read: Read<Found> = async (said, id, left) => {
      const { findings, ...rest } = await as(Reply)(said, id, left);
      const { good, wrong, closed } = await proven(findings, open);
      if (left === 2 && wrong.length) {
        const quotes = wrong.map(({ url, quote }) => `- "${quote}" (${url})`).join("\n");
        throw new NotYet(
          `these words are not on their pages:\n${quotes}\nOpen the page and copy the words as they are, or leave the finding out. Then give everything again`,
        );
      }
      const not = closed.length ? `, and ${closed.length} on pages that don't open` : "";
      say(`${good.length} of ${findings.length} proven${not}, ${rest.missing.length} missing: ${about}`);
      return { ...rest, good };
    };
    return ask("researcher", `${task}\n\n${FORM}`, read);
  };

  const first = await look(`Find out: ${question}`, question);
  const apart = first.missing.filter(isUntried).slice(0, MORE);
  const known = first.good.map(({ claim, url }) => `- ${claim} (${url})`).join("\n");
  const more = await Promise.all(
    apart.map(({ what }) => {
      const rest = apart.filter((one) => one.what !== what).map((one) => `- ${one.what}`);
      const task = [
        `Find out: ${what}`,
        `It is one part of this question: ${question}${first.reading && `\nWhat it was taken to mean: ${first.reading}`}`,
        known && `This is known already, so leave it out:\n${known}`,
        rest.length && `Others look up these parts, so leave them out too:\n${rest.join("\n")}`,
      ];
      return look(task.filter(Boolean).join("\n\n"), what).catch((error: unknown): Found => {
        // One that fails doesn't take the others along. The answer says what is missing.
        const why = error instanceof Error ? error.message : String(error);
        say(`Nothing, because ${why}: ${what}`);
        return { reading: "", good: [], missing: [{ what, tried: "nobody got to it" }] };
      });
    }),
  );
  const all = [first, ...more].flatMap(({ good }) => good);
  const missing = [...first.missing.filter((one) => !apart.includes(one)), ...more.flatMap((one) => one.missing)];
  if (!all.length && !missing.length) throw new Error("Nobody found anything whose words are really on the page");

  // One number for each page, however many findings come from it.
  const urls = [...new Set(all.map(({ url }) => url))];
  const list = all
    .map(
      ({ claim, url, quote, published }) =>
        `[${urls.indexOf(url) + 1}] ${claim}\n    ${new URL(url).host}${published ? `, ${published}` : ""}: "${quote}"`,
    )
    .join("\n");
  const reading =
    first.reading && `\n\nThe question was unclear. It was taken to mean this, so say that first: ${first.reading}`;
  const gap = missing.length
    ? `\n\nNot found:\n${missing.map(({ what, tried }) => `- ${what} (${tried || "nobody got to it"})`).join("\n")}`
    : "";
  const text = await editor.ask(
    "editor",
    `Answer this question from the findings.\n\n${question}${reading}\n\n${list || "There are none."}${gap}`,
    (said) => {
      const cites = citesIn(said);
      if (urls.length && !cites.length)
        throw new NotYet("it names no finding. Put the number behind what it proves, such as [1]");
      const wrong = cites.filter((n) => n < 1 || n > urls.length);
      if (wrong.length) throw new NotYet(`there is no finding ${wrong.join(", ")}`);
      return said;
    },
  );
  // The addresses come from the findings and never from what was written.
  const used = citesIn(text).toSorted((a, b) => a - b);
  return [text, used.map((n) => `[${n}] ${urls[n - 1]!}`).join("\n")].filter(Boolean).join("\n\n");
}

/** The numbers that a text quotes, each once, also those in [1, 2]. */
const citesIn = (text: string) => [
  ...new Set(splitCites(text).flatMap((part) => (typeof part === "string" ? [] : part))),
];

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
    : await research(client, question, {
        name,
        dollars,
        open: (url) => readPage(url),
        say: (line) => console.error(line),
      });
  console.log(answer);
  const names = values.alone ? [`${name}:alone`] : [name, editorOf(name)];
  const costs = await Promise.all(names.map((one) => spent(client, one)));
  console.error(`$${costs.reduce((sum, cost) => sum + cost, 0).toFixed(2)}`);
}
