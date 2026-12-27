// A real computer. `bun run images` starts one and gives its address. Elsewhere this is skipped.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { onOwn } from "../../server/sandbox.server.ts";
import type { Asker } from "../chat/tool.server.ts";
import { computerTools } from "./computer.server.ts";

const { BOX_URL: url = "http://localhost", BOX_KEY: key = "", BOX_DESK } = process.env;
const real = test.skipIf(!BOX_DESK);
const box = onOwn(url, key, `chat-${crypto.randomUUID()}`);
let hosts = "";
const tools = computerTools({ boxes: () => box, hosts: () => hosts });
const asker = { signal: AbortSignal.timeout(80_000) } as Asker;
const use = async (...steps: object[]) => (await tools.computer!.run({ steps }, asker)) as string;
const person = (body: object) => box.desk!("person", { hosts, body });
const numberOf = (screen: string, words: string) =>
  Number(new RegExp(`\\[(\\d+)\\] [^\\n]*${words}`).exec(screen)?.[1]);

const page = `<!doctype html><title>Shop</title><h1>Ink</h1>
<label>Name <input></label><label>Secret <input type="password"></label>
<button onclick="this.textContent = 'Hello ' + document.querySelector('input').value">Greet</button>
<button onclick="document.title = 'Sold'">Buy now</button>
${Array.from({ length: 80 }, (_, i) => `<p>line ${i}</p>`).join("")}<button>Last one</button>`;
const open = { open: "file:///box/work/shop.html" };
let screen = "";

beforeAll(async () => {
  if (!BOX_DESK) return;
  await box.write([{ path: "shop.html", content: page }]);
  screen = await use(open);
}, 60_000);
afterAll(() => (BOX_DESK ? box.remove() : undefined));

real("a page tells what is on it, and several steps go in one call", async () => {
  expect(screen).toContain('Window "Shop');
  expect(screen).toContain("# Ink");
  const [name, secret, greet] = ["Name", "Secret", "Greet"].map((words) => numberOf(screen, words));
  const after = await use(
    { type: "Łukasz Žižek", into: name },
    { type: "hidden words", into: secret },
    { click: greet },
  );
  expect(after).toContain('button "Hello Łukasz Žižek"');
  expect(after).toContain("New or different:");
  // Neither what is the same as before, nor what stands in the field for a password.
  expect(after).not.toContain("# Ink");
  expect(after).not.toContain("hidden words");
});

real("it stops at the first step that doesn't work, and says why", async () => {
  const after = await use({ key: "Escape" }, { click: 9_999 }, { key: "ctrl+w" });
  expect(after).toContain("Stopped at step 2 of 3: There is no 9999 on the screen");
  expect(after).toContain('Window "Shop');
});

real("after scrolling it tells the words that are there now", async () => {
  expect(await use({ scroll: 50 }, { scroll: 50 })).toContain("Last one");
  expect(await use({ scroll: -50 }, { scroll: -50 })).toContain("# Ink");
});

real("it finds what is on the screen inside of a frame that isn't, and says when it cut something", async () => {
  const lines = Array.from({ length: 80 }, (_, i) => `<p>row ${i}</p>`).join("");
  const slides = [1, 2, 3].map((n) => `<p style="flex:none;width:100%">slide ${n}</p>`).join("");
  // As tall as the window, like the frame of many websites: after scrolling only what flows out of it is to be seen.
  const tall = `<!doctype html><title>Tall</title><style>html,body,main{height:100%;margin:0}</style>
<main><section style="height:100%">${lines}<p>${"word ".repeat(120)}end of it</p><p>${"long ".repeat(500)}</p>
<div style="overflow:hidden;width:300px"><div role="group" aria-label="Slides" style="display:flex;transform:translateX(-200%)">${slides}</div></div>
</section></main>`;
  await box.write([{ path: "tall.html", content: tall }]);
  expect(await use({ open: "file:///box/work/tall.html" })).toContain("row 0");
  const down = await use({ scroll: 50 }, { scroll: 50 });
  expect(down).toContain("end of it");
  expect(down).toMatch(/long …$/m);
  expect(down).toContain("slide 3");
  expect(down).not.toContain("slide 1");
  expect(down).not.toContain("row 0\n");
});

real("it doesn't wait for words when nothing moves any more", async () => {
  const start = Date.now();
  expect(await use({ wait: "row 0" })).toContain('"row 0" isn\'t on the screen, and nothing moves');
  expect(Date.now() - start).toBeLessThan(12_000);
  await use(open);
});

real("on a computer with a way out, what can't be taken back needs the other tool", async () => {
  const buy = numberOf(await use(), "Buy now");
  hosts = "example.com";
  expect(await use({ click: buy })).toContain("Use press with element");
  expect(await use({ key: "Return" })).toContain("Use press with element");
  // The button changed after a person had seen it.
  const wrong = await tools.press!.run({ element: buy, says: "Buy one", why: "One bottle" }, asker);
  expect(wrong).toContain('There stands "Buy now" and not "Buy one"');
  expect(await use()).not.toContain('Window "Sold');
  expect(await tools.press!.run({ element: buy, says: "Buy now", why: "One bottle" }, asker)).toContain('"Sold');
  hosts = "";
});

real("the agent waits while a person is at it, and sees everything again afterwards", async () => {
  await person({ steps: [{ key: "F5" }] });
  const waiting = use();
  expect(await Promise.race([waiting, Bun.sleep(800).then(() => "still waiting")])).toBe("still waiting");
  const picture = await box.desk!("picture?after=0", { hosts });
  expect(picture.headers.get("x-held")).toBe("yes");
  expect(Buffer.from(await picture.bytes()).readUInt16BE(0)).toBe(0xffd8);
  await person({ steps: [], release: true });
  expect(await waiting).toContain("# Ink");
});

real("it reaches what it was given and nothing else, least of all what is inside", async () => {
  const title = async (address: string) => (await use({ open: address }, { key: "F5" })).split("\n")[1]!;
  expect(await title("https://example.com")).not.toContain("Example Domain");
  hosts = "*.example.com,example.com";
  expect(await title("https://example.com")).toContain("Example Domain");
  expect(await title("https://example.org")).not.toContain("Example Domain");
  hosts = "*";
  expect(await title("https://example.org")).toContain("Example Domain");
  // A name that leads to an address inside.
  expect(await use({ open: "https://localtest.me" })).toContain("localtest.me - Network error");
  hosts = "";
});

real("other programs work too, with the same files", async () => {
  await use({ open: "mousepad note.txt" }, { type: "First\nSecond" }, { key: "ctrl+s" });
  await Bun.sleep(300);
  expect(new TextDecoder().decode(await box.read("note.txt"))).toBe("First\nSecond");
  const told = await use({ open: "lxterminal" }, { type: "cat note.txt" }, { key: "Return" }, { wait: "Second" });
  expect(told).toContain("First\nSecond");
});

real("whoever only watches wakes nobody up", async () => {
  const other = onOwn(url, key, `chat-${crypto.randomUUID()}`);
  expect((await other.desk!("picture?after=0", { hosts: "" })).status).toBe(404);
});
