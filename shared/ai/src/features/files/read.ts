import { Expected } from "../../lib/expected.ts";
import { KINDS, type Picture } from "./kinds.ts";
import { linesOf, usualSize } from "./pdf.ts";
import { look, SIDE, small } from "./picture.ts";

export interface Read {
  pages: string[];
  /** What a picture shows. */
  about?: Picture | undefined;
}

interface How {
  /** The language of the page. */
  language: string;
  /** How far it is with the pages that a model has to read. */
  tell: (done: number, all: number) => void;
}

/**
 * Turns a file into text, in the browser. The readers of PDF and Office files have had holes through which a prepared
 * file ran code. Here that can only reach the tab of the person who opened it, never the server. Each reader is loaded
 * when the first file of its kind arrives.
 * Only pictures and scanned pages go to a model, through `look`.
 */
export async function readFile(file: File, how: How): Promise<Read> {
  const kind = KINDS.find((k) => file.name.toLowerCase().endsWith(`.${k}`));
  if (!kind) throw new Expected("fileKind");
  if (file.size > 50_000_000) throw new Expected("fileSize");
  let read: Read;
  try {
    read = await readers[kind]!(file, how);
  } catch (error) {
    if (error instanceof Expected) throw error;
    console.error(error);
    throw new Expected("fileBroken");
  }
  if (!read.pages.some((page) => page.trim())) throw new Expected("fileEmpty");
  return read;
}

const plain = async (file: File) => ({ pages: [await file.text()] });

const picture = async (file: File, { language }: How) => {
  const { text, about } = await look(await small(file), "picture", language);
  return { pages: [text], about };
};

/** The most scanned pages in one file. */
const SCANS = 100;

const readers: Record<string, (file: File, how: How) => Promise<Read>> = {
  jpg: picture,
  jpeg: picture,
  png: picture,
  webp: picture,
  txt: plain,
  md: plain,
  csv: plain,
  json: plain,
  html: async (file) => ({ pages: [textOf(await file.text())] }),
  async pdf(file, { language, tell }) {
    const { extractTextItems, getDocumentProxy, inspectPages, renderPageAsImage } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { items } = await extractTextItems(pdf);
    const usual = usualSize(items.flat());
    const pages = items.map((page) => linesOf(page, usual));

    // A scan is a picture of a page: next to no text, and a picture nearly as large as the page.
    const bare = pages.flatMap((page, i) => (page.trim().length < 20 ? [i + 1] : []));
    const seen = bare.length ? (await inspectPages(pdf, { pages: bare })).pages : [];
    const scans = bare.filter((_, i) => seen[i]!.imageCoverage > 0.3);
    if (scans.length > SCANS) throw new Expected("fileScans");
    let done = 0;
    const next = scans.values();
    // Three at once. They share one list, so each takes the next page that nobody has.
    const work = Array.from({ length: 3 }, async () => {
      for (const n of next) {
        const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 });
        const size = width > height ? { width: SIDE } : { height: SIDE };
        const image = await renderPageAsImage(pdf, n, { ...size, format: "jpeg", quality: 0.85 });
        const { text } = await look(
          new Blob([image as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }),
          "page",
          language,
        );
        pages[n - 1] = text;
        tell(++done, scans.length);
      }
    });
    if (scans.length) tell(0, scans.length);
    await Promise.all(work);
    return { pages };
  },
  async docx(file) {
    const { default: mammoth } = await import("mammoth");
    const { value } = await mammoth.convertToHtml(
      { arrayBuffer: await file.arrayBuffer() },
      { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" })) },
    );
    return { pages: [textOf(value)] };
  },
  async xlsx(file) {
    const { default: readSheets } = await import("read-excel-file/browser");
    const sheets = await readSheets(file);
    const pages = sheets.map(({ sheet, data }) => {
      const rows = data.map((row) =>
        row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : (cell ?? ""))).join(" | "),
      );
      return `# ${sheet}\n\n${rows.join("\n")}`;
    });
    return { pages };
  },
};

/** HTML as text with headings, lists and tables. A parsed document runs no scripts and loads nothing. */
function textOf(html: string) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  body.querySelectorAll("script, style, noscript, template").forEach((element) => element.remove());
  for (const cell of body.querySelectorAll("td + td, th + th, td + th, th + td")) cell.prepend(" | ");
  for (const item of body.querySelectorAll("li")) item.prepend("- ");
  for (const title of body.querySelectorAll("h1, h2, h3, h4, h5, h6"))
    title.prepend(`${"#".repeat(Number(title.tagName[1]))} `);
  for (const line of body.querySelectorAll("li, tr, br")) line.append("\n");
  for (const block of body.querySelectorAll(
    "p, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, pre, section, article, div",
  )) {
    // Paragraphs inside a cell or a list item stay on its line.
    if (block.closest("li, td, th") && !/^(UL|OL|TABLE)$/.test(block.tagName)) block.append(" ");
    else block.append("\n\n");
  }
  return body.textContent
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
