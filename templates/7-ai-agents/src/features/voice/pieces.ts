import { locales, type Locale } from "../../words/locales.ts";

/** Cuts a long text at the ends of its sentences. A sentence that is too long itself is cut between two words. */
export function cutUp(text: string, most: number): string[] {
  const pieces: string[] = [];
  let open = "";
  for (const sentence of text
    .replace(/\s+/g, " ")
    .trim()
    .match(/.+?(?:[.!?…:;]["”’)]*(?=\s)|$)\s*/g) ?? [])
    for (const part of sentence.length > most
      ? sentence.match(new RegExp(`.{1,${most}}(?:\\s|$)|.{${most}}`, "g"))!
      : [sentence]) {
      if (open.length + part.length > most) {
        pieces.push(open.trim());
        open = "";
      }
      open += part;
    }
  return [...pieces, open.trim()].filter(Boolean);
}

const LINES = "p, h1, h2, h3, h4, h5, h6, li, tr";

/** An answer as somebody would read it out: no code, no buttons, no steps, and no numbers of sources. */
export function textsIn(answer: Element): string[] {
  // What the model wrote has no class. Only its tables stand in a box of their own.
  const blocks = [...answer.children].filter((block) =>
    block.matches(":is(p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote):not([class]), .scroll"),
  );
  const lines = blocks.flatMap((block) => (block.matches(LINES) ? [block] : [...block.querySelectorAll(LINES)]));
  return lines.flatMap((line) => {
    // Its paragraphs come one by one.
    if (line.matches("li:has(> p)")) return [];
    const copy = line.cloneNode(true) as Element;
    copy.querySelectorAll("sup, ul, ol, pre, button").forEach((element) => element.remove());
    copy.querySelectorAll("td, th").forEach((cell) => cell.append(", "));
    return copy.textContent.replace(/[\s,]+$/, "").trim() || [];
  });
}

/** Words that stand in nearly every sentence of a language and hardly in another one. */
const frequent: Record<Locale, RegExp> = {
  en: /(?<!\p{L})(the|and|of|to|is|in|you|that|it|for)(?!\p{L})/giu,
  hu: /(?<!\p{L})(az|és|hogy|nem|van|egy|ez|is|meg|de)(?!\p{L})/giu, // hungarian
};

/** Which language of the app a text is in, so the right voice reads it. The language of the page when nobody can tell. */
export function languageOf(text: string, page: Locale) {
  const found = (l: Locale) => text.match(frequent[l])?.length ?? 0;
  return locales.reduce((best, l) => (found(l) > found(best) ? l : best), page);
}
