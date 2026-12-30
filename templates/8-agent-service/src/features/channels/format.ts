// What a model writes, as a chat shows it. For Telegram only its few tags, with everything else as text. Telegram also has a format
// that takes markdown as it is. It opens the address of every picture in there by itself, so a stranger's page could
// have private words carried away in one. Nothing here is ever loaded before somebody taps on it.

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// The words of a link hold no "[". Otherwise every one of them would search the whole line, and a line full of them would
// stop the server.
const INLINE =
  /`([^`\n]+)`|\*\*(.+?)\*\*|(?<![\w*])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![\w*])|!?\[([^[\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g;

/** Where a link leads. `host` is empty when its words say that already. */
function leads(words: string, to: string) {
  const url = URL.parse(to);
  if (!url || !/^https?:$/.test(url.protocol)) return undefined;
  const host = url.host.replace(/^www\./, "");
  // Only when the words are this very address, and not another one with this host somewhere in it.
  const said = words.replace(/^(https?:\/\/)?(www\.)?/, "");
  const isSaid = said.startsWith(host) && /^([/?#]|$)/.test(said.slice(host.length));
  return { href: url.href, host: isSaid ? "" : host };
}

/** A link says where it leads: its words come from a model that may have read a stranger's page. */
function link(words: string, to: string) {
  const at = leads(words, to);
  if (!at) return `${escape(words)} (${escape(to)})`;
  const shown = at.host && ` (${escape(at.host)})`;
  return `<a href="${escape(at.href).replaceAll('"', "&quot;")}">${escape(words)}</a>${shown}`;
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

