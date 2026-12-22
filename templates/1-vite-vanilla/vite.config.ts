import { defineConfig, loadEnv } from "vite";
import { pages } from "./scripts/pages.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "SITE_");
  // Every index.html is a page. A new folder with one is a new address, nothing to register.
  const files = [...new Bun.Glob("**/*.html").scanSync(import.meta.dirname)].filter(
    (f) => /(^|\/)(index|404)\.html$/.test(f) && !/^(node_modules|dist|public|src)\//.test(f),
  );
  return {
    appType: "mpa",
    plugins: [pages({ site: env.SITE_URL ?? "https://print-studio.example", files })],
    build: { rolldownOptions: { input: files }, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  };
});
