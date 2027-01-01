// bun run states [port]: how every part can look, without an account, a database or a framework. It reads the files
// states.tsx in src/. Add ?problem=changed to an address, and everything that is pressed there ends with that problem.
import { join } from "node:path";
import { names } from "../src/words/locales.ts";
import pkg from "../package.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const files = () => [...new Bun.Glob("src/**/states.tsx").scanSync(root)].toSorted();
/** src/features/teams/states.tsx is "teams" */
const nameOf = (file: string) => file.split("/").at(-2)!;

/** The few files that know a framework or the server. Here they answer by themselves. */
const standIns: [RegExp, (text: string) => string][] = [
  [
    /\/src\/words\/client\.tsx$/,
    () => `
export const useLanguage = () => ({ locale: shown.locale, intl: shown.words.intl, loading: shown.words.loading });
export const useProblem = () => (code) => shown.words.problems[code] ?? shown.words.problems.failed;`,
  ],
  [
    /\/src\/words\/index\.ts$/,
    () => `
export * from "./locales.ts";
export const useWords = () => shown.words;`,
  ],
  [
    /\/src\/lib\/useCall\.ts$/,
    () => `
const answer = () => new Promise((done) => setTimeout(done, 600, new URLSearchParams(location.search).get("problem")));
export const useCall = () => answer;`,
  ],
  // What a button would do on the server. useCall above never asks for it.
  [
    /\/src\/features\/.*\/actions\.ts$/,
    (text) =>
      [...text.matchAll(/^export (?:const|async function|function) (\w+)/gm)]
        .map(([, name]) => `export const ${name} = () => {};`)
        .join("\n"),
  ],
];

async function bundle() {
  const all = files();
  const entry = join(root, "scripts/states.entry.ts");
  const languages = Object.keys(names);
  const text = [
    `import { show } from "./states-page.tsx";`,
    ...languages.map((one) => `import { ${one} } from "../src/words/${one}.ts";`),
    ...all.map((file, i) => `import s${i} from "../${file}";`),
    `show({ ${all.map((file, i) => `${JSON.stringify(nameOf(file))}: s${i}`).join(", ")} }, { ${languages.join(", ")} });`,
  ].join("\n");
  const { outputs } = await Bun.build({
    entrypoints: [entry],
    files: { [entry]: text },
    target: "browser",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "stand-ins",
        setup(build) {
          for (const [filter, instead] of standIns)
            build.onLoad({ filter }, async ({ path }) => ({
              contents: instead(await Bun.file(path).text()),
              loader: "js",
            }));
        },
      },
    ],
  });
  return new Response(outputs[0]);
}

const page = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/styles/index.css">
<div id="root"></div>
<script type="module" src="/states.js"></script>`;

const server = Bun.serve({
  hostname: "localhost",
  port: Number(process.argv[2] ?? pkg.config.port + 80),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    // Anew each time, so what you change is there after a reload.
    if (pathname === "/states.js") return bundle();
    if (pathname.startsWith("/api/")) return Response.json({ problem: "offline" }, { status: 503 });
    for (const folder of ["src", "public"]) {
      const file = Bun.file(join(root, folder, pathname));
      if (/\.(css|svg|png|webp|woff2)$/.test(pathname) && (await file.exists())) return new Response(file);
    }
    return new Response(page, { headers: { "content-type": "text/html" } });
  },
});
console.log(`http://localhost:${server.port}`);
