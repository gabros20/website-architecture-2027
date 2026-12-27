// The two things plain HTML lacks when a site has a few pages:
//   <!-- include header -->   inserts src/partials/header.html and marks the current page in its links
//   {{about.title}}           a word from src/words/, in the language of the address
//   {{languages}}             a link to the same page in each other language, and nothing when there is one language
//   <!-- page about/index.html -->   the whole file of de/about/index.html: the same page, with German words
//   <!-- code src/lib/x.ts | export function y -->   quotes code from a file, from that line to the next empty one
//   canonical, hreflang, share tags, sitemap.xml and robots.txt, from SITE_URL and each page's own title and description
import { join } from "node:path";
import type { Plugin } from "vite";
import { highlight } from "./highlight.ts";
import { languages, words, type Lang } from "../src/words/index.ts";

const root = join(import.meta.dirname, "..");
/** de/about/index.html is the page /about in the language de. English has no folder of its own. */
function read(file: string): { lang: Lang; page: string } {
  const lang = languages.find((l) => file.startsWith(`${l}/`)) ?? "en";
  const rest = file.replace(new RegExp(`^${lang}/`), "");
  return { lang, page: `/${rest.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "")}` };
}

const prefix = (lang: string) => (lang === "en" ? "" : `/${lang}`);
// The start page of a language is /de, without a slash: the hosts drop a slash at the end (/de/ leads there).
const address = (lang: Lang, page: string) => (page === "/" ? prefix(lang) || "/" : prefix(lang) + page);

/** Whether a place in a page is between the "<" of a tag and its ">". */
const inAttribute = (html: string, at: number) => html.lastIndexOf("<", at) > html.lastIndexOf(">", at);

/** Puts the words of one language into a page. */
export function fill(html: string, lang: Lang, page = "/"): string {
  const others: Lang[] = languages.filter((other) => other !== lang);
  const all: Record<string, string> = {
    ...words[lang],
    lang,
    at: prefix(lang),
    home: address(lang, "/"),
    others: others.join(" "),
    languages: others
      .map((other) => {
        // A 404 has no twin worth visiting, so its switch leads to the other start page.
        const url = address(other, page === "/404" ? "/" : page);
        return `<a class="button quiet" href="${url}" hreflang="${other}" lang="${other}">${words[other].name}</a>`;
      })
      .join("\n"),
  };
  return html.replace(/\{\{([\w.]+)\}\}/g, (_, key: string, at: number) => {
    const word = all[key];
    if (word === undefined) throw new Error(`${page} asks for "${key}", which src/words/ does not have`);
    // A word may bring its own tags, but in an attribute a quote would end it.
    return inAttribute(html, at) ? word.replaceAll('"', "&quot;") : word;
  });
}

export function pages({ site, files }: { site: string; files: string[] }): Plugin {
  return {
    name: "pages",
    // In dev, /about and /de answer without a slash at the end, as they do on a host.
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const [path = "", query] = request.url!.split("?");
        if (files.includes(`${path.slice(1)}/index.html`)) request.url = query ? `${path}/?${query}` : `${path}/`;
        next();
      });
    },
    transformIndexHtml: {
      order: "pre",
      async handler(html, { path }) {
        const { lang, page } = read(path.slice(1));
        const url = address(lang, page);
        const stub = /<!-- page (\S+) -->/.exec(html)?.[1];
        if (stub) html = await Bun.file(join(root, stub)).text();
        for (const [mark, name] of html.matchAll(/<!-- include ([\w-]+) -->/g))
          html = html.replace(mark, await Bun.file(join(root, `src/partials/${name}.html`)).text());
        // The words go in before the quoted code, so the code on the page shows the file as it is written.
        html = fill(html, lang, page);
        // The language switch names another address, so it is never the current one.
        html = html.replaceAll(`href="${url}"`, (link) => `${link} aria-current="page"`);
        for (const [mark, file, from] of html.matchAll(/<!-- code (\S+) \| (.+?) -->/g)) {
          const text = await Bun.file(join(root, file!)).text();
          const found = text.indexOf(from!);
          if (found < 0) throw new Error(`${path} quotes "${from}", which is no longer in ${file}`);
          const block = text
            .slice(text.lastIndexOf("\n", found) + 1)
            .split("\n\n")[0]!
            .trimEnd();
          const indent = /^ */.exec(block)![0];
          const painted = highlight(block.replaceAll(new RegExp(`^${indent}`, "gm"), ""))
            .map(({ kind, text: code }) =>
              kind ? `<span class="${kind}">${Bun.escapeHTML(code)}</span>` : Bun.escapeHTML(code),
            )
            .join("");
          html = html.replace(mark, () => painted);
        }
        const pick = (pattern: RegExp) => pattern.exec(html)?.[1];
        const title = pick(/<title>(.*?)<\/title>/);
        const description = pick(/name="description"\s+content="(.*?)"/);
        if (!title || !description) throw new Error(`${path} needs a <title> and a meta description`);
        const alternates = languages
          .map((l) => `<link rel="alternate" hreflang="${l}" href="${site}${address(l, page)}">`)
          .concat(`<link rel="alternate" hreflang="x-default" href="${site}${address("en", page)}">`)
          .join("\n    ");
        const share =
          page === "/404"
            ? `<meta name="robots" content="noindex">`
            : `<link rel="canonical" href="${site}${url}">
    ${alternates}
    <meta property="og:type" content="website">
    <meta property="og:url" content="${site}${url}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${site}/share.png">
    <meta name="twitter:card" content="summary_large_image">`;
        return html.replace("</head>", `    ${share}\n  </head>`);
      },
    },
    generateBundle() {
      const urls = files
        .map(read)
        .filter(({ page }) => page !== "/404")
        .map(({ lang, page }) => address(lang, page))
        .sort();
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${site}${u}</loc></url>`).join("\n")}\n</urlset>\n`,
      });
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`,
      });
    },
  };
}
