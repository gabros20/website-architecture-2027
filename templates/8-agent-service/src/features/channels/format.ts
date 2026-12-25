// What a model writes, as Telegram shows it. Only its few tags, with everything else as text. Telegram also has a format
// that takes markdown as it is. It opens the address of every picture in there by itself, so a stranger's page could
// have private words carried away in one. Nothing here is ever loaded before somebody taps on it.

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const INLINE =
  /`([^`\n]+)`|\*\*(.+?)\*\*|(?<![\w*])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![\w*])|!?\[([^\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g;

/** A link says where it leads: its words come from a model that may have read a stranger's page. */
function link(words: string, to: string) {
  const url = URL.parse(to);
  if (!url || !/^https?:$/.test(url.protocol)) return `${escape(words)} (${escape(to)})`;
  const host = url.host.replace(/^www\./, "");
  // Only when the words are this very address, and not another one with this host somewhere in it.
  const said = words.replace(/^(https?:\/\/)?(www\.)?/, "");
  const shown = said.startsWith(host) && /^([/?#]|$)/.test(said.slice(host.length)) ? "" : ` (${escape(host)})`;
  return `<a href="${escape(url.href).replaceAll('"', "&quot;")}">${escape(words)}</a>${shown}`;
}

function inline(text: string): string {
  let made = "";
  let at = 0;
  for (const found of text.matchAll(INLINE)) {
    const [all, code, bold, slanted, words, to] = found;
    made += escape(text.slice(at, found.index));
    if (code !== undefined) made += `<code>${escape(code)}</code>`;
    else if (bold !== undefined) made += `<b>${inline(bold)}</b>`;
    else if (slanted !== undefined) made += `<i>${escape(slanted)}</i>`;
    else made += link(words!, to!);
    at = found.index + all.length;
  }
  return made + escape(text.slice(at));
}

function lines(text: string) {
  return text
    .split("\n")
    .map((line) => {
      const heading = /^#{1,6}\s+(.*)$/.exec(line)?.[1];
      if (heading !== undefined) return `<b>${inline(heading.replaceAll("**", ""))}</b>`;
      return inline(line.replace(/^(\s*)[-*]\s+/, "$1• "));
    })
    .join("\n");
}

export const toHtml = (text: string) =>
  text
    .split(/^```.*$/m)
    .map((piece, i) => {
      if (i % 2) return `<pre>${escape(piece.replace(/^\n|\n$/g, ""))}</pre>`;
      // A table only makes sense when all letters have the same width.
      return piece
        .split(/((?:^\|.*$\n?){2,})/m)
        .map((part, j) => (j % 2 ? `<pre>${escape(part.trimEnd())}</pre>\n` : lines(part)))
        .join("");
    })
    .join("");

/** Telegram takes 4,096 letters. The signs of the markdown count here, and a link gets a few more letters. */
const MOST = 3_500;

/** Cuts a long answer between paragraphs. A block of code that is longer than a message goes on as code in the next. */
export function split(given: string, most = MOST): string[] {
  // An answer that was cut off can end inside its code.
  const text = (given.match(/^```/gm) ?? []).length % 2 ? given + "\n```" : given;
  const parts: string[] = [];
  let part = "";
  const end = () => {
    if (part.trim()) parts.push(part.trim());
    part = "";
  };
  const blocks = text
    .split(/(^```[^]*?^```[ \t]*$)/m)
    .flatMap((piece, i) => (i % 2 ? [piece] : piece.split(/\n\s*\n/)))
    .filter((block) => block.trim());
  for (const block of blocks) {
    if (part && part.length + block.length + 2 > most) end();
    if (block.length <= most) {
      part += (part && "\n\n") + block.replace(/^\n+|\s+$/g, "");
      continue;
    }
    const [open] = /^```.*$/m.exec(block) ?? [""];
    const rows = open ? block.split("\n").slice(1, -1) : block.split("\n");
    const pieces = rows.flatMap((row) => (row.length > most / 2 ? row.match(/.{1,1000}/gu)! : [row]));
    let some: string[] = [];
    const wrap = () => (open ? [open, ...some, "```"] : some).join("\n");
    for (const piece of pieces) {
      if (some.length && wrap().length + piece.length + 1 > most) {
        parts.push(wrap());
        some = [];
      }
      some.push(piece);
    }
    part = wrap();
  }
  end();
  return parts;
}
