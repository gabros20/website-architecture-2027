// Tests see nothing of your .env: its keys would ask real models for real money, and its database would fill up with
// test data. Bun has read the file before this runs, so every name in it becomes empty here. Programs that a test
// starts get the empty value too, and it wins over the file. bunfig.toml and playwright.config.ts load this.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
for (const file of readdirSync(root))
  if (/^\.env(\.|$)/.test(file) && file !== ".env.example")
    for (const [, name] of readFileSync(join(root, file), "utf8").matchAll(/^\s*(?:export\s+)?(\w+)\s*=/gm))
      process.env[name!] = "";
