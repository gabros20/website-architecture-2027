import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { hold, settle } from "../usage/store.server.ts";
import { usage, windows } from "../usage/tables.server.ts";
import { addLink } from "./links.server.ts";
import { listFiles, search } from "./store.server.ts";

const article = `<!doctype html><html><head><title>All about ink</title>
<meta name="author" content="Ada   Lovelace"><meta property="article:published_time" content="2026-12-01T10:00:00Z">
<meta property="og:site_name" content="The Ink Shop"><meta name="description" content="What ink is made of."></head>
<body><nav><a href="/">Home</a> Menu</nav><article><h1>All about ink</h1>
<p>${"Ink is made of pigment and water. ".repeat(20)}</p><h2>Prices</h2><p>Vermilion costs 5 euros.</p></article></body></html>`;
const html = { headers: { "content-type": "text/html" } };

let [db, server, here]: [Db, Bun.Server<undefined>, string] = [undefined!, undefined!, ""];
let reached = 0;
beforeAll(async () => {
  db = await openPglite("memory");
  server = Bun.serve({
    port: 0,
    routes: {
      "/ink": () => new Response(article, html),
      "/moved": () => Response.redirect("/ink"),
      "/empty": () => new Response("<title>Nothing</title>", html),
      "/away": () => Response.redirect("http://169.254.169.254/latest/meta-data"),
      "/": () => {
        reached++;
        return new Response("x");
      },
    },
  });
  here = `http://localhost:${server.port}`;
  process.env.INSIDE_HOSTS = `localhost:${server.port}`;
});
afterAll(async () => {
  delete process.env.INSIDE_HOSTS;
  await server.stop(true);
});
beforeEach(async () => {
  await db.delete(user);
  await db.delete(windows);
  await db.delete(usage);
  await db.insert(user).values({ id: "ada", name: "ada", email: "ada@example.com" });
});
const save = (address: string, id = crypto.randomUUID()) => addLink(db, "ada", { id, address });
async function refused(address: string) {
  const log = spyOn(console, "error").mockImplementation(() => {});
  await expect(save(address)).rejects.toThrow("linkBroken");
  log.mockRestore();
}

test("a page is kept with who wrote it, when and where", async () => {
  const id = crypto.randomUUID();
  await save(`${here}/moved`, id);
  expect((await db.select().from(windows)).map((w) => w.used)).toEqual(
    (await limitsOf(db, "ada")).map(() => DOLLAR / 1000),
  );
  await save(`${here}/moved`, id);
  const [file, ...more] = await listFiles(db, "ada");
  expect(more).toEqual([]);
  expect(file).toMatchObject({
    name: "All about ink",
    about: {
      kind: "link",
      address: `${here}/ink`,
      author: "Ada Lovelace",
      published: "2026-12-01T10:00:00Z",
      site: "The Ink Shop",
      summary: "What ink is made of.",
    },
  });
  const [found] = await search(db, "ada", "vermilion");
  expect(found).toMatchObject({ title: "All about ink", heading: expect.stringContaining("Prices") as string });
  expect(found!.text).not.toContain("Menu");
});

test("an address inside our own network is refused, also when a page leads there", async () => {
  await refused("http://127.0.0.1:1/");
  await refused("https://169.254.169.254/");
  await refused(`${here}/away`);
  await refused(`${here}/empty`);
  expect(await listFiles(db, "ada")).toEqual([]);
});

test("nobody lets us fetch pages without an end", async () => {
  const [first] = await limitsOf(db, "ada");
  const all = await hold(db, "ada", await limitsOf(db, "ada"), first!.most);
  if (all.ok) await db.transaction((tx) => settle(tx, all.id, first!.most));
  await expect(save(here)).rejects.toThrow("limit");
  expect(reached).toBe(0);
});
