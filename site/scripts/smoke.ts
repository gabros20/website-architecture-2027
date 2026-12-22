// bun run smoke [address]: is everything online? Follows every short address of the index to its demo, and checks the
// page, its title and its security headers. Run it after a deployment.
import pkg from "../package.json";

const index = (process.argv[2] ?? "https://website-architecture-2027.vercel.app").replace(/\/$/, "");
const TITLES: Record<string, string> = {
  "/": "Web templates",
  "/single-html": "Single HTML file",
  "/vite": "Vite + vanilla TypeScript",
  "/astro": "Paperweight",
  "/astro-react": "Astro + React islands",
  "/react-app": "React app",
  "/full-stack": "Full-stack React",
  "/hu/": "Paperweight",
  "/en/effects/": "Paperweight",
};
const NEEDS = ["content-security-policy", "strict-transport-security", "x-content-type-options", "referrer-policy"];
const missing = Object.keys(pkg.config.hosting.redirects).filter((from) => !from.includes("*") && !(from in TITLES) && !Object.keys(TITLES).some((path) => path.startsWith(`${from}/`)));
if (missing.length) console.warn(`! no title known for ${missing.join(", ")}`);

const problems = await Promise.all(
  Object.entries(TITLES).map(async ([path, title]) => {
    const page = await fetch(index + path).catch((error: Error) => error);
    if (page instanceof Error) return `${path}: ${page.message}`;
    const found = /<title[^>]*>(.*?)<\/title>/s.exec(await page.text())?.[1] ?? "no title";
    const without = NEEDS.filter((header) => !page.headers.get(header));
    const wrong = [
      page.status !== 200 && `status ${page.status}`,
      !found.includes(title) && `title "${found}"`,
      path !== "/" && new URL(page.url).origin === index && "stays on the index",
      without.length > 0 && `without ${without.join(", ")}`,
    ].filter(Boolean);
    console.log(`${wrong.length ? "✖" : "✔"} ${path} → ${page.url}  ${wrong.join(", ")}`);
    return wrong.length ? path : undefined;
  }),
);
process.exit(problems.some(Boolean) ? 1 : 0);
