// bun run tokens: DESIGN.md → tokens.css. With --check it writes nothing and fails when the CSS is out of date.
// It also measures contrast: text pairs need 4.5:1, control edges and the focus ring 3:1.
import { join } from "node:path";

type Tree = { [key: string]: string | number | string[] | Tree };
const root = join(import.meta.dirname, "..");
const pkg = (await Bun.file(join(root, "package.json")).json()) as { config: { tokens?: string; kit?: string } };
const out = pkg.config.tokens ?? "src/styles/tokens.css";

const [, yaml] = (await Bun.file(join(root, "DESIGN.md")).text()).split(/^---$/m);
const design = Bun.YAML.parse(yaml!) as Tree;
const get = (path: string) => path.split(".").reduce((t, k) => t[k] as Tree, design);

const round = (n: number) => Number(n.toFixed(4));

/** [phone, desktop] becomes a clamp() that grows from 360px to 1440px. rem stays in it, so browser zoom works. */
function size(value: Tree[string]): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (!Array.isArray(value)) throw new Error("DESIGN.md: a size must be one value or [phone, desktop]");
  const [min, max] = value.map((v) => Number.parseFloat(v)) as [number, number];
  if (min === max) return `${min}rem`;
  const slope = (max - min) / (90 - 22.5);
  return `clamp(${min}rem, ${round(min - slope * 22.5)}rem + ${round(slope * 100)}vw, ${max}rem)`;
}

const vars = (prefix: string, tree: Tree, indent = "  ") =>
  Object.entries(tree).map(([k, v]) => `${indent}--${prefix}-${k}: ${size(v)};`);

const fonts = Object.entries(get("typography")).flatMap(([name, t]) => {
  const f = t as Record<string, string | number>;
  return [
    `  --font-${name}: ${f.fontFamily};`,
    ...(f.fontWeight ? [`  --weight-${name}: ${f.fontWeight};`] : []),
    ...(f.lineHeight ? [`  --leading-${name}: ${f.lineHeight};`] : []),
    ...(f.letterSpacing ? [`  --tracking-${name}: ${f.letterSpacing};`] : []),
  ];
});

const css = `/* Generated from DESIGN.md by scripts/tokens.ts. Do not edit: change DESIGN.md, run bun run tokens. */
:root {
  color-scheme: light dark;
${vars("color", get("colors.light")).join("\n")}
${fonts.join("\n")}
${vars("step", get("steps")).join("\n")}
${vars("space", get("spacing")).join("\n")}
${vars("radius", get("rounded")).join("\n")}
${vars("measure", get("measure")).join("\n")}
${vars("duration", get("motion.duration")).join("\n")}
${vars("ease", get("motion.ease")).join("\n")}
}
:root[data-theme="light"] {
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${vars("color", get("colors.dark"), "    ").join("\n")}
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
${vars("color", get("colors.dark")).join("\n")}
}
`;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const surfaces = ["surface", "surface-raised", "surface-sunken"];
const pairs: [string, string[], number][] = [
  ["text", surfaces, 4.5],
  ["text-muted", surfaces, 4.5],
  ["accent", [...surfaces, "accent-soft"], 4.5],
  ["success", surfaces, 4.5],
  ["warning", surfaces, 4.5],
  ["danger", surfaces, 4.5],
  ["on-accent", ["accent"], 4.5],
  ...["key", "string", "call", "tag", "value", "comment"].map((k): [string, string[], number] => [
    `code-${k}`,
    ["text"],
    4.5,
  ]),
  ["border-strong", surfaces, 3],
  ["focus", surfaces, 3],
];
const errors: string[] = [];
for (const theme of ["light", "dark"]) {
  const c = get(`colors.${theme}`) as Record<string, string>;
  for (const [fg, backgrounds, min] of pairs)
    for (const bg of backgrounds) {
      const ratio = contrast(c[fg]!, c[bg]!);
      if (ratio < min) errors.push(`${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${min}:1`);
    }
}

const file = Bun.file(join(root, out));
const current = (await file.exists()) ? await file.text() : "";
let next = css;
// A single-file page carries the tokens and the kit inside it, each between two markers.
if (out.endsWith(".html")) {
  next = current;
  for (const [name, text] of [
    ["tokens", css],
    ["kit", await Bun.file(join(root, pkg.config.kit!)).text()],
  ] as const) {
    const start = `/* ${name}:start */\n`;
    const [a, b] = [next.indexOf(start), next.indexOf(`/* ${name}:end */`)];
    if (a < 0 || b < 0) errors.push(`${out} has no ${name}:start and ${name}:end markers`);
    else next = next.slice(0, a + start.length) + text + next.slice(b);
  }
}
if (process.argv.includes("--check")) {
  if (current !== next) errors.push(`${out} is out of date. Run: bun run tokens`);
} else if (!errors.length) await Bun.write(file, next);

for (const e of errors) console.error(`✖ ${e}`);
if (errors.length) process.exit(1);
console.log(`✔ tokens: ${out}`);
