// bun run bench: the browser part of a chat, with the code of templates/6-ai-chat and with the AI SDK's own hook.
// Both windows ask the same question in a real browser and have to show the same answer. Then their code is weighed
// without React, which both need. Writes results.json, which the page of the template quotes.
import { brotliCompressSync, gzipSync } from "node:zlib";
import { arch, cpus } from "node:os";
import type { BunPlugin } from "bun";

const here = import.meta.dir;
const answer = await Bun.file(`${here}/answer.md`).text();
const words = answer.match(/\S+\s*/g)!;

/** The template's Markdown takes its labels and links from the app around it. Here is just enough of that. */
const app: BunPlugin = {
  name: "app",
  setup(build) {
    build.onResolve({ filter: /words\/index\.ts$|^@tanstack\/react-router$/ }, () => ({ path: "app", namespace: "app" }));
    build.onLoad({ filter: /.*/, namespace: "app" }, () => ({
      contents: `export const Link = "a"; export const useWords = () => ({ chat: { code: "Code", copy: "Copy", copied: "Copied" } });`,
      loader: "js",
    }));
  },
};
/** Both take the same React and the same marked, whichever folder asks for them. */
const one: BunPlugin = {
  name: "one",
  setup(build) {
    build.onResolve({ filter: /^(react|react-dom|marked)(\/.*)?$/ }, ({ path }) => ({ path: Bun.resolveSync(path, here) }));
  },
};

const build = async (entry: string, external: string[] = []) => {
  const out = await Bun.build({
    entrypoints: [`${here}/${entry}.tsx`], target: "browser", minify: true, external,
    plugins: external.length ? [app] : [app, one], define: { "process.env.NODE_ENV": '"production"' },
  });
  return out.outputs[0]!.text();
};
const react = ["react", "react-dom", "react/jsx-runtime", "react-dom/client"];
const kb = (code: string) => ({ brotli: +(brotliCompressSync(code).length / 1024).toFixed(1), gzip: +(gzipSync(code).length / 1024).toFixed(1) });

/** The same words, in the format each side reads. */
function stream(lines: unknown[]) {
  const body = new ReadableStream({
    async start(out) {
      for (const line of lines) { out.enqueue(`data: ${typeof line === "string" ? line : JSON.stringify(line)}\n\n`); await Bun.sleep(1); }
      out.close();
    },
  }).pipeThrough(new TextEncoderStream());
  return new Response(body, { headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" } });
}
const ours = () => stream([...words.map((text) => ({ type: "text", text })), { type: "end", status: "done" }]);
const theirs = () => stream([
  { type: "start" }, { type: "start-step" }, { type: "text-start", id: "1" },
  ...words.map((delta) => ({ type: "text-delta", id: "1", delta })),
  { type: "text-end", id: "1" }, { type: "finish-step" }, { type: "finish" }, "[DONE]",
]);

const code = { own: await build("own"), sdk: await build("sdk") };
const server = Bun.serve({
  port: 0,
  routes: { "/api/chat": ours, "/api/sdk": theirs },
  fetch(request) {
    const name = new URL(request.url).pathname.slice(1);
    if (name.endsWith(".js")) return new Response(code[name.slice(0, -3) as keyof typeof code], { headers: { "content-type": "text/javascript" } });
    return new Response(`<!doctype html><meta charset="utf-8"><div id="app"></div><script type="module" src="/${name}.js"></script>`, { headers: { "content-type": "text/html" } });
  },
});

/** What a person reads: every heading, line, cell, link and piece of code, in order. */
async function reads(name: string) {
  const view = new Bun.WebView({ width: 1200, height: 900 });
  try {
    await view.navigate(`${server.url.href}${name}`);
    await Bun.sleep(100);
    await view.evaluate(`(() => { const box = document.querySelector("textarea"); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, "How do I print this?"); box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await Bun.sleep(50);
    await view.evaluate(`document.querySelector("form button").click()`);
    for (let i = 0; i < 100; i++) {
      await Bun.sleep(50);
      if (await view.evaluate(`!!document.querySelector(".answer") && document.querySelector("main").dataset.busy === "false"`)) break;
    }
    return (await view.evaluate(`JSON.stringify([...document.querySelectorAll(".answer :is(h1,h2,h3,h4,h5,p,li,td,th,pre code,strong,em,a,blockquote)")].map((e) => [e.localName.replace(/^h\\d$/, "heading"), e.textContent.trim().replace(/\\s+/g, " "), e.getAttribute("href") ?? ""]))`)) as string;
  } finally {
    view.close();
  }
}
const [a, b] = [await reads("own"), await reads("sdk")];
if (a !== b || JSON.parse(a).length < 20) { console.error("✖ the two windows differ\n", a, "\n", b); process.exit(1); }
console.log(`✔ both windows show the same ${JSON.parse(a).length} parts of the answer`);

const { dependencies } = await Bun.file(`${here}/package.json`).json();
const result = {
  date: new Date().toLocaleDateString("sv-SE"), machine: `${cpus()[0]!.model}, ${arch()}, ${process.platform}`, bun: Bun.version, versions: dependencies,
  // Without React: the reader of the stream, the state of the window and the Markdown.
  kb: { own: kb(await build("own", react)), sdk: kb(await build("sdk", react)) },
};
await Bun.write(`${here}/results.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(result.kb);
server.stop(true);
process.exit();
