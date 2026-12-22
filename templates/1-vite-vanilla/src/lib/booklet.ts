/** Which page goes where when you fold sheets into a booklet. Plain functions, no DOM. */

/** Page numbers next to each other. Null is a page that stays empty. */
export type Side = [left: number | null, right: number | null];
export interface Sheet {
  front: Side;
  back: Side;
}
export interface Booklet {
  pages: number;
  paper: "a4" | "a3";
}

export const start: Booklet = { pages: 16, paper: "a4" };

/** A folded sheet has four pages, so the number of sheets is the pages divided by four, rounded up. */
export function sheets(pages: number): Sheet[] {
  const count = Math.ceil(pages / 4);
  const page = (n: number) => (n <= pages ? n : null);
  return Array.from({ length: count }, (_, i) => {
    const low = 2 * i + 1;
    const high = 4 * count - 2 * i;
    return { front: [page(high), page(low)], back: [page(low + 1), page(high - 1)] };
  });
}

/** The sheet a page is printed on, counted from the outside. */
export const sheetOf = (page: number, pages: number) =>
  Math.ceil(Math.min(page, 4 * Math.ceil(pages / 4) + 1 - page) / 2) - 1;

/** Reads a booklet from an address such as ?pages=24&paper=a3. Anything odd becomes something that works. */
export function parse(search: string): Booklet {
  const query = new URLSearchParams(search);
  const pages = Number.parseInt(query.get("pages") ?? "", 10);
  return {
    pages: Number.isNaN(pages) ? start.pages : Math.min(64, Math.max(4, pages)),
    paper: query.get("paper") === "a3" ? "a3" : "a4",
  };
}

export const address = ({ pages, paper }: Booklet) => `?pages=${pages}&paper=${paper}`;
