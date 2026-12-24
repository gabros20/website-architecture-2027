import { Parser } from "htmlparser2";

// Reads a page once, from its first tag to its last. There is no tree and no guessing at layouts, because both take
// longer than the page is long: a stranger's page of 50 KB could keep the server busy for minutes.

/** So much is read in one go. Then whoever else is waiting gets a turn. */
const PIECE = 32_000;
/** Browsers don't nest deeper than 512 either. What comes after that isn't read. */
const DEEP = 512;

const UNSEEN = new Set(
  "script style noscript template svg math nav aside footer iframe object canvas video audio button select textarea dialog menu".split(
    " ",
  ),
);
const UNSEEN_ROLES = new Set("navigation banner contentinfo complementary search dialog alertdialog menu".split(" "));
/** They stand on lines of their own, with or without an empty line around them. */
const APART = new Set(
  "p div section article main header h1 h2 h3 h4 h5 h6 blockquote pre table form fieldset figure figcaption address details summary dl hr body".split(
    " ",
  ),
);
const LINES = new Set("br tr dt dd option legend caption".split(" "));
const EMPTY = new Set("br hr img input meta link base area col embed source track wbr param".split(" "));

type Attributes = Record<string, string>;
const isUnseen = (tag: string, a: Attributes) =>
  UNSEEN.has(tag) ||
  UNSEEN_ROLES.has(a.role ?? "") ||
  "hidden" in a ||
  // The same page in another language.
  (tag === "a" && "hreflang" in a) ||
  a["aria-hidden"] === "true" ||
  /display:\s*none|visibility:\s*hidden/i.test(a.style ?? "");

