import type { Problem } from "../../words/index.ts";
import { KINDS, type Kind } from "./kinds.ts";
import { linesOf, usualSize } from "./pdf.ts";

/**
 * Turns a file into text, in the browser. The readers of PDF and Office files have had holes through which a prepared
 * file ran code. Here that can only reach the tab of the person who opened it, never the server. Each reader is loaded
 * when the first file of its kind arrives.
 */
export async function readFile(file: File): Promise<string[]> {
  const kind = KINDS.find((k) => file.name.toLowerCase().endsWith(`.${k}`));
  if (!kind) throw new Error("fileKind" satisfies Problem);
  if (file.size > 50_000_000) throw new Error("fileSize" satisfies Problem);
  let pages: string[];
  try {
    pages = await readers[kind](file);
  } catch (error) {
    console.error(error);
    throw new Error("fileBroken" satisfies Problem, { cause: error });
  }
  // A scan is a picture of a text. Reading that is another job.
  if (!pages.some((page) => page.trim())) throw new Error("fileEmpty" satisfies Problem);
  return pages;
}

const plain = async (file: File) => [await file.text()];

const readers: Record<Kind, (file: File) => Promise<string[]>> = {
  txt: plain,
  md: plain,
  csv: plain,
  json: plain,
  html: async (file) => [textOf(await file.text())],
  async pdf(file) {
    const { extractTextItems, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { items } = await extractTextItems(pdf);
    const usual = usualSize(items.flat());
    return items.map((page) => linesOf(page, usual));
  },
  async docx(file) {
    const { default: mammoth } = await import("mammoth");
    const { value } = await mammoth.convertToHtml(
      { arrayBuffer: await file.arrayBuffer() },
      { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" })) },
    );
    return [textOf(value)];
  },
  async xlsx(file) {
    const { default: readSheets } = await import("read-excel-file/browser");
    const sheets = await readSheets(file);
    return sheets.map(({ sheet, data }) => {
      const rows = data.map((row) =>
        row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : (cell ?? ""))).join(" | "),
      );
      return `# ${sheet}\n\n${rows.join("\n")}`;
    });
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
