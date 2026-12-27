import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

// The public address of the site, for canonical links, the sitemap and share pictures. A wrong one sends search engines
// somewhere else and nothing on the page shows it, so a build without one says so.
export function address(settings: Record<string, string | undefined> = process.env, folder = process.cwd()): string {
  // Neither Astro nor Vite reads .env before its own config file, so this does. A setting of the host wins.
  const read = (name: string) =>
    existsSync(join(folder, name)) ? parseEnv(readFileSync(join(folder, name), "utf8")) : {};
  const env: typeof settings = { ...read(".env"), ...read(".env.local"), ...settings };
  // Vercel tells a build which domain the project has. The other hosts don't.
  const given = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (given) {
    if (!/^https?:\/\/[^/]/.test(given) || !URL.canParse(given))
      throw new Error(`SITE_URL is "${given}". It has to look like https://example.com`);
    return new URL(given).origin;
  }
  if (process.argv.includes("build"))
    console.warn("! SITE_URL is not set, so links for search engines lead to your-site.example. See .env.example");
  return "https://your-site.example";
}
