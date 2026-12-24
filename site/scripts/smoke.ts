// bun run smoke [address]: is everything online? Follows every short address of the index to its demo, and checks the
// page, its title and its security headers. Run it after a deployment.
import pkg from "../package.json";

const index = (process.argv[2] ?? "https://website-architecture-2027.vercel.app").replace(/\/$/, "");
const moved: Record<string, string> = pkg.config.hosting.redirects;
/** What has to answer at an address: a part of its title, its language, and whether it is a page of the index. */
const EXPECT: Record<string, { title?: string; lang?: string; here?: true }> = {
  "/": { title: "Web templates", lang: "en", here: true },
  "/hu": { title: "Websablonok", lang: "hu", here: true },
  "/hu/": { title: "Websablonok", lang: "hu", here: true },
  "/single-html": { title: "Single HTML file" },
  "/vite": { title: "Vite + vanilla TypeScript" },
  "/astro": { title: "Paperweight" },
  "/astro-react": { title: "Astro + React islands" },
  "/react-app": { title: "React app" },
  "/full-stack": { title: "TanStack Start" },
  "/nextjs": { title: "Next.js" },
  "/ai-chat": { title: "AI chat" },
  "/ai-agents": { title: "AI agents" },
  "/agent-service": { title: "Agent service", lang: "en", here: true },
  "/hu/agent-service": { title: "Agentszerver", lang: "hu", here: true },
  "/en/effects/": { title: "Paperweight" },
  "/en/work/astro/": { title: "Paperweight", lang: "en" },
  "/hu/munkak/astro/": { title: "Paperweight", lang: "hu" },
  "/hu/letra/": { title: "Paperweight", lang: "hu" },
  "/hu/effektek/": { title: "Paperweight", lang: "hu" },
  "/hu/mukodes/": { title: "Paperweight", lang: "hu" },
  "/hu/meresek/": { title: "Paperweight", lang: "hu" },
  "/hu/kapcsolat/": { title: "Paperweight", lang: "hu" },
};
// The Hungarian side of each demo. A demo with ?lang=hu changes its language in the browser, so only the address is checked.
for (const [from, to] of Object.entries(moved))
  if (from.startsWith("/hu/") && !from.includes("*") && /\/hu\/?$|\?lang=hu$/.test(to))
    EXPECT[from] ??= to.endsWith("?lang=hu") ? {} : { lang: "hu" };
const NEEDS = ["content-security-policy", "strict-transport-security", "x-content-type-options", "referrer-policy"];
const missing = Object.keys(moved).filter((from) => !from.includes("*") && !(from in EXPECT) && !Object.keys(EXPECT).some((path) => path.startsWith(`${from}/`)));
if (missing.length) console.warn(`! nothing expected for ${missing.join(", ")}`);

const problems = await Promise.all(
  Object.entries(EXPECT).map(async ([path, want]) => {
    const page = await fetch(index + path).catch((error: Error) => error);
    if (page instanceof Error) return `${path}: ${page.message}`;
    const text = await page.text();
    const title = /<title[^>]*>(.*?)<\/title>/s.exec(text)?.[1] ?? "no title";
    const lang = /<html[^>]*\slang="([^"]*)"/.exec(text)?.[1] ?? "none";
    const without = NEEDS.filter((header) => !page.headers.get(header));
    const here = new URL(page.url).origin === new URL(index).origin;
    const wrong = [
      page.status !== 200 && `status ${page.status}`,
      want.title && !title.includes(want.title) && `title "${title}"`,
      want.lang && !lang.startsWith(want.lang) && `lang "${lang}"`,
      want.lang === "hu" && !here && !text.includes(`${index}/hu`) && "does not lead back to the Hungarian index",
      want.here && !here && "leaves the index",
      !want.here && here && "stays on the index",
      moved[path]?.includes("?lang=hu") && !page.url.includes("lang=hu") && "lost ?lang=hu",
      without.length > 0 && `without ${without.join(", ")}`,
    ].filter(Boolean);
    console.log(`${wrong.length ? "✖" : "✔"} ${path} → ${page.url}  ${wrong.join(", ")}`);
    return wrong.length ? path : undefined;
  }),
);
// An address inside the React app has to work when somebody opens or reloads it. Only the live host can show that.
const inside = `${moved["/react-app"]!.replace(/\/$/, "")}/login`;
const { status } = await fetch(inside);
console.log(`${status === 200 ? "✔" : "✖"} ${inside}  ${status === 200 ? "" : `status ${status}`}`);
if (status !== 200) problems.push(inside);
process.exit(problems.some(Boolean) ? 1 : 0);
