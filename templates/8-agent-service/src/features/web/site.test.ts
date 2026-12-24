import { afterAll, beforeEach, expect, test } from "bun:test";
import { listSite, readSite, reset } from "./site.server.ts";

const pages: Record<string, [type: string, body: string]> = {};
const asked: string[] = [];
const server = Bun.serve({
  port: 0,
  fetch(request) {
    const { pathname } = new URL(request.url);
    asked.push(pathname);
    if (pathname === "/old") return Response.redirect("/prices");
    if (pathname === "/away") return Response.redirect("https://evil.example/");
    const [type, body] = pages[pathname] ?? [];
    return type ? new Response(body, { headers: { "Content-Type": type } }) : new Response("no", { status: 404 });
  },
});
afterAll(() => server.stop(true));
const site = `http://localhost:${server.port}`;
process.env.INSIDE_HOSTS = `localhost:${server.port}`;
const html = (title: string, text: string) =>
  `<html><head><title>${title}</title></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
beforeEach(() => {
  asked.length = 0;
  for (const path of Object.keys(pages)) delete pages[path];
  pages["/"] = [
    "text/html",
    html(
      "Home",
      `We print. <a href="/prices">Prices</a> <a href="/#top">Up</a> <a href="https://evil.example/">Friend</a>`,
    ),
  ];
  pages["/prices"] = ["text/html", html("Prices", "A card costs one euro.")];
  reset();
});

test("the list of a site is its llms.txt, then its sitemap, then the links on its first page", async () => {
  expect(await listSite(site)).toBe(`${site}/\n${site}/prices`);
  reset();
  pages["/sitemap.xml"] = [
    "application/xml",
    `<sitemapindex><sitemap><loc>${site}/pages.xml</loc></sitemap></sitemapindex>`,
  ];
  pages["/pages.xml"] = [
    "application/xml",
    `<urlset><url><loc>${site}/a&amp;b</loc></url><url><loc>https://evil.example/</loc></url></urlset>`,
  ];
  expect(await listSite(site)).toBe(`${site}/a&b`);
  reset();
  pages["/llms.txt"] = ["text/plain", "# Us\n- [Prices](/prices.md)"];
  expect(await listSite(site)).toBe("# Us\n- [Prices](/prices.md)");
  asked.length = 0;
  await listSite(site);
  expect(asked).toEqual([]);
});

test("a site that answers every address with its own page has no llms.txt", async () => {
  pages["/llms.txt"] = ["text/html", html("Not here", "Sorry")];
  expect(await listSite(site)).toBe(`${site}/\n${site}/prices`);
});

test("it reads pages of the site and of nobody else", async () => {
  for (const page of ["/prices", `${site}/prices#cards`, "/old"])
    expect(await readSite(site, page)).toMatchObject({ text: expect.stringContaining("one euro") as string });
  for (const page of ["https://evil.example/", "//evil.example/", "/away", "file:///etc/passwd"])
    await expect(readSite(site, page)).rejects.toThrow("Only pages of");
  await expect(readSite(site, "/nothing")).rejects.toThrow("404");
});

test("without a site it says so", async () => {
  await expect(listSite(undefined)).rejects.toThrow("SITE_URL");
});
