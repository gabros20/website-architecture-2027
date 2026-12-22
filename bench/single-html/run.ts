// bun run bench: the invitation page as it is and with React. Proves that both do the same, then weighs them.
// Both pages speak both languages, from the same words: the template's WORDS object, byte for byte.
// React gets every advantage: its code is minified and leaves out the part that fills the explaining sections.
// Writes results.json, which the page quotes.
import { brotliCompressSync, gzipSync } from "node:zlib";
import { arch, cpus } from "node:os";

const here = import.meta.dir;
const own = await Bun.file(`${here}/../../templates/0-single-html/public/index.html`).text();
const script = own.lastIndexOf("<script>");

const out = await Bun.build({ entrypoints: [`${here}/app.tsx`], target: "browser", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
const bundle = (await out.outputs[0]!.text()).replace(/<\/script/g, "<\\/script");
const words = own.slice(script).match(/^const WORDS = \{$[\s\S]*?^\};$/m)?.[0];
if (!words) throw new Error("the template page has no WORDS object");
// Same document. The elements that React fills start empty, and the template's script makes room for the bundle.
const empty = own.slice(0, script).replace(/(<form[^>]*>)[\s\S]*?(<\/form>)/, "$1$2").replace(/(<div class="stage">[\s\S]*?<div class="cluster">)[\s\S]*?(<\/div>)/, "$1$2");
const pages = { plain: own, react: `${empty}<script>\n${words}\n</script>\n<script type="module">${bundle}</script>\n</body>\n</html>\n` };

const kb = (s: string) => ({ brotli: +(brotliCompressSync(s).length / 1024).toFixed(1), gzip: +(gzipSync(s).length / 1024).toFixed(1) });

const server = Bun.serve({ port: 0, fetch: (r) => new Response(pages[new URL(r.url).pathname.slice(1) as keyof typeof pages] ?? "", { headers: { "content-type": "text/html" } }) });

async function behaves(name: string): Promise<string> {
  const view = new Bun.WebView({ width: 1200, height: 900 });
  await view.navigate(`${server.url.href}${name}`);
  const js = <T>(code: string) => view.evaluate(code) as Promise<T>;
  await js("localStorage.clear()");
  await view.navigate(`${server.url.href}${name}?fresh`);
  const type = (id: string, value: string) => js(`(() => { const el = document.querySelector("#${id}"); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await Bun.sleep(100);
  // What a person reads or hears around the card, in whatever language the page is in.
  const look = () => js<string>(`JSON.stringify([document.documentElement.lang, location.search, document.title, document.querySelector('meta[name="description"]').content,
    [...document.querySelectorAll("header [data-t], header a.button, main [data-t], footer [data-t]")].filter((e) => !e.closest("form, .stage")).map((e) => e.textContent),
    [...document.querySelectorAll("#form label, #form legend, #form button, #form [role=status], .stage button, .face p, #data")].map((e) => e.textContent),
    [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")), [...document.querySelectorAll("#form input, #form textarea")].map((e) => e.value)])`);
  const speak = async () => { await js(`document.querySelector("#lang").click()`); await Bun.sleep(100); return look(); };
  const english = await look(), hungarian = await speak(), back = await speak();
  if (JSON.parse(hungarian)[0] !== "hu" || hungarian === english) throw new Error(`${name}: the switch did not reach Hungarian`);
  await type("title", "Open press night");
  await type("date", "2027-04-02");
  await js(`document.querySelector('[data-key="p-cobalt"]').click()`);
  await js(`document.querySelector('[data-key="d-dots"]').click()`);
  await Bun.sleep(100);
  await view.navigate(`${server.url.href}${name}?again`);
  await Bun.sleep(100);
  const seen = await js<string>(`JSON.stringify([...document.querySelectorAll(".face p")].map((e) => e.textContent).concat(document.querySelector(".front svg").innerHTML.length > 5000, getComputedStyle(document.querySelector(".front")).backgroundColor, document.querySelector("#data").textContent, document.querySelectorAll(".front circle").length))`);
  const changed = await speak();
  await js(`document.querySelector('[data-do="theme"]').click()`);
  const theme = await js<string>("document.documentElement.dataset.theme");
  view.close();
  return [english, hungarian, back, seen, changed, theme].join("\n");
}
const [a, b] = [await behaves("plain"), await behaves("react")];
if (a !== b) { console.error("✖ the two pages differ\n", a, "\n", b); process.exit(1); }
console.log("✔ both pages do the same");

const packages = (await Bun.file(`${here}/bun.lock`).text()).match(/^ {4}"(react|react-dom|scheduler)": \[/gm)!.length;
const result = {
  date: new Date().toLocaleDateString("sv-SE"), machine: `${cpus()[0]!.model}, ${arch()}, ${process.platform}`, bun: Bun.version, react: "19.3.1",
  page: { plain: kb(pages.plain), react: kb(pages.react) }, packages: { plain: 0, react: packages },
};
await Bun.write(`${here}/results.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(result);
server.stop(true);
process.exit();
