import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "./Markdown.tsx";

const shown = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

test("what a model writes can't run and can't load anything", () => {
  expect(shown("<img src=x onerror=alert(1)> <script>alert(1)</script>")).not.toMatch(/<(img|script)/);
  expect(shown("[click](javascript:alert(1)) [data](data:text/html,x)")).not.toContain("href");
  const picture = shown("![chart](https://bad.example/p.png?q=secret)");
  expect(picture).not.toContain("<img");
  expect(picture).toContain('href="https://bad.example/p.png?q=secret"');
});

test("shows lists, tables, marks and signs as elements", () => {
  expect(shown("- **one**\n- `two`")).toBe(
    "<ul><li><span><strong>one</strong></span></li><li><span><code>two</code></span></li></ul>",
  );
  expect(shown("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<td>1</td><td>2</td>");
  expect(shown("Fish & chips < 5 \\* 2")).toBe("<p>Fish &amp; chips &lt; 5 * 2</p>");
});
