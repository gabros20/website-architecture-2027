// bun run page: src/page.html + words/<language>.ts → public/index.html (English) and public/hu/index.html (Hungarian).
// Weights come from demos.json and bench/, steps and colours from templates.json. With --check it fails when a page is behind.
import { join } from "node:path";
import pkg from "../package.json";
import { en, type Words } from "../words/en.ts";
import { hu } from "../words/hu.ts";

const root = join(import.meta.dirname, "../..");
const json = (path: string) => Bun.file(join(root, path)).json();
const [catalog, { demos, measured }, single, vite, islands, next, chat] = await Promise.all(
  ["templates.json", "site/demos.json", ...["single-html", "vite-react", "nextjs-islands", "nextjs-fullstack", "ai-chat"].map((b) => `bench/${b}/results.json`)].map(json),
);

/** One that is still being built has no demo yet. */
const templates = catalog.templates.filter((t: any) => t.status === "ready");

/** What this page adds to templates.json: the short address and the name in a start command. */
const OWN: Record<string, { go: string; start: string }> = {
  "0-single-html": { go: "single-html", start: "single-html" },
  "1-vite-vanilla": { go: "vite", start: "vite-vanilla" },
  "2-astro-vanilla": { go: "astro", start: "astro-vanilla" },
  "3-astro-react-islands": { go: "astro-react", start: "react-islands" },
  "4-react-spa": { go: "react-app", start: "react-spa" },
  "5-tanstack-start-fullstack": { go: "full-stack", start: "tanstack" },
  "5-nextjs-fullstack": { go: "nextjs", start: "nextjs" },
  "6-ai-chat": { go: "ai-chat", start: "ai-chat" },
  "7-ai-agents": { go: "ai-agents", start: "ai-agents" },
};

/** Every language: its words, its address, where its short links start and how it writes numbers. */
const LANGUAGES = [
  { lang: "en", words: en, path: "/", base: "", locale: "en-GB", file: "public/index.html", other: "hu" },
  { lang: "hu", words: hu as Words, path: "/hu", base: "/hu", locale: "hu-HU", file: "public/hu/index.html", other: "en" },
];
const NAMES: Record<string, string> = { en: "English", hu: "Magyar" };

const e = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const start = ["TanStack Start", "Next.js"].map((app) => next.weight[app]["/tools"].js);

function render(source: string, { lang, words, path, base, locale, other }: (typeof LANGUAGES)[number]): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const date = new Date(`${measured}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const rows = templates.map((t: any) => {
    const own = OWN[t.id]!;
    const [light, dark] = [t.accent?.light[0] ?? "#bc2408", t.accent?.dark[0] ?? "#ff7a5c"];
    const text = words.templates[t.id as keyof Words["templates"]];
    return { ...own, ...text, id: t.id, step: t.stone, js: demos[t.id].js, colors: `--light: ${light}; --dark: ${dark}`, command: `bun run new ${own.start} my-project${t.demo ? " --blank" : ""}` };
  });

  const stair = `<nav class="stair" aria-label="${e(words.stair)}">
${rows.map((r: any) => `  <a href="#${r.go}" class="tint" style="${r.colors}; --step: ${r.step}"><b>${r.step}</b><span>${e(r.name)}</span></a>`).join("\n")}
</nav>`;

  const list = rows.map((r: any) => `<article class="demo tint" id="${r.go}" style="${r.colors}" data-step="${r.step}" data-name="${e(r.name)}" data-command="${r.command}">
  <a class="shot" href="${base}/${r.go}" tabindex="-1" aria-hidden="true"><img src="/shots/${r.id}.${lang}.webp" width="960" height="720" alt="" loading="lazy"></a>
  <div class="stack">
    <h3><b>${r.step}</b> ${e(r.name)}</h3>
    <p class="lead">${e(r.line)}</p>
    <p><strong>${e(words.demos.for)}</strong> ${e(r.for)}</p>
    <p><strong>${e(words.demos.inDemo)}</strong> ${e(r.show)}</p>
    <div class="cluster between"><a class="button main" href="${base}/${r.go}">${e(words.demos.button)}</a><p class="small muted"><span class="figure">${number.format(r.js)} KB</span> ${e(words.demos.js)}</p></div>
  </div>
</article>`).join("\n");

  const name = (id: keyof Words["templates"]) => words.templates[id].name;
  const p = words.twice.pairs;
  const twice: [string, string, number, string, number][] = [
    [p.editor, name("0-single-html"), single.page.plain.brotli, "React", single.page.react.brotli],
    [p.planner, "Vite + TypeScript", vite.js.plain, "React", vite.js.react],
    [p.read, "Astro", islands.weight.Astro["/how-lending-works"].js, "Next.js", islands.weight["Next.js"]["/how-lending-works"].js],
    [p.plan, "Astro + React", islands.weight.Astro["/plan"].js, "Next.js", islands.weight["Next.js"]["/plan"].js],
    [p.list, name("5-tanstack-start-fullstack"), start[0], "Next.js", start[1]],
    [p.chat, name("6-ai-chat"), chat.kb.own.brotli, "useChat", chat.kb.sdk.brotli],
  ];
  const most = Math.max(...twice.map((t) => t[4]));
  const bar = (label: string, kb: number, ours: boolean) =>
    `<div class="bar-row${ours ? " ours" : ""}"><span>${e(label)}</span><i style="--w: ${((kb / most) * 100).toFixed(1)}%"></i><b>${number.format(kb)} KB</b></div>`;
  const pairs = twice.map(([what, a, x, b, y]) => `<article>\n  <h3>${e(what)}</h3>\n  ${bar(a, x, true)}\n  ${bar(b, y, false)}\n</article>`).join("\n");

  const url = (to: string) => pkg.config.origin + to;
  const alternates = [
    `<link rel="canonical" href="${url(path)}">`,
    ...LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.lang}" href="${url(l.path)}">`),
    `<link rel="alternate" hreflang="x-default" href="${url("/")}">`,
  ].join("\n");
  const to = LANGUAGES.find((l) => l.lang === other)!;
  const { needs, why, both, and, open } = words.choose;

  const parts: Record<string, string> = {
    lang,
    stair,
    demos: list,
    twice: pairs,
    alternates,
    switch: `<a class="button quiet" href="${to.path}" hreflang="${to.lang}" lang="${to.lang}">${NAMES[to.lang]}</a>`,
    client: JSON.stringify({ base, needs, why, both, and, open }).replace(/</g, "\\u003c"),
  };
  return source.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
    if (parts[key] !== undefined) return parts[key];
    const word = key.split(".").reduce((at: any, k) => at?.[k], words);
    if (typeof word !== "string") throw new Error(`words/${lang}.ts has no "${key}"`);
    return e(word.replace("{date}", date));
  });
}

const site = join(import.meta.dirname, "..");
const source = await Bun.file(join(site, "src/page.html")).text();
const stale: string[] = [];
for (const language of LANGUAGES) {
  const file = Bun.file(join(site, language.file));
  const page = render(source, language);
  if (!process.argv.includes("--check")) await Bun.write(file, page);
  else if (!(await file.exists()) || (await file.text()) !== page) stale.push(language.file);
}
if (stale.length) {
  console.error(`✖ behind src/page.html, words/, templates.json, demos.json or bench/: ${stale.join(", ")}. Run: bun run page`);
  process.exit(1);
}
console.log(`✔ page: ${LANGUAGES.length} languages, ${templates.length} demos`);
