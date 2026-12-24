import { outside, Refused } from "./outside.server.ts";

export interface Page {
  url: string;
  title: string;
  /** Markdown, or the text as it is. */
  text: string;
  /** What the page says about itself. */
  author?: string;
  published?: string;
  site?: string;
  summary?: string;
}

/** Longer pages are not read: taking them apart would keep the server busy. */
const LONGEST = 2_000_000;
// It would ask other services about some sites, past our own checks.
const never = () => Promise.reject(new Error("The reader may not call anybody"));

/** Reads a page of the internet as text: the article, without menus and adverts. `only` keeps it on one site. */
export async function readPage(address: string, signal?: AbortSignal, only?: string): Promise<Page> {
  const url = new URL(address);
  const accept = "text/html, text/plain, text/markdown, application/json;q=0.9, */*;q=0.1";
  const answer = await outside(url, { headers: { accept }, hops: 5, most: LONGEST, signal, only });
  if (!answer.ok) throw new Refused(`The page answered ${answer.status}`);
  const [, kind = "", sub = ""] = /^(\w+)\/([\w.+-]+)/.exec(answer.headers.get("content-type") ?? "") ?? [];
  if (/^(html|xhtml\+xml)$/.test(sub)) return readHtml(await answer.text(), url.href);
  if (kind === "text" || /json$|xml$/.test(sub)) return { url: url.href, title: "", text: await answer.text() };
  await answer.body?.cancel();
  throw new Refused(`This is not a page but ${kind}/${sub}. The person can add it as a file`);
}

export async function readHtml(html: string, url: string): Promise<Page> {
  // Together they take a few megabytes and most servers never read a page, so they load with the first one.
  const [{ Defuddle }, { parseHTML }] = await Promise.all([import("defuddle/node"), import("linkedom")]);
  const { document } = parseHTML(html);
  const { title, content, author, published, site, description } = await Defuddle(document, url, {
    markdown: true,
    useAsync: false,
    fetch: never as never,
  });
  return { url, title, text: content, author, published, site, summary: description };
}
