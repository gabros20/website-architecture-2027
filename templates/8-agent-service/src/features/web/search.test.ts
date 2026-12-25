import { afterAll, expect, spyOn, test } from "bun:test";
import { search } from "./search.server.ts";

const asked: string[] = [];
let status = 200;
const hit = (i: number) => ({
  title: `<b>Page</b> ${i}`,
  url: `https://example.com/${i}`,
  content: null,
  engine: "x",
});
/** Answers like SearXNG. */
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    asked.push(`${request.method} ${new URL(request.url).pathname} ${await request.text()}`);
    return Response.json({ results: Array.from({ length: 30 }, (_, i) => hit(i)) }, { status });
  },
});
afterAll(() => server.stop(true));
const where = { SEARCH_URL: new URL("/searx/", server.url).href };
const { signal } = new AbortController();

test("it asks your own search and gives the first ten, without marks", async () => {
  const found = await search(where, "paper & ink", signal);
  expect(asked).toEqual(["POST /searx/search q=paper+%26+ink&format=json"]);
  expect(found).toHaveLength(10);
  expect(found[0]).toEqual({ title: "Page 0", url: "https://example.com/0", about: "" });
});

test("the model hears that it doesn't work, and only our log hears why", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  status = 403;
  await expect(search(where, "ink", signal)).rejects.toThrow("The search doesn't work");
  expect(String(quiet.mock.calls[0])).toContain("403");
  quiet.mockRestore();
  await expect(search({}, "ink", signal)).rejects.toThrow("There is no search here");
});

test("a service that is busy for a moment is asked again, and the date of a page comes along", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  let tries = 0;
  const busy = Bun.serve({
    port: 0,
    fetch: () =>
      tries++
        ? Response.json({ results: [{ ...hit(1), publishedDate: "2026-12-01T00:00:00" }] })
        : new Response(null, { status: 429 }),
  });
  expect(await search({ SEARCH_URL: busy.url.href }, "ink", signal)).toMatchObject([{ date: "2026-12-01" }]);
  quiet.mockRestore();
  await busy.stop(true);
});
