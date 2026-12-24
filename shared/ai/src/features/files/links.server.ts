import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { readPage, type Page } from "../../server/page.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { pay } from "../usage/pay.server.ts";
import type { About } from "./kinds.ts";
import { addFile } from "./store.server.ts";

/** One short line, or nothing. */
const line = (text: string | undefined, most = 200) => text?.replace(/\s+/g, " ").trim().slice(0, most) || undefined;

/** Reads a page of the internet once and keeps its text like a file, with who wrote it and when. */
export async function addLink(db: Db, userId: string, { id, address }: { id: string; address: string }) {
  let page: Page | undefined;
  // It costs us next to nothing. The price is there so that nobody lets us fetch pages all day.
  const paid = await pay(db, userId, "page", DOLLAR / 1000, async () => {
    page = await readPage(address).catch((error: unknown) => {
      console.error(error);
      return undefined;
    });
    return { got: undefined, cost: DOLLAR / 1000 };
  });
  if (!paid.ok) throw new Expected("limit");
  if (!page?.text.trim()) throw new Expected("linkBroken");
  const { url, title, text, author, published, site, summary } = page;
  const more = {
    author: line(author),
    published: line(published, 40),
    site: line(site),
    summary: line(summary, 1_000),
  };
  const about: About = { kind: "link", address: url, ...more };
  await addFile(db, userId, { id, name: line(title) ?? new URL(url).host, pages: [text], about });
}
