// bun run page: src/page.html + words/<language>.ts → public/index.html (English) and public/hu/index.html (Hungarian).
// The same for src/agent-service.html with words/service.<language>.ts: that template has no pages, so its demo lives here.
// Weights come from demos.json and bench/, steps and colours from templates.json, the
// names of the blocks from shared/fullstack/blocks/. With --check it fails when a page is behind.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { blocksIn } from "../../scripts/cover.ts";
import pkg from "../package.json";
import { en, type Words } from "../words/en.ts";
import { hu } from "../words/hu.ts";
import { service as serviceEn } from "../words/service.en.ts";
import { service as serviceHu } from "../words/service.hu.ts";

const root = join(import.meta.dirname, "../..");
const json = (path: string) => Bun.file(join(root, path)).json();
const [catalog, { demos, measured }, single, vite, islands, next, chat, swarm] = await Promise.all(
  ["templates.json", "site/demos.json", ...["single-html", "vite-react", "nextjs-islands", "nextjs-fullstack", "ai-chat", "agent-swarm"].map((b) => `bench/${b}/results.json`)].map(json),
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
  "8-agent-service": { go: "agent-service", start: "agent-service" },
};

/** Examples of a product: its template, and the blocks somebody asks for. What those bring along is looked up. */
const RECIPES: Record<keyof Words["fit"]["recipes"], { on: string; folder: string; add: string[] }> = {
  salon: { on: "5-tanstack-start-fullstack", folder: "salon", add: ["booking", "forms"] },
  course: { on: "5-tanstack-start-fullstack", folder: "course", add: ["selling", "uploads"] },
  teams: { on: "5-tanstack-start-fullstack", folder: "product", add: ["public-api", "selling"] },
  desk: { on: "6-ai-chat", folder: "help-desk", add: ["forms", "notices"] },
};

/** The four branches, and the last step of each. */
const BRANCHES: [keyof Words["branches"], number][] = [["website", 3], ["app", 5], ["model", 7], ["service", 8]];

/** Every language: its words, its address, where its short links start and how it writes numbers. */
const LANGUAGES = [
  { lang: "en", words: en, path: "/", base: "", locale: "en-GB", file: "public/index.html", other: "hu" },
  { lang: "hu", words: hu as Words, path: "/hu", base: "/hu", locale: "hu-HU", file: "public/hu/index.html", other: "en" },
];
const NAMES: Record<string, string> = { en: "English", hu: "Magyar" };

const e = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const icon = "<link rel=\"icon\"";
const alternatesOf = (path: (base: string) => string, self: string) => {
  const url = (to: string) => pkg.config.origin + to;
  return [
    `<link rel="canonical" href="${url(self)}">`,
    ...LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.lang}" href="${url(path(l.base))}">`),
    `<link rel="alternate" hreflang="x-default" href="${url(path(""))}">`,
  ].join("\n");
};
const switchTo = (lang: string, href: string) => `<a class="button quiet" href="${href}" hreflang="${lang}" lang="${lang}">${NAMES[lang]}</a>`;
const dateIn = (locale: string, day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** Inside a script nothing may look like the end of it. */
const data = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Puts the parts and the words into a page. A key without a word stops it. */
function fill(source: string, name: string, words: object, parts: Record<string, string>, figures: Record<string, string> = {}): string {
  return source.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
    if (parts[key] !== undefined) return parts[key];
    const word = key.split(".").reduce((at: any, k) => at?.[k], words);
    if (typeof word !== "string") throw new Error(`words/${name}.ts has no "${key}"`);
    return e(put(word, figures));
  });
}
const put = (word: string, figures: Record<string, string>) => word.replace(/\{(\w+)\}/g, (all, key: string) => figures[key] ?? all);

