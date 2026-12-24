import { expect, test } from "bun:test";
import { decode, readHtml } from "./page.server.ts";

const read = (html: string, url = "https://ink.example/a/b") => readHtml(html, url);
const body = async (html: string) => (await read(`<!doctype html><title>t</title><body>${html}`)).text;

test("a page becomes its words, with headings, lists, links, code and tables", async () => {
  expect(
    await body(`<h1>Ink &amp; paper</h1><p>Two   kinds
      of <b>ink</b>, see <a href="../c?x=1&amp;y=2">the <i>list</i></a> or <a href="#top">the top</a>.<br>Next line</p>
      <ul><li>Blue<ul><li>Dark</li></ul></li><li><p>Red</p></li></ul><ol start="3"><li>One<li>Two</ol>
      <pre><code class="language-ts">const a = 1;
  const b = "&lt;b&gt;";</code></pre><p>Run <code>bun test</code></p>
      <table><thead><tr><th>Ink</th><th>Price</th></tr></thead><tr><td><p>Blue</p></td><td>4 euros</td></tr></table>`),
  ).toBe(`# Ink & paper

Two kinds of ink, see [the list](https://ink.example/c?x=1&y=2) or the top.
Next line

- Blue
  - Dark
- Red

3. One
4. Two

\`\`\`
const a = 1;
  const b = "<b>";
\`\`\`

Run \`bun test\`

| Ink | Price |
| --- | --- |
| Blue | 4 euros |`);
});

test("menus, scripts and whatever a person can't see stay out", async () => {
  const text =
    await body(`<header>Logo</header><nav>Menu</nav><div role="navigation">Crumbs</div><main><header><h1>Ink</h1></header>
    <p>It is blue.</p><p hidden>Secret one</p><div aria-hidden="true">Secret two</div><p style="color:red;display: none">Secret three</p>
    <script>four()</script><style>five{}</style><noscript>six</noscript><template>seven</template><svg><title>eight</title></svg>
    <a href="javascript:alert(1)">Press</a><button>Buy</button></main><aside>Adverts</aside><footer>Cookies</footer>`);
  expect(text).toBe("# Ink\n\nIt is blue.\n\nPress");
});

test("a list of the same page in other languages is a menu, and an empty item leaves nothing behind", async () => {
  const languages = ["de", "fr"].map((l) => `<li><a href="/${l}" hreflang="${l}">${l}</a></li>`).join("");
  expect(await body(`<h2></h2><ul>${languages}</ul><ul><li></li><li>One</li><li> </li></ul><p>Two</p><h2></h2>`)).toBe(
    "- One\n\nTwo",
  );
});

test("an old page in its own character set is read right", () => {
  // "Čapek žil" the way pages in Central Europe were saved before UTF-8.
  const bytes = [0xc8, 0x61, 0x70, 0x65, 0x6b, 0x20, 0xbe, 0x69, 0x6c];
  const page = (head: string) => new Uint8Array([...new TextEncoder().encode(`${head}<p>`), ...bytes]);
  const meta = '<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-2">';
  expect(decode(page(meta), "text/html")).toContain("Čapek žil");
  expect(decode(page(""), "text/html; charset=ISO-8859-2")).toContain("Čapek žil");
  expect(decode(new TextEncoder().encode("Čapek žil"), "text/html; charset=nonsense")).toBe("Čapek žil");
});

test("the article wins over the page around it, and a page without one is read whole", async () => {
  const long = "Ink is made of pigment and water. ".repeat(30).trim();
  expect(await body(`<div>Around</div><article>${long}</article><div>Below</div>`)).toBe(long);
  expect(await body(`<div>Around</div><main><p>${long}</p><article>One</article><article>Two</article></main>`)).toBe(
    `${long}\n\nOne\n\nTwo`,
  );
  // A small box that calls itself an article is not the page.
  expect(await body(`<article>Box</article><div>${long}</div>`)).toBe(`Box\n\n${long}`);
});

test("what the page says about itself, from its head or from its data for search engines", async () => {
  expect(
    await read(`<title>Ink | The Shop</title><meta property="og:site_name" content="The Shop"><meta name="author" content="Ada">
      <meta property="article:published_time" content="2026-12-01"><meta name="description" content="All of it"><p>x`),
  ).toEqual({
    url: "https://ink.example/a/b",
    title: "Ink",
    text: "x",
    author: "Ada",
    published: "2026-12-01",
    site: "The Shop",
    summary: "All of it",
  });
  const data = { "@graph": [{ "@type": "WebSite" }, { author: [{ name: "Ada" }], datePublished: "2026-12-02" }] };
  const page = await read(
    `<title>Ink</title><script type="application/ld+json">${JSON.stringify(data)}</script><script type="application/ld+json">{broken</script>`,
  );
  expect(page).toMatchObject({ title: "Ink", author: "Ada", published: "2026-12-02" });
});

// Before, 50 KB of nested boxes kept the whole server busy for minutes.
const LOTS = 1_900_000;
const nasty: Record<string, (n: number) => string> = {
  "an ordinary long page": (n) => "<p>Some words, and a <a href='/x'>link</a>.</p>".repeat(n / 47),
  "boxes in boxes": (n) => "<div>x".repeat(n / 6),
  "boxes that close": (n) => "<div>".repeat(n / 11) + "</div>".repeat(n / 11),
  "tables in tables": (n) => "<table><tr><td>x".repeat(n / 16),
  "lists in lists": (n) => "<ul><li>x".repeat(n / 9),
  "closing what was never open": (n) => "<div>".repeat(n / 10) + "</b>".repeat(n / 8),
  "forms and svg": (n) => "<form><svg><path>".repeat(n / 17),
  "a thousand attributes": (n) => `<div ${"a b=c ".repeat(n / 6)}>x</div>`,
  "links in links": (n) => "<a href=x>y".repeat(n / 11),
  "only spaces": (n) => `a${" ".repeat(n)}b`,
  "open comments": (n) => "<!--".repeat(n / 4),
};
for (const [name, make] of Object.entries(nasty))
  test(`the server keeps answering while it reads ${name}`, async () => {
    const page = `<!doctype html><title>t</title><body>${make(LOTS)}`;
    let [longest, last, goesOn] = [0, performance.now(), true];
    const beat = () => {
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
      if (goesOn) setImmediate(beat);
    };
    beat();
    const started = performance.now();
    const { text } = await read(page, `https://ink.example/${"long/".repeat(300)}`);
    goesOn = false;
    beat();
    expect(text.length).toBeLessThanOrEqual(2_100_000);
    // Loosely, because other tests run at the same time. Alone it is a tenth of that.
    expect(longest).toBeLessThan(1000);
    expect(performance.now() - started).toBeLessThan(5000);
  });
