import { expect, test } from "bun:test";

const read = (file: string) => Bun.file(new URL(`../../${file}`, import.meta.url)).text();

// The container knows only the settings that compose.yml names. One that is missing there is off, and nothing says so.
test("every setting reaches the container, or deploy/compose.yml says which one doesn't", async () => {
  const code = (await read("src/server/env.server.ts")).matchAll(/^ {2}([A-Z][A-Z\d_]+):/gm);
  const example = (await read(".env.example")).matchAll(/^(?:# )?([A-Z][A-Z\d_]+)=|\b([A-Z][A-Z\d]*_[A-Z\d_]+)\b/gm);
  const compose = await read("deploy/compose.yml");
  const passed = [...compose.matchAll(/^ {6}([A-Z][A-Z\d_]+): /gm)].map(([, name]) => name);
  const known: string[] = /^ *# Not passed on: (.*)$/m.exec(compose)?.[1]?.match(/[A-Z][A-Z\d_]+/g) ?? [];
  const names = new Set([...code, ...example].map(([, name, inText]) => name ?? inText));
  expect([...names].filter((name) => !passed.includes(name) && !known.includes(name!))).toEqual([]);
});