/** Text that grows, with no more than one empty line anywhere. */
class Words {
  #parts: string[] = [];
  length = 0;
  #breaks = 0;
  #isSpace = false;
  /** The lines before a `-` or a `#` that has no words yet. */
  #mark: number | undefined;
  /** Before the next word: 1 for a new line, 2 for an empty line as well. What follows a `-` or a `#` stays beside it. */
  apart(lines: number) {
    if (this.length && this.#mark === undefined) this.#breaks = Math.max(this.#breaks, lines);
  }
  #put(text: string) {
    const all = (this.length ? "\n".repeat(this.#breaks) : "") + text;
    this.#breaks = 0;
    this.#isSpace = false;
    this.#parts.push(all);
    this.length += all.length;
  }
  /** Words of the page. Any space between them is one space, and none at the beginning of a line. */
  add(text: string) {
    const words = text.replace(/\s+/g, " ");
    const isInside = this.length > 0 && !this.#breaks && this.#mark === undefined;
    if (words === "" || words === " ") {
      this.#isSpace ||= isInside && words === " ";
      return;
    }
    this.#put((isInside && (this.#isSpace || words.startsWith(" ")) ? " " : "") + words.trim());
    this.#isSpace = words.endsWith(" ");
    this.#mark = undefined;
  }
  /** Letters that stay as they are. */
  exact(text: string, isMark = false) {
    if (isMark) this.dropMark();
    const lines = this.#breaks;
    const isFree = this.#isSpace && !/^\s/.test(text);
    this.#put((isFree ? " " : "") + text);
    this.#mark = isMark ? lines : undefined;
  }
  /** An item without a word was only a place for a picture or a menu. */
  dropMark() {
    if (this.#mark === undefined) return;
    this.length -= this.#parts.pop()!.length;
    this.#breaks = this.#mark;
    this.#mark = undefined;
  }
  toString() {
    this.dropMark();
    return this.#parts.join("");
  }
}

export interface Said {
  title: string;
  text: string;
  author?: string;
  published?: string;
  site?: string;
  summary?: string;
}

/** The words of a page as Markdown, at most `most` letters, and what the page says about itself. */
export async function htmlToText(html: string, address: string, most: number): Promise<Said> {
  // The same words three times: of the page, of its main part, and of its article.
  const [all, main, article] = [new Words(), new Words(), new Words()];
  const about: Record<string, string> = {};
  const lists: (number | undefined)[] = [];
  let [base, title, data] = [address, "", ""];
  let [depth, unseen, mains, articles, howMany, tables, cells, row, pre] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let inside: "title" | "data" | undefined;
  let link: { to: string; text: string } | undefined;
  const state = { isOver: false };

  const put = (act: (words: Words) => void) => {
    act(all);
    if (mains) act(main);
    if (articles) act(article);
  };
  const say = (text: string) => {
    if (link) link.text += text;
    else put((words) => words.add(text));
  };
  const exact = (text: string, isMark = false) => {
    if (link) link.text += isMark ? "" : text;
    else put((words) => words.exact(text, isMark));
  };
  // In a cell a new line would end the row. Tables in tables are layout, not data.
  const apart = (lines: number) => (link || (cells && tables < 2) ? say(" ") : put((words) => words.apart(lines)));
  const endLink = () => {
    if (!link) return;
    const { to, text } = link;
    link = undefined;
    const words = text.replace(/\s+/g, " ");
    if (words.trim())
      say(`${words.startsWith(" ") ? " " : ""}[${words.trim()}](${to})${words.endsWith(" ") ? " " : ""}`);
  };

  const parser = new Parser({
    onopentag(tag, a) {
      if (!EMPTY.has(tag) && ++depth > DEEP) state.isOver = true;
      if (tag === "meta") about[(a.property ?? a.name ?? "").toLowerCase()] ??= a.content ?? "";
      if (tag === "base" && a.href) base = URL.parse(a.href, address)?.href ?? base;
      if (tag === "title" && !unseen && !title) inside = "title";
      if (tag === "script" && a.type === "application/ld+json") inside = "data";
      // The top of a page is its logo and its menu. The top of an article is its title.
      const isTop = tag === "header" && !mains && !articles;
      if (state.isOver || unseen || isTop || isUnseen(tag, a)) {
        if (!EMPTY.has(tag)) unseen++;
        return;
      }
      if (tag === "main" || a.role === "main") mains++;
      else if (mains && !EMPTY.has(tag)) mains++;
      if (tag === "article" && !articles) howMany++;
      if (tag === "article" || articles) articles += EMPTY.has(tag) ? 0 : 1;

      if (tag === "table") {
        if (++tables > 1) put((words) => words.apart(1));
        row = 0;
      }
      if (APART.has(tag)) apart(2);
      else if (LINES.has(tag)) apart(1);
      if (/^h[1-6]$/.test(tag)) exact(`${"#".repeat(Number(tag[1]))} `, true);
      else if (tag === "ul" || tag === "ol") {
        apart(lists.length ? 1 : 2);
        lists.push(tag === "ol" ? Number.parseInt(a.start ?? "1", 10) || 1 : undefined);
      } else if (tag === "li") {
        apart(1);
        const at = lists.length - 1;
        const number = lists[at];
        if (number !== undefined) lists[at] = number + 1;
        exact(`${"  ".repeat(Math.min(Math.max(at, 0), 6))}${number === undefined ? "-" : `${number}.`} `, true);
      } else if (tag === "pre") {
        if (!pre++) exact("```\n");
      } else if (tag === "code" && !pre) exact("`");
      else if (tag === "tr" && tables === 1) exact("|");
      else if (tag === "td" || tag === "th") {
        cells++;
        if (tables === 1) exact(" ", true);
      } else if (tag === "a") {
        endLink();
        const to = a.href?.startsWith("#") ? null : URL.parse(a.href ?? "", base);
        if (to && /^https?:$/.test(to.protocol) && a.href) link = { to: to.href, text: "" };
      }
    },
    ontext(text) {
      if (inside === "title") title += text;
      else if (inside === "data") data += text;
      else if (!unseen && !state.isOver) (pre ? exact : say)(text);
    },
    onclosetag(tag) {
      if (EMPTY.has(tag)) return;
      depth--;
      if (inside === "data") readData(data, about);
      if (inside) data = "";
      inside = undefined;
      if (unseen) {
        unseen--;
        return;
      }
      if (tag === "a") endLink();
      else if (tag === "pre") {
        if (!--pre) exact("\n```");
      } else if (tag === "code" && !pre) exact("`");
      else if (tag === "ul" || tag === "ol") lists.pop();
      else if (tag === "td" || tag === "th") {
        cells--;
        if (tables === 1) exact(" |");
        else say(" ");
        row++;
      } else if (tag === "tr" && tables === 1) {
        if (row > 0) exact(`\n|${" --- |".repeat(row)}`);
        row = Number.NEGATIVE_INFINITY;
      } else if (tag === "table") tables--;
      if (tag === "li" || /^h[1-6]$/.test(tag)) put((words) => words.dropMark());
      if (APART.has(tag) || ((tag === "ul" || tag === "ol") && !lists.length)) apart(2);
      else if (LINES.has(tag) || tag === "li") apart(1);
      if (mains) mains--;
      if (articles) articles--;
    },
  });
  for (let at = 0; at < html.length && !state.isOver && all.length < most; at += PIECE) {
    parser.write(html.slice(at, at + PIECE));
    // oxlint-disable-next-line no-await-in-loop -- one after the other is the point
    await new Promise((go) => setImmediate(go));
  }
  endLink();
  if (!state.isOver) parser.end();

  const isPage = (words: Words) => words.length >= 500 || words.length > all.length / 4;
  const words = howMany === 1 && isPage(article) ? article : isPage(main) && main.length ? main : all;
  const site = about["og:site_name"];
  const name = (title.trim() ? title : (about["og:title"] ?? "")).replace(/\s+/g, " ").trim();
  return {
    title: site && name.endsWith(site) ? name.slice(0, -site.length).replace(/\s*[|–—·:-]\s*$/, "") || name : name,
    text: words.toString().slice(0, most),
    author: about.author ?? about["article:author"],
    published: about["article:published_time"] ?? about.date,
    site,
    summary: about.description ?? about["og:description"],
  };
}

/** Many pages name their author and their day only in the data for search engines. */
function readData(text: string, about: Record<string, string>) {
  type Thing = { "@graph"?: Thing[]; author?: Thing | Thing[]; name?: unknown; datePublished?: unknown } | null;
  try {
    const found = JSON.parse(text) as Thing | Thing[];
    for (const thing of [found].flat().flatMap((one) => one?.["@graph"] ?? [one])) {
      const [author] = [thing?.author].flat();
      if (typeof author?.name === "string") about.author ??= author.name;
      if (typeof thing?.datePublished === "string") about["article:published_time"] ??= thing.datePublished;
    }
  } catch {
    // Broken data is no data.
  }
}