/** The blocks there are. Each has to stand on the page, and nothing else may. */
const blocks = readdirSync(join(root, "shared/fullstack/blocks"), { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name);

const guide = await Bun.file(join(root, "docs/blocks.md")).text();
const brings = new Map(blocksIn(guide).map(({ name, on }) => [name, on]));
/** What a block brings along, and what that brings: the one that carries the most comes first. */
const under = (block: string): string[] => (brings.get(block) ?? []).flatMap((one) => [...under(one), one]);

const withPages = guide.split("### With pages")[1]!.split("###")[0]!.match(/^\| \[`/gm)!.length;

const start = ["TanStack Start", "Next.js"].map((app) => next.weight[app]["/tools"].js);

function render(source: string, { lang, words, path, base, locale, other }: (typeof LANGUAGES)[number]): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const rows = templates.map((t: any) => {
    const own = OWN[t.id]!;
    const { light, dark } = t.accent ?? { light: ["#bc2408", "#fbe3dc"], dark: ["#ff947b", "#4a1a10"] };
    const text = words.templates[t.id as keyof Words["templates"]];
    return { ...own, ...text, id: t.id, step: t.stone, js: demos[t.id].js, colors: `--light: ${light[0]}; --light-soft: ${light[1]}; --dark: ${dark[0]}; --dark-soft: ${dark[1]}`, command: `bun run new ${own.start} my-project${t.demo ? " --blank" : ""}` };
  });

  const stair = `<nav class="stair" aria-label="${e(words.stair)}">
${rows.map((r: any) => `  <a href="#${r.go}" class="tint" style="${r.colors}; --step: ${r.step}"><b>${r.step}</b><span>${e(r.name)}</span></a>`).join("\n")}
</nav>`;

  const demo = (r: any) => `<article class="demo tint" id="${r.go}" style="${r.colors}" data-step="${r.step}" data-name="${e(r.name)}" data-command="${r.command}">
  <a class="shot" href="${base}/${r.go}" tabindex="-1" aria-hidden="true"><img src="/shots/${r.id}.${lang}.webp" width="960" height="720" alt="" loading="lazy"></a>
  <div class="about">
    <h4><b>${r.step}</b> ${e(r.name)}</h4>
    <p class="lead">${e(r.line)}</p>
    <div class="stack"><p><strong>${e(words.demos.for)}</strong> ${e(r.for)}</p>
    <p><strong>${e(words.demos.inDemo)}</strong> ${e(r.show)}</p></div>
    <div class="cluster between"><a class="button main" href="${base}/${r.go}">${e(words.demos.button)}</a><p class="small muted"><span class="figure">${number.format(r.js)} KB</span> ${e(words.demos.js)}</p></div>
  </div>
</article>`;
  const list = BRANCHES.map(([id, to], i) => {
    const here = rows.filter((r: any) => r.step <= to && r.step > (BRANCHES[i - 1]?.[1] ?? -1));
    const { title, text } = words.branches[id];
    return `<section class="branch">\n<header><h3>${e(title)}</h3><p>${e(text)}</p></header>\n<div class="demos">\n${here.map(demo).join("\n")}\n</div>\n</section>`;
  }).join("\n");

  const recipes = Object.entries(words.fit.recipes).map(([id, { title, text, mine }]) => {
    const { on, folder, add } = RECIPES[id as keyof typeof RECIPES];
    const base = rows.find((r: any) => r.id === on)!;
    const along = [...new Set(add.flatMap(under))].filter((one) => !add.includes(one));
    const brick = (kind: string, label: string, lang = "") => `<li class="brick${kind}"${lang}>${e(label)}</li>`;
    return `<article class="recipe" id="${id}">
  <div class="stack">
    <h3>${e(title)}</h3>
    <p>${e(text)}</p>
    <pre><code>${[`bun run new ${base.start} ${folder}`, ...add.map((one) => `bun run add ${one}`)].join("\n")}</code></pre>
  </div>
  <ul class="wall">
    ${[`<li class="brick base tint" style="${base.colors}">${e(base.name)}</li>`, ...along.map((one) => brick(" along", one, ' lang="en"')), ...add.map((one) => brick("", one, ' lang="en"')), ...mine.map((one) => brick(" mine", one))].join("\n    ")}
  </ul>
</article>`;
  }).join("\n");

  const name = (id: keyof Words["templates"]) => words.templates[id].name;
  const p = words.twice.pairs;
  const color = (id: string) => rows.find((r: any) => r.id === id)!.colors;
  const twice: [string, string, number, string, number, string][] = [
    [p.editor, name("0-single-html"), single.page.plain.brotli, "React", single.page.react.brotli, "0-single-html"],
    [p.planner, "Vite + TypeScript", vite.js.plain, "React", vite.js.react, "1-vite-vanilla"],
    [p.read, "Astro", islands.weight.Astro["/how-lending-works"].js, "Next.js", islands.weight["Next.js"]["/how-lending-works"].js, "2-astro-vanilla"],
    [p.plan, "Astro + React", islands.weight.Astro["/plan"].js, "Next.js", islands.weight["Next.js"]["/plan"].js, "3-astro-react-islands"],
    [p.list, name("5-tanstack-start-fullstack"), start[0], "Next.js", start[1], "5-tanstack-start-fullstack"],
    [p.chat, name("6-ai-chat"), chat.kb.own.brotli, "useChat", chat.kb.sdk.brotli, "6-ai-chat"],
  ];
  const most = Math.max(...twice.map((t) => t[4]));
  const bar = (label: string, kb: number, ours: boolean) =>
    `<div class="bar-row${ours ? " ours" : ""}"><span>${e(label)}</span><i style="--w: ${((kb / most) * 100).toFixed(1)}%"></i><b>${number.format(kb)} KB</b></div>`;
  const pairs = twice.map(([what, a, x, b, y, id]) => `<article class="tint" style="${color(id)}">\n  <h3>${e(what)}</h3>\n  ${bar(a, x, true)}\n  ${bar(b, y, false)}\n</article>`).join("\n");

  const { groups } = words.blocks;
  const named = groups.flatMap(({ list }) => Object.keys(list));
  const wrong = [...blocks.filter((one) => !named.includes(one)), ...named.filter((one) => !blocks.includes(one))];
  if (wrong.length) throw new Error(`words/${lang}.ts: these blocks are missing, or don't exist: ${wrong.join(", ")}`);
  const added = groups.map(({ title, list }) => `<section>\n  <h3>${e(title)}</h3>\n  <dl>\n${Object.entries(list).map(([block, line]) => `    <div><dt class="brick" lang="en">${block}</dt><dd>${e(line)}</dd></div>`).join("\n")}\n  </dl>\n</section>`).join("\n");

  const to = LANGUAGES.find((l) => l.lang === other)!;
  const { needs, why, both, and, open } = words.choose;

  const parts: Record<string, string> = {
    lang,
    stair,
    demos: list,
    examples: Object.entries(words.fit.recipes).map(([id, { title }]) => `<button class="button need" data-do="example" data-id="${id}" aria-pressed="false">${e(title)}</button>`).join(""),
    recipes,
    every: words.every.list.map(({ code, title, text }) => `<article><code lang="en">${code}</code><h3>${e(title)}</h3><p>${e(text)}</p></article>`).join("\n"),
    blocks: added,
    twice: pairs,
    alternates: alternatesOf((at) => at || "/", path),
    switch: switchTo(to.lang, to.path),
    client: data({ base, needs, why, both, and, open }),
  };
  return fill(source, lang, words, parts, { date: dateIn(locale, measured), count: String(blocks.length), pages: String(withPages) });
}

/** The page about the agent service. Its look comes from the index, its colour from templates.json. */
function renderService(source: string, index: string, { lang, path, base, locale, other }: (typeof LANGUAGES)[number]): string {
  const words = lang === "hu" ? serviceHu : serviceEn;
  const go = "/agent-service";
  const { accent } = catalog.templates.find((t: any) => t.id === "8-agent-service");
  const colors = ([main, soft, on]: string[]) => `--color-accent: ${main}; --color-accent-soft: ${soft}; --color-on-accent: ${on};`;
  const cut = (from: string, to: string) => index.slice(index.indexOf(from), index.indexOf(to) + to.length);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const items = (list: string[]) => list.map((one) => `<li>${e(one)}</li>`).join("\n");
  const points = (list: string[][]) => list.map(([title, text]) => `<li><h3>${e(title!)}</h3><p>${e(text!)}</p></li>`).join("\n");
  const { service, app } = swarm.size;
  const bars = ([["ready", "startMs", "ms"], ["memory", "idleMb", "MB"]] as const).map(([key, field, unit]) => {
    const row = (label: string, value: number, ours: boolean) =>
      `<div class="bar-row${ours ? " ours" : ""}"><span>${e(label)}</span><i style="--w: ${((value / app[field]) * 100).toFixed(1)}%"></i><b>${value} ${unit}</b></div>`;
    return `<div><h3>${e(words.why[key])}</h3>\n${row(words.why.ours, service[field], true)}\n${row(words.why.app, app[field], false)}</div>`;
  });
  const runs = Object.fromEntries(
    Object.entries(swarm.runs as Record<string, { seconds: number; broken: number; steps: number[][] }>).map(([name, { seconds, broken, steps }]) => [
      name,
      { end: Math.max(...steps.map((s) => s[4]!)), steps, story: put(words.try.story[name as "calm"], { seconds: number.format(seconds), broken: String(broken) }) },
    ]),
  );
  const { play, pause, seconds } = words.try;
  const parts: Record<string, string> = {
    lang,
    index: path,
    alternates: alternatesOf((at) => at + go, base + go),
    switch: switchTo(other, (other === "hu" ? "/hu" : "") + go),
    head: cut(icon, "/* kit:end */"),
    mark: cut('<svg class="mark"', "</svg>"),
    explain: explain!,
    accent: `:root { ${colors(accent.light)} }\n:root[data-theme="dark"] { ${colors(accent.dark)} }\n@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${colors(accent.dark)} } }`,
    runs: Object.entries(words.try.runs).map(([name, label]) => `<button class="button" data-do="run" data-run="${name}" aria-pressed="${name === "plug"}">${e(label)}</button>`).join(""),
    server1: e(put(words.try.server, { n: "1" })),
    server2: e(put(words.try.server, { n: "2" })),
    finished: e(put(words.try.finished, { all: String(swarm.tasks * swarm.steps) })),
    bars: bars.join("\n"),
    others: points(words.why.list),
    path: items(words.how.steps),
    made: points(words.how.madeList),
    factorySteps: items(words.factory.steps),
    grow: points(words.grow.list),
    claims: words.safe.list.map(([text, test]) => `<li><p>${e(text!)}</p><p class="small muted">${e(words.safe.test)} <span lang="en">${e(test!)}</span></p></li>`).join("\n"),
    yes: items(words.fits.yesList),
    no: items(words.fits.noList),
    client: data({ tasks: swarm.tasks, runs, play, pause, seconds, weight: words.weight, locale }),
  };
  return fill(source, `service.${lang}`, words, parts, { date: dateIn(locale, swarm.date), postgres: swarm.postgres, machine: swarm.machine.split(",")[0] });
}

const site = join(import.meta.dirname, "..");
const [source, service, explain] = await Promise.all(["src/page.html", "src/agent-service.html", "../shared/explain.css"].map((f) => Bun.file(join(site, f)).text()));
const stale: string[] = [];
for (const language of LANGUAGES)
  for (const [path, page] of [
    [language.file, render(source!, language)],
    [language.file.replace("index", "agent-service"), renderService(service!, source!, language)],
  ] as const) {
    const file = Bun.file(join(site, path));
    if (!process.argv.includes("--check")) await Bun.write(file, page);
    else if (!(await file.exists()) || (await file.text()) !== page) stale.push(path);
  }
if (stale.length) {
  console.error(`✖ behind src/, words/, templates.json, demos.json or bench/: ${stale.join(", ")}. Run: bun run page`);
  process.exit(1);
}
console.log(`✔ page: ${LANGUAGES.length} languages, ${templates.length} demos`);
