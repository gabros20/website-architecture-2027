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
  /** It came with hardly any text but with scripts, so its text may only be there in a browser. */
  needsBrowser?: boolean;
}

/** Longer pages are not read. */
const LONGEST = 2_000_000;
/** Shorter than any article. */
const THIN = 200;

/** Reads a page of the internet as text: the article, without menus and adverts. `only` keeps it on one site. */
export async function readPage(address: string, signal?: AbortSignal, only?: string): Promise<Page> {
  const url = new URL(address);
  const accept = "text/html, text/plain, text/markdown, application/json;q=0.9, */*;q=0.1";
  const answer = await outside(url, { headers: { accept }, hops: 5, most: LONGEST, signal, only });
  if (!answer.ok) throw new Refused(`The page answered ${answer.status}`);
  const [, kind = "", sub = ""] = /^(\w+)\/([\w.+-]+)/.exec(answer.headers.get("content-type") ?? "") ?? [];
  // Where it led in the end. The address before may be a short one, or belong to a newsletter.
  const at = answer.url;
  if (/^(html|xhtml\+xml)$/.test(sub))
    return readHtml(decode(new Uint8Array(await answer.arrayBuffer()), answer.headers.get("content-type")!), at);
  if (kind === "text" || /json$|xml$/.test(sub)) return { url: at, title: "", text: await answer.text() };
  await answer.body?.cancel();
  throw new Refused(
    `This is not a page but ${kind}/${sub}. Look for the same thing as a page, or the person can add it as a file`,
  );
}

/** Bytes as text, in the character set that the server or the head of the page names. */
export function decode(bytes: Uint8Array, type: string) {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const [, name = "utf-8"] = /charset="?([\w-]+)/i.exec(type) ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) ?? [];
  try {
    return new TextDecoder(name).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** A page that is there already. */
export async function readHtml(html: string, url: string): Promise<Page> {
  // Most servers never read a page, so the reader loads with the first one.
  const { htmlToText } = await import("./html.ts");
  const page = await htmlToText(html, url, LONGEST);
  const needsBrowser = page.text.length < THIN && html.includes("<script");
  return { url, ...page, ...(needsBrowser && { needsBrowser }) };
}
