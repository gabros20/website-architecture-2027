// bun run build: the server with the tools and flows of all agents as one program in .output. The text of the agents stays in their
// folders, so words can change without a build and code can't.
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const out = join(root, ".output");
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

const tools = [...new Bun.Glob("*/tools/*.ts").scanSync(join(root, "agents"))].filter((f) => !f.endsWith(".test.ts"));
const lines = tools.toSorted().map((file, i) => {
  const id = file.replace("/tools/", "/").replace(/\.ts$/, "");
  return { take: `import t${i} from "../agents/${file}";`, give: `  "${id}": t${i},` };
});
const flows = [...new Bun.Glob("*/flow.ts").scanSync(join(root, "agents"))].toSorted().map((file, i) => ({
  take: `import f${i} from "../agents/${file}";`,
  give: `  "${file.split("/")[0]!}": f${i},`,
}));
const entry = join(out, "entry.ts");
await Bun.write(
  entry,
  `import { takeCode } from "../src/features/agents/read.server.ts";
${[...lines, ...flows].map((l) => l.take).join("\n")}
takeCode({ tools: {
${lines.map((l) => l.give).join("\n")}
}, flows: {
${flows.map((l) => l.give).join("\n")}
} });
await import("../src/main.ts");
`,
);
const made = await Bun.build({
  entrypoints: [entry],
  outdir: out,
  naming: { entry: "main.js" },
  target: "bun",
  minify: { whitespace: true, syntax: true },
  splitting: true,
  sourcemap: "linked",
  // The database of development. Production has its own.
  external: ["@electric-sql/pglite"],
});
rmSync(entry);
const chat = await Bun.build({
  entrypoints: [join(root, "chat/chat.ts")],
  outdir: out,
  target: "browser",
  minify: true,
});
const sent = Bun.gzipSync(await chat.outputs[0]!.arrayBuffer()).length;
if (sent > 10_000) {
  console.error(`✖ The chat window weighs ${sent} bytes compressed, the limit is 10,000`);
  process.exit(1);
}
const code = made.outputs.filter((o) => o.path.endsWith(".js"));
const kb = (bytes: number) => Math.round(bytes / 1000);
// What loads before the first request: the first file, the server that it starts, and everything those two import.
const reader = new Bun.Transpiler({ loader: "js" });
const first = join(out, "main.js");
const start = new Set([first]);
for (const path of start)
  for (const { kind, path: next } of reader.scanImports(await Bun.file(path).text()))
    if (next.startsWith(".") && (kind === "import-statement" || path === first)) start.add(join(out, next));
const size = code.filter((o) => start.has(o.path)).reduce((sum, o) => sum + o.size, 0);
// Models and readers load when a task needs them. An import in the wrong place would bring them all to the start.
const LIMIT = 1_200_000;
if (size > LIMIT || start.size < 3) {
  console.error(
    `✖ The start weighs ${kb(size)} KB, the limit is ${kb(LIMIT)}. Import big packages where they are used`,
  );
  process.exit(1);
}
console.log(
  `✔ .output: ${kb(size)} KB to start, ${kb(code.reduce((sum, o) => sum + o.size, 0))} KB in all, ${(sent / 1000).toFixed(1)} KB for the chat window`,
);
