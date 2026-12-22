// bun run share ["Headline"]: draws public/share.png, the 1200×630 picture chat apps and social sites show for a link.
// It uses the project's own tokens, so run it again after a brand change. Needs macOS, or Chrome on Linux.
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { share: { brand: string; headline: string }; tokens?: string };
};
const headline = process.argv[2] ?? config.share.headline;
const tokens = await Bun.file(join(root, config.tokens ?? "src/styles/tokens.css")).text();
const page = `<!DOCTYPE html><html data-theme="light"><meta charset="utf-8"><style>${tokens}
body { margin: 0; height: 630px; box-sizing: border-box; padding: 72px; display: flex; flex-direction: column; justify-content: space-between;
  background: var(--color-surface); color: var(--color-text); font-family: var(--font-display); }
b { font-size: 40px; letter-spacing: -0.02em; } b::before { content: ""; display: inline-block; width: 28px; height: 28px; margin-right: 16px; border-radius: 8px; background: var(--color-accent); }
p { margin: 0; font-size: 112px; font-weight: var(--weight-display); line-height: 1; letter-spacing: var(--tracking-display); text-wrap: balance; }
</style><b>${Bun.escapeHTML(config.share.brand)}</b><p>${Bun.escapeHTML(headline)}</p></html>`;

const view = new Bun.WebView({ width: 1200, height: 630 });
await view.navigate(`data:text/html;base64,${Buffer.from(page).toString("base64")}`);
const image = await view.screenshot();
view.close();
await Bun.write(join(root, "public/share.png"), image);
console.log(`✔ public/share.png  ${(image.size / 1024).toFixed(0)} KB`);
