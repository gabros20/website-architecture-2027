// bun run build: the server and the tools of all agents as one program in .output. The text of the agents stays in their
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
const entry = join(out, "entry.ts");
await Bun.write(
  entry,
  `import { takeTools } from "../src/features/agents/read.server.ts";
${lines.map((l) => l.take).join("\n")}
takeTools({
${lines.map((l) => l.give).join("\n")}
});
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
const code = made.outputs.filter((o) => o.path.endsWith(".js"));
const [first] = code;
const kb = (bytes: number) => Math.round(bytes / 1000);
// Models and readers load when a task needs them. An import in the wrong place would bring them all to the start.
if (first!.size > 200_000) {
  console.error(`✖ The start weighs ${kb(first!.size)} KB, the limit is 200. Import big packages where they are used`);
  process.exit(1);
}
console.log(`✔ .output: ${kb(first!.size)} KB to start, ${kb(code.reduce((sum, o) => sum + o.size, 0))} KB in all`);
