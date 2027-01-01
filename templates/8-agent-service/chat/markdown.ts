// Turns what the model writes into elements. Text only ever becomes text and an address only a link to the web, a mail
// or a phone, so nothing in an answer can run, load or look like a part of the site.

import { hostBeside } from "../src/lib/host.ts";

const INLINE =
  /\*\*(.+?)\*\*|`([^`]+)`|\[([^[\]]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)|(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)])/g;

/** A link to somewhere else says where, because its words come from a model that may have read a stranger's page. */
function link(words: string, to: string): Node {
  const url = URL.parse(to, location.href);
  if (!url || !/^(https?|mailto|tel):$/.test(url.protocol)) return new Text(words);
  const a = document.createElement("a");
  a.href = url.href;
  a.textContent = words;
  if (url.origin !== location.origin) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    const host = hostBeside(words, url);
    if (host) {
      const both = document.createDocumentFragment();
      both.append(a, ` (${host})`);
      return both;
    }
  }
  return a;
}

function inline(text: string): Node[] {
  const nodes: Node[] = [];
  let at = 0;
  for (const found of text.matchAll(INLINE)) {
    const [all, bold, code, words, to, address] = found;
    nodes.push(new Text(text.slice(at, found.index)));
    if (bold !== undefined || code !== undefined)
      nodes.push(element(bold === undefined ? "code" : "strong", code ?? bold!));
    else nodes.push(link(words ?? address!, to ?? address!));
    at = found.index + all.length;
  }
  nodes.push(new Text(text.slice(at)));
  return nodes;
}

function element(tag: string, text: string, ...more: Node[]) {
  const made = document.createElement(tag);
  made.append(...(tag === "code" || tag === "pre" ? [text] : inline(text)), ...more);
  return made;
}

export function render(text: string): Node[] {
  const blocks: Node[] = [];
  for (const [i, piece] of text.split(/^```.*$/m).entries()) {
    if (i % 2) {
      blocks.push(element("pre", piece.trim()));
      continue;
    }
    for (const block of piece.split(/\n\s*\n/)) {
      let list: HTMLElement | undefined;
      let lines: string[] = [];
      const flush = () => {
        if (lines.length) blocks.push(element("p", lines.join("\n")));
        lines = [];
      };
      for (const line of block.split("\n").filter((l) => l.trim())) {
        const [, mark, item] = /^\s*([-*•]|\d+[.)])\s+(.*)$/.exec(line) ?? [];
        const heading = /^#{1,6}\s+(.*)$/.exec(line)?.[1];
        if (item !== undefined) {
          flush();
          if (!list) blocks.push((list = document.createElement(/\d/.test(mark!) ? "ol" : "ul")));
          list.append(element("li", item));
        } else if (list && /^\s/.test(line)) list.lastElementChild!.append(" ", ...inline(line.trim()));
        else {
          list = undefined;
          if (heading !== undefined) lines.push(`**${heading.replaceAll("**", "")}**`);
          else lines.push(line);
        }
      }
      flush();
    }
  }
  return blocks;
}
