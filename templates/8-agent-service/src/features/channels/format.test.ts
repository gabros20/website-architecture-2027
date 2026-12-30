import { expect, test } from "bun:test";
import { split, toGithub, toHtml, toSlack, toSpeech } from "./format.ts";

test("what a model writes becomes the few tags of Telegram, and everything else stays text", () => {
  expect(toHtml("# Ink & paper\n\n- **two** `a<b`\n- *slanted*, 2 * 3 * 4, snake_case")).toBe(
    "<b>Ink &amp; paper</b>\n\n• <b>two</b> <code>a&lt;b</code>\n• <i>slanted</i>, 2 * 3 * 4, snake_case",
  );
  expect(toHtml("Before\n```ts\nif (a < b) **x**\n```\nafter")).toBe("Before\n<pre>if (a &lt; b) **x**</pre>\nafter");
  expect(toHtml("<b>no</b> <script>")).toBe("&lt;b&gt;no&lt;/b&gt; &lt;script&gt;");
  expect(toHtml("| a | b |\n|---|---|\n| 1 | 2 |\n\nEnd")).toBe("<pre>| a | b |\n|---|---|\n| 1 | 2 |</pre>\n\nEnd");
});

test("a link says where it leads, and a picture is only a link", () => {
  expect(toHtml("[our bank](https://evil.example/a?b=1&c)")).toBe(
    '<a href="https://evil.example/a?b=1&amp;c">our bank</a> (evil.example)',
  );
  expect(toHtml("![x](https://evil.example/secret)")).toBe(
    '<a href="https://evil.example/secret">x</a> (evil.example)',
  );
  // The words name another place, and the real one hides in it.
  for (const words of ["https://github.com/me", "github.com", "https://hub.com@github.com", "hub.com.evil.example"])
    expect(toHtml(`[${words}](https://hub.com/login)`)).toEndWith("(hub.com)");
  for (const words of ["https://hub.com/login", "hub.com", "www.hub.com?a=1"])
    expect(toHtml(`[${words}](https://www.hub.com/login)`)).toEndWith("</a>");
  expect(toHtml("[x](javascript:alert(1))")).toBe("x (javascript:alert(1))");
  expect(toHtml('[x](https://a.example/"onclick=1)')).not.toContain('"onclick');
});

test("a long answer is cut between paragraphs, and code goes on as code", () => {
  expect(split("Short", 100)).toEqual(["Short"]);
  const parts = split(["a".repeat(60), "b".repeat(60), "c".repeat(20)].join("\n\n"), 100);
  expect(parts).toEqual(["a".repeat(60), `${"b".repeat(60)}\n\n${"c".repeat(20)}`]);
  const code = `Look:\n\n\`\`\`ts\n${Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n")}\n\`\`\`\n\nDone`;
  const some = split(code, 100);
  expect(some.length).toBeGreaterThan(2);
  for (const part of some) {
    expect(part.length).toBeLessThanOrEqual(110);
    expect((part.match(/```/g) ?? []).length % 2).toBe(0);
  }
  const lines = some.flatMap((part) => part.match(/line \d+/g) ?? []);
  expect(lines).toEqual(Array.from({ length: 30 }, (_, i) => `line ${i}`));
});

const letters = (one: string) => one.replace(/[\s`]/g, "");
test("no message is longer than Telegram takes, and no letter gets lost", () => {
  for (const text of [
    "word ".repeat(4_000),
    "x".repeat(9_000),
    "😀".repeat(5_000),
    "```\n" + "y".repeat(9_000),
    "a\n".repeat(6_000),
  ]) {
    const parts = split(text, 3_500);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(4_096);
      expect(part.isWellFormed()).toBe(true);
    }
    expect(letters(parts.join(""))).toBe(letters(text));
  }
});

test("a fence that nobody closes takes nothing away, and a long first line of code isn't repeated", () => {
  const words = "Before it. ".repeat(3);
  expect(split(`${words}\n\`\`\`js\n\`\`\`\`\`x`, 30).join("")).toContain("Before it.");
  const parts = split(`\`\`\`${"a".repeat(3000)}\nrun()\n\`\`\``, 1500);
  expect(parts.every((part) => part.length <= 1500)).toBe(true);
  expect(parts.join("")).toContain("run()");
  expect(toHtml("[a [b](https://x.example)")).toBe('[a <a href="https://x.example/">b</a> (x.example)');
});

test("an answer that somebody made long on purpose stops nobody", () => {
  // A page that the model has read can ask for this.
  const start = performance.now();
  for (const sign of [
    "[",
    "![",
    "[a](",
    "[a]([",
    "**",
    "*a",
    "`",
    "` ``",
    "```\n",
    "```a\n",
    "```\n\n",
    "|\n",
    "~~~\n",
    "\n",
    " ",
    " |",
  ])
    for (const head of ["", "```\n", "[a]("]) {
      const text = head + sign.repeat(100_000 / sign.length);
      for (const write of [toHtml, toSlack, toGithub, toSpeech]) write(text);
      expect(split(text, 4000).every((part) => part.length <= 4000)).toBe(true);
    }
  expect(performance.now() - start).toBeLessThan(5000);
}, 60_000);
