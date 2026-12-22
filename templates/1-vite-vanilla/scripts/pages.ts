// The two things plain HTML lacks when a site has a few pages:
//   <!-- include header -->   inserts src/partials/header.html and marks the current page in its links
//   <!-- code src/lib/x.ts | export function y -->   quotes code from a file, from that line to the next empty one
//   canonical, share tags, sitemap.xml and robots.txt, from SITE_URL and each page's own title and description
import { join } from "node:path";
import type { Plugin } from "vite";

const root = join(import.meta.dirname, "..");
const address = (file: string) => `/${file.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "")}`;

export function pages({ site, files }: { site: string; files: string[] }): Plugin {
  return {
    name: "pages",
    transformIndexHtml: {
      order: "pre",
      async handler(html, { path }) {
        const url = address(path.slice(1));
        for (const [mark, name] of html.matchAll(/<!-- include ([\w-]+) -->/g)) {
          const part = await Bun.file(join(root, `src/partials/${name}.html`)).text();
          html = html.replace(mark, part.replaceAll(`href="${url}"`, `href="${url}" aria-current="page"`));
        }
        for (const [mark, file, from] of html.matchAll(/<!-- code (\S+) \| (.+?) -->/g)) {
          const text = await Bun.file(join(root, file!)).text();
          const found = text.indexOf(from!);
          if (found < 0) throw new Error(`${path} quotes "${from}", which is no longer in ${file}`);
          const block = text
            .slice(text.lastIndexOf("\n", found) + 1)
            .split("\n\n")[0]!
            .trimEnd();
          const indent = /^ */.exec(block)![0];
          html = html.replace(mark, () => Bun.escapeHTML(block.replaceAll(new RegExp(`^${indent}`, "gm"), "")));
        }
        const pick = (pattern: RegExp) => pattern.exec(html)?.[1];
        const title = pick(/<title>(.*?)<\/title>/);
        const description = pick(/name="description"\s+content="(.*?)"/);
        if (!title || !description) throw new Error(`${path} needs a <title> and a meta description`);
        const share =
          url === "/404"
            ? `<meta name="robots" content="noindex">`
            : `<link rel="canonical" href="${site}${url}">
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
        .map(address)
        .filter((u) => u !== "/404")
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