const LINK = /!?\[([^[\]\n]*)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g;

const GAP = "\u200b";
/** Text that can't begin anything by itself: no mention, no picture, no link of a form that we don't know, no code. */
const unread = (text: string) =>
  text
    .replace(/<(?=\S)|&(lt|#0*60|#x0*3c);/gi, `<${GAP}`)
    .replace(/!(?=\[)/g, `!${GAP}`)
    .replace(/\](?=[([:])/g, "]\\")
    .replaceAll("`", "'");

/** Links that say where they lead. A picture is one too, because Slack would open its address. */
function linked(text: string) {
  let made = "";
  let at = 0;
  for (const found of text.matchAll(LINK)) {
    const [all, words = "", to = ""] = found;
    const place = leads(words, to);
    made += unread(text.slice(at, found.index));
    const name = unread(words || "link");
    // A sign before it could make it something else.
    const gap = /[!\\\]]$/.test(made) ? GAP : "";
    made += place ? `${gap}[${name}](${place.href})${place.host && ` (${place.host})`}` : `${name} (${unread(to)})`;
    at = found.index + all.length;
  }
  return made + unread(text.slice(at));
}

const SHORT = /(?<!`)(`{1,2})(?!`)([^\n]+?)(?<!`)\1(?!`)/;
function lineOf(text: string) {
  // Code as the words of a link would hide the link from us.
  const parts = text.replace(/\[`([^`\]\n]+)`\](?=\()/g, "[$1]").split(SHORT);
  let made = "";
  // Every third one is code, and the one before it says with how many signs it began.
  for (let i = 0; i < parts.length; i += 3) {
    made += linked(parts[i]!);
    const code = parts[i + 2];
    if (code === undefined) break;
    const inside = code.replaceAll("`", "'").trim();
    // After a \ the sign would be a letter.
    made += inside && `${made.endsWith("\\") ? GAP : ""}\`${inside}\``;
  }
  return made;
}

/**
 * Slack reads markdown itself, and nobody knows exactly how. So what is code is decided here, and written in the one way
 * that everybody reads the same: three signs alone at the beginning of a line, or one sign on each side. Code stays as it
 * is, everything else goes through `unread`: `<!channel>` would call everybody.
 */
export function toSlack(text: string) {
  const made: string[] = [];
  let fence = "";
  for (const line of text.split(/\r?\n/)) {
    const [, signs = "", more = ""] = /^\s*(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (fence) {
      const isEnd = signs[0] === fence[0] && signs.length >= fence.length && !more.trim();
      made.push(isEnd ? "```" : line.replaceAll("```", `\`\`${GAP}\``));
      if (isEnd) fence = "";
    } else if (signs && !more.includes("`")) {
      fence = signs;
      made.push(`\`\`\`${/^\s*[\w+#.-]*/.exec(more)![0].trim()}`);
    } else made.push(lineOf(line.replace(/~{3,}/g, "~~")));
  }
  if (fence) made.push("```");
  return made.join("\n");
}

/**
 * GitHub, with the same care as Slack, and two more: `@name` would call that person or a whole team, and `#12` would leave
 * a trace in another issue. In code and in addresses neither does anything.
 */
export const toGithub = (text: string) =>
  toSlack(text)
    .split(/(^```[^]*?^```$|`[^`\n]+`|https?:\/\/[^\s)]+)/m)
    .map((piece, i) => (i % 2 ? piece : piece.replace(/@(?=\w)/g, `@${GAP}`).replace(/(#|\bGH-)(?=\d)/gi, `$1${GAP}`)))
    .join("");

const isEnd = (row: string) => /^```[ \t]*\r?$/.test(row);
/** Text and blocks of code in turns, the text first. A fence that nobody closes is text. It walks through the lines once:
 * a pattern would look for the end again from every fence. */
function pieces(text: string) {
  const rows = text.split("\n");
  const last = rows.findLastIndex(isEnd);
  const made: string[] = [];
  let from = 0;
  for (let at = 0; at < last; at++) {
    if (!rows[at]!.startsWith("```")) continue;
    const start = at++;
    while (!isEnd(rows[at]!)) at++;
    made.push(rows.slice(from, start).join("\n"), rows.slice(start, at + 1).join("\n"));
    from = at + 1;
  }
  return [...made, rows.slice(from).join("\n")];
}

/** As somebody would read it out: no code, no signs and no addresses. */
export const toSpeech = (text: string) =>
  pieces(text)
    .filter((_, i) => i % 2 === 0)
    .join("\n")
    .replace(LINK, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^[^\S\n]*(#{1,6}|[-*>]|[-|:][-|: ]*\|)\s+/gm, "")
    .replace(/[*`|]/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();

/** Cuts a long answer between paragraphs. A block of code that is longer than a message goes on as code in the next. */
export function split(given: string, most: number): string[] {
  // An answer that was cut off can end inside its code.
  const text = (given.match(/^```/gm) ?? []).length % 2 ? given + "\n```" : given;
  const parts: string[] = [];
  let part = "";
  const end = () => {
    if (part.trim()) parts.push(part.trim());
    part = "";
  };
  const blocks = pieces(text)
    .flatMap((piece, i) => (i % 2 ? [piece] : piece.split(/\n\s*\n/)))
    .filter((block) => block.trim());
  for (const block of blocks) {
    if (part && part.length + block.length + 2 > most) end();
    if (block.length <= most) {
      part += (part && "\n\n") + block.replace(/^\n+/, "").trimEnd();
      continue;
    }
    // It is repeated in every part, so a line that long is text.
    const [open] = /^```.{0,50}$/m.exec(block.split("\n", 1)[0]!) ?? [""];
    const rows = open ? block.split("\n").slice(1, -1) : block.split("\n");
    const short = rows.flatMap((row) => (row.length > most / 2 ? row.match(/.{1,1000}/gu)! : [row]));
    let some: string[] = [];
    const wrap = () => (open ? [open, ...some, "```"] : some).join("\n");
    const empty = open ? open.length + 4 : -1;
    let size = empty;
    for (const piece of short) {
      if (some.length && size + piece.length + 1 > most) {
        parts.push(wrap());
        [some, size] = [[], empty];
      }
      some.push(piece);
      size += piece.length + 1;
    }
    part = wrap();
  }
  end();
  return parts;
}
