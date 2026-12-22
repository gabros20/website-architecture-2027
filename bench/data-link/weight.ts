// Browser code after minifying and Brotli, in KB. With a form: plus a schema that checks the form before sending.
import { brotliCompressSync } from "node:zlib";
import { mkdirSync, rmSync } from "node:fs";

export async function weight(link: string, form: boolean): Promise<number> {
  const dir = `${import.meta.dir}/.entries`;
  mkdirSync(dir, { recursive: true });
  const entry = `${dir}/${link}-${form}.ts`;
  const ownSchema = ["fetch", "mini", "effect"].includes(link);
  const schema = form && !ownSchema ? `import * as z from "zod/mini";\nObject.assign(globalThis, { form: z.object({ id: z.string().check(z.minLength(1)), day: z.iso.date() }) });\n` : "";
  await Bun.write(entry, `import { connect } from "../links/${link}.client.ts";\n${schema}Object.assign(globalThis, { connect });\n`);
  const out = await Bun.build({ entrypoints: [entry], target: "browser", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  rmSync(entry);
  return brotliCompressSync(Buffer.from(await (out.outputs[0] as Blob).arrayBuffer())).length / 1024;
}

if (import.meta.main) {
  const kb: Record<string, { plain: number; form: number }> = {};
  for (const link of ["fetch", "mini", "orpc", "trpc", "effect"]) {
    const [plain, form] = [await weight(link, false), await weight(link, true)].map((n) => Number(n.toFixed(1))) as [number, number];
    kb[link] = { plain, form };
    console.log(`${link}  ${plain} KB, with a form ${form} KB`);
  }
  const { dependencies } = await Bun.file(`${import.meta.dir}/package.json`).json();
  await Bun.write(`${import.meta.dir}/results.json`, `${JSON.stringify({ measured: new Date().toISOString().slice(0, 10), bun: Bun.version, versions: dependencies, kb }, null, 2)}\n`);
}
