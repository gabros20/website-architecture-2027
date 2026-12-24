import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Asker } from "../chat/tool.server.ts";
import { readHtml } from "./page.server.ts";
import { webTools } from "./tools.server.ts";

const article = `<!doctype html><title>All about ink</title><nav><a href="/">Home</a> Menu</nav>
<article><h1>All about ink</h1><p>${"Ink is made of pigment and water. ".repeat(20)}</p>
<h2>Prices</h2><ul><li>Blue: 4 euros</li><li>Red: 5 euros</li></ul>
<p><a href="/more">More</a><script>alert(1)</script></p></article><footer>Cookies</footer>`;
const type = (value: string) => ({ headers: { "content-type": value } });

let server: Bun.Server<undefined>;
let here = "";
beforeAll(() => {
  server = Bun.serve({
    port: 0,
    routes: {
      "/ink": () => new Response(article, type("text/html; charset=utf-8")),
      "/data": () => Response.json({ blue: 4 }),
      "/long": () => new Response("word ".repeat(8000), type("text/plain")),
      "/pdf": () => new Response("%PDF", type("application/pdf")),
      "/gone": () => new Response("no", { status: 404 }),
    },
  });
  here = `http://localhost:${server.port}`;
  process.env.INSIDE_HOSTS = "localhost,one.test";
});
afterAll(async () => {
  delete process.env.INSIDE_HOSTS;
  await server.stop(true);
});

test("keeps the article and leaves out the rest", async () => {
  const { title, text } = await readHtml(article, "https://ink.example/about");
  expect(title).toBe("All about ink");
  expect(text).toContain("- Blue: 4 euros");
  expect(text).toContain("https://ink.example/more");
  for (const noise of ["Menu", "Cookies", "alert"]) expect(text).not.toContain(noise);
});

test("reading a page never calls anybody else", async () => {
  // The reader has special ways for these sites, and by default they fetch more.
  for (const url of ["https://www.youtube.com/watch?v=1", "https://x.com/a/status/1", "https://www.reddit.com/r/a/1"])
    expect((await readHtml(article, url)).url).toBe(url);
});

const open = (path: string, from?: number) =>
  webTools.open_page!.run({ url: new URL(path, here).href, from }, {
    signal: new AbortController().signal,
  } as Asker) as Promise<{ title: string; text: string; next?: number }>;

test("the tool gives a page in parts, and says in plain words why something didn't work", async () => {
  expect(await open("/ink")).toMatchObject({ title: "All about ink" });
  expect((await open("/data")).text).toBe('{"blue":4}');
  const first = await open("/long");
  expect(first.next).toBe(18_000);
  let all = first.text;
  for (let at = first.next; at;) {
    const part = await open("/long", at);
    all += part.text;
    at = part.next;
  }
  expect(all).toBe("word ".repeat(8000));
  expect([await open("/gone"), await open("/pdf"), await open("https://10.0.0.1/")] as unknown[]).toEqual([
    "Not possible: The page answered 404",
    "Not possible: This is not a page but application/pdf. The person can add it as a file",
    "Not possible: Not a public address",
  ]);
  // The reason comes from inside, so it stays inside.
  expect((await open("http://localhost:1/")) as unknown).toBe("The page could not be read.");
});

test("an address that the person wrote needs no question, one that the model made up does", () => {
  const sends = webTools.open_page!.sends as (input: unknown, said: string) => boolean;
  const said = "Look at https://ink.example/a?b=1 please";
  expect(sends({ url: "https://ink.example/a?b=1" }, said)).toBe(false);
  expect(sends({ url: "https://ink.example/a?b=1&all=secrets" }, said)).toBe(true);
});
