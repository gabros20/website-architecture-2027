import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";

// What a model writes, in a real browser.
const { outputs } = await Bun.build({ entrypoints: [join(import.meta.dirname, "markdown.ts")], target: "browser" });
const code = await outputs[0]!.text();
const server = Bun.serve({
  port: 0,
  fetch: (request) =>
    request.url.endsWith(".js")
      ? new Response(code, { headers: { "Content-Type": "text/javascript" } })
      : new Response("<!doctype html><title>Test</title><div></div>", { headers: { "Content-Type": "text/html" } }),
});
let view: Bun.WebView;
beforeAll(async () => {
  view = new Bun.WebView({ width: 400, height: 400 });
  await view.navigate(server.url.href);
});
afterAll(async () => {
  view.close();
  await server.stop(true);
});
const html = (text: string) =>
  view.evaluate<string>(
    `import("/m.js").then(({ render }) => { const d = document.createElement("div"); d.append(...render(${JSON.stringify(text)})); return d.innerHTML; })`,
  );

test("paragraphs, lists, bold words and code", async () => {
  expect(await html("Hello **you**\n\n- one\n- `two`\n  more\n\n1. first\n\n# Title\ntext")).toBe(
    "<p>Hello <strong>you</strong></p><ul><li>one</li><li><code>two</code> more</li></ul><ol><li>first</li></ol><p><strong>Title</strong>\ntext</p>",
  );
  expect(await html("Look:\n```js\na < **b**\n```\ndone")).toBe("<p>Look:</p><pre>a &lt; **b**</pre><p>done</p>");
});

test("an answer that somebody made long on purpose stops nobody", async () => {
  const start = performance.now();
  for (const sign of ["[", "[a](", "**", "`", "```\n", "\n", "http://", "- ", "|", "1. a\n "])
    await html(sign.repeat(100_000 / sign.length));
  expect(performance.now() - start).toBeLessThan(5000);
});

test("a link leads to the web, a mail or a phone, and one to elsewhere opens beside the site", async () => {
  expect(await html("[Prices](/prices) or https://example.com/a.")).toBe(
    `<p><a href="${server.url.origin}/prices">Prices</a> or <a href="https://example.com/a" target="_blank" rel="noopener noreferrer">https://example.com/a</a>.</p>`,
  );
  for (const to of ["javascript:alert(1)", "data:text/html,hi", "JaVaScRiPt:alert(1)", "vbscript:x", "https://"])
    expect(await html(`[click](${to})`)).toBe("<p>click</p>");
});

test("markup is text", async () => {
  expect(await html("<img src=x onerror=alert(1)> [<b>x</b>](/a)")).toBe(
    `<p>&lt;img src=x onerror=alert(1)&gt; <a href="${server.url.origin}/a">&lt;b&gt;x&lt;/b&gt;</a></p>`,
  );
});
