// bun run page: writes the six demos and the comparisons into public/index.html, between the demos: and twice: marks.
// Names come from templates.json, weights from demos.json and bench/. With --check it fails when the page is behind.
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const json = (path: string) => Bun.file(join(root, path)).json();
const [{ templates }, { demos, measured }, single, vite, islands, next] = await Promise.all(
  ["templates.json", "site/demos.json", ...["single-html", "vite-react", "nextjs-islands", "nextjs-fullstack"].map((b) => `bench/${b}/results.json`)].map(json),
);

/** What this page adds to templates.json: the short address, the name in a start command, what the demo shows. */
const OWN: Record<string, { go: string; start: string; name: string; line: string; show: string }> = {
  "0-single-html": {
    go: "single-html", start: "single-html", name: "Single HTML file",
    line: "One file, no build. Like a Claude Artifact.",
    show: "Make an invitation, turn the card over, print it or send it as a link.",
  },
  "1-vite-vanilla": {
    go: "vite", start: "vite-vanilla", name: "Vite + vanilla TypeScript",
    line: "A few pages, no framework.",
    show: "Plan a booklet, turn its pages and print the sheets in the right order.",
  },
  "2-astro-vanilla": {
    go: "astro", start: "astro-vanilla", name: "Astro + vanilla JS",
    line: "Content sites with many pages and languages.",
    show: "Shaders you can push, a chair in 3D, a pinned scroll, and a graph of every frame.",
  },
  "3-astro-react-islands": {
    go: "astro-react", start: "react-islands", name: "Astro + React islands",
    line: "A static site with a few React parts.",
    show: "Plan a print day. A meter shows the moment React arrives.",
  },
  "4-react-spa": {
    go: "react-app", start: "react-spa", name: "React app",
    line: "Runs in the browser, behind a login, on an API you already have.",
    show: "Take machines back at the desk. Make the server fail and watch the click undo itself.",
  },
  "5-tanstack-start-fullstack": {
    go: "full-stack", start: "fullstack", name: "Full-stack React",
    line: "TanStack Start, accounts and a Postgres database.",
    show: "Make an account and book a machine. Let 50 people race for the same day.",
  },
};

const e = (text: string) => Bun.escapeHTML(text);
const rows = templates.map((t: any) => {
  const own = OWN[t.id]!;
  const [light, dark] = [t.accent?.light[0] ?? "#bc2408", t.accent?.dark[0] ?? "#ff7a5c"];
  return { ...own, id: t.id, step: t.stone, for: t.for, js: demos[t.id].js, colors: `--light: ${light}; --dark: ${dark}`, command: `bun run new ${own.start} my-project${t.demo ? " --blank" : ""}` };
});

const stair = `<nav class="stair" aria-label="The six templates">
${rows.map((r: any) => `  <a href="#${r.go}" class="tint" style="${r.colors}; --step: ${r.step}"><b>${r.step}</b><span>${e(r.name)}</span></a>`).join("\n")}
</nav>`;

const list = rows.map((r: any) => `<article class="demo tint" id="${r.go}" style="${r.colors}" data-step="${r.step}" data-name="${e(r.name)}" data-command="${r.command}">
  <a class="shot" href="/${r.go}" tabindex="-1" aria-hidden="true"><img src="/shots/${r.id}.webp" width="960" height="720" alt="" loading="lazy"></a>
  <div class="stack">
    <h3><b>${r.step}</b> ${e(r.name)}</h3>
    <p class="lead">${e(r.line)}</p>
    <p><strong>For</strong> ${e(r.for[0].toLowerCase() + r.for.slice(1))}.</p>
    <p><strong>In the demo</strong> ${e(r.show)}</p>
    <div class="cluster between"><a class="button main" href="/${r.go}">Open the demo</a><p class="small muted"><span class="figure">${r.js} KB</span> of JavaScript</p></div>
  </div>
</article>`).join("\n");

const start = ["TanStack Start", "Next.js"].map((app) => next.weight[app]["/tools"].js);
const twice: [string, string, number, string, number][] = [
  ["An invitation editor, the whole page", "Single HTML file", single.page.plain.brotli, "React", single.page.react.brotli],
  ["A booklet planner", "Vite + TypeScript", vite.js.plain, "React", vite.js.react],
  ["A page to read", "Astro", islands.weight.Astro["/how-lending-works"].js, "Next.js", islands.weight["Next.js"]["/how-lending-works"].js],
  ["A page with a planner", "Astro + React", islands.weight.Astro["/plan"].js, "Next.js", islands.weight["Next.js"]["/plan"].js],
  ["A list from a database", "Full-stack React", start[0], "Next.js", start[1]],
];
const most = Math.max(...twice.map((t) => t[4]));
const bar = (name: string, kb: number, ours: boolean) =>
  `<div class="bar-row${ours ? " ours" : ""}"><span>${name}</span><i style="--w: ${((kb / most) * 100).toFixed(1)}%"></i><b>${kb} KB</b></div>`;
const pairs = twice.map(([what, a, x, b, y]) => `<article>\n  <h3>${what}</h3>\n  ${bar(a, x, true)}\n  ${bar(b, y, false)}\n</article>`).join("\n");

const path = join(import.meta.dirname, "../public/index.html");
const before = await Bun.file(path).text();
let page = before;
const date = new Date(`${measured}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
for (const [mark, text] of Object.entries({ stair, demos: list, twice: pairs, date })) {
  const pattern = new RegExp(`(<!-- ${mark}:start -->)[\\s\\S]*?(<!-- ${mark}:end -->)`);
  if (!pattern.test(page)) throw new Error(`public/index.html has no ${mark}: marks`);
  page = page.replace(pattern, (_, a, b) => (mark === "date" ? `${a}${text}${b}` : `${a}\n${text}\n${b}`));
}
if (process.argv.includes("--check")) {
  if (page !== before) {
    console.error("✖ public/index.html is behind templates.json, demos.json or bench/. Run: bun run page");
    process.exit(1);
  }
} else await Bun.write(path, page);
console.log(`✔ page: ${rows.length} demos, ${twice.length} comparisons`);
