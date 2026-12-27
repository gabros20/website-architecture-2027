import { defineConfig } from "vite";
import { address } from "./scripts/address.ts";
import { pages } from "./scripts/pages.ts";

// Every index.html is a page. A new folder with one is a new address, nothing to register.
const files = [...new Bun.Glob("**/*.html").scanSync(import.meta.dirname)].filter(
  (f) =>
    /(^|\/)(index|404)\.html$/.test(f) &&
    !/^(\..*|node_modules|dist|public|src|coverage|playwright-report|test-results)\//.test(f),
);

export default defineConfig({
  appType: "mpa",
  plugins: [pages({ site: address(), files })],
  build: { rolldownOptions: { input: files }, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
