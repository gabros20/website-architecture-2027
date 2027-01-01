// bun run cover: draws the picture at the top of the README, light and dark, from templates.json and the list of blocks.
// Run it after a template or a block has come or gone: `bun run check` says so. It uses your Google Chrome.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root, templates, type Template } from './lib.ts';

type Look = 'light' | 'dark';
interface Block { name: string; on: string[] }
interface Brick { name: string; at: number; row: number; size: number }

/** The names in the picture, in one line. The check compares it with what is there today. */
export const inPicture = (blocks: string[], list: Pick<Template, 'id'>[] = templates) => [...list.map(({ id }) => id), ...blocks].join(' ');
export const coverList = join(root, 'docs/assets/cover.txt');

/** Blocks with what they bring along, from the table that scripts/blocks.ts writes. */
export function blocksIn(page: string): Block[] {
  return [...page.matchAll(/^\| \[`([\w-]+)`\]\([^)]*\) \| [^|]* \| ([^|]*) \|/gm)].map(([, name, on]) => ({ name: name!, on: [...on!.matchAll(/\[([\w-]+)\]/g)].map(([, one]) => one!) }));
}

/** Lays the bricks in full rows, `wide` studs each: what others stand on lies at the bottom. The last row stays open. */
export function wall(blocks: Block[], wide: number): Brick[] {
  const level = (name: string): number => Math.max(0, ...(blocks.find((one) => one.name === name)?.on ?? []).map((one) => 1 + level(one)));
  const used = (name: string) => blocks.filter(({ on }) => on.includes(name)).length;
  const order = blocks.toSorted((a, b) => level(a.name) - level(b.name) || used(b.name) - used(a.name) || a.name.localeCompare(b.name));
  const rows: { name: string; size: number }[][] = [[]];
  const full = (row: { size: number }[]) => row.reduce((sum, { size }) => sum + size, 0);
  for (const { name } of order) {
    const size = Math.max(3, Math.ceil((name.length * 7.6 + 18) / STUD));
    if (full(rows.at(-1)!) + size > wide) rows.push([]);
    rows.at(-1)!.push({ name, size });
  }
  for (const row of rows.slice(0, -1)) for (let i = 0; full(row) < wide; i++) row[i % row.length]!.size++;
  return rows.flatMap((row, y) => row.map(({ name, size }, i) => ({ name, size, row: y, at: full(row.slice(0, i)) })));
}

// A stud is so wide that 24 of them are as wide as the four templates under the wall.
const [WIDE, BRICK, COLUMN, BASE, LEFT] = [24, 32, 116, 578, 40];
const STUD = (4 * COLUMN + 3 * 2 + 8) / WIDE;
const COLORS = {
  light: { paper: '#f9f8f4', ink: '#181715', muted: '#5c5956', line: '#85827c', brick: '#ffffff', mine: '#ed4021', onMine: '#ffffff' },
  dark: { paper: '#121110', ink: '#ecebe6', muted: '#b0ada7', line: '#85827c', brick: '#1c1b19', mine: '#ff6a4a', onMine: '#1a0d09' },
};
const ASTRO = { light: ['#bc2408', '', '#ffffff'], dark: ['#ff947b', '', '#1a0d09'] };
// The name that fits under a number. A template that is missing here shows its whole name.
const SHORT: Record<string, string> = {
  '0-single-html': 'Single|HTML file', '1-vite-vanilla': 'Vite +|TypeScript', '2-astro-vanilla': 'Astro', '3-astro-react-islands': 'Astro +|React', '4-react-spa': 'React app',
  '5-tanstack-start-fullstack': 'Full-stack|TanStack', '5-nextjs-fullstack': 'Full-stack|Next.js', '6-ai-chat': 'AI chat', '7-ai-agents': 'AI agents', '8-agent-service': 'Agent|service',
};
const BRANCHES = [{ to: 3, name: 'A website' }, { to: 5, name: 'An app' }, { to: 7, name: 'An app around a model' }, { to: 8, name: 'A service' }];

const studs = (x: number, y: number, size: number, style: string) => Array.from({ length: size }, (_, i) => `<rect x="${x + i * STUD + 5}" y="${y - 5}" width="10" height="6" rx="1.5" ${style}/>`).join('');

export function draw(blocks: Block[], look: Look): string {
  const c = COLORS[look];
  const branch = (t: Template) => BRANCHES.findIndex(({ to }) => t.stone <= to);
  const columns = templates.map((t, i) => ({ t, x: LEFT + i * (COLUMN + 2) + branch(t) * 8, high: t.stone < 5 ? 84 + t.stone * 27 : t.stone < 8 ? 196 : 330 }));
  const under = columns.filter(({ t }) => t.stone >= 5 && t.stone < 8);
  const from = under[0]!.x;
  const bricks = wall(blocks, WIDE);
  const top = BASE - under[0]!.high;
  const last = bricks.at(-1)!;
  const mine = { x: from + (last.at + last.size) * STUD, y: top - (last.row + 1) * BRICK, size: 5 };
  if (last.at + last.size + mine.size > WIDE) Object.assign(mine, { x: from, y: mine.y - BRICK });
  const lift = 20;
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${c.paper}}text{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}.n{font-family:ui-serif,'New York',Charter,Cambria,serif}</style>
<svg width="1280" height="640" viewBox="0 0 1280 640"><rect width="1280" height="640" fill="${c.paper}"/>
<g fill="${c.mine}" transform="translate(${LEFT} 40)">${Array.from({ length: 12 }, (_, i) => `<path d="M22 0h8l-5 18h-4z" transform="rotate(${i * 30} 24 24)"/>`).join('')}</g>
<text x="${LEFT - 7}" y="188" font-size="120" font-weight="650" letter-spacing="-6.5" fill="${c.ink}">Web</text><text x="${LEFT - 3}" y="291" font-size="120" font-weight="650" letter-spacing="-6.5" fill="${c.ink}">templates</text>
<text font-size="23" font-weight="450" letter-spacing="-.4" fill="${c.ink}"><tspan x="${LEFT}" y="348">${templates.length} starting points and ${blocks.length} blocks.</tspan><tspan x="${LEFT}" y="379">Copy them, and they are yours.</tspan></text>
${columns.map(({ t, x, high }) => {
    const [fill, , on] = (t.accent ?? ASTRO)[look];
    const lines = (SHORT[t.id] ?? t.name).split('|');
    return `${t.stone >= 5 && t.stone < 8 ? studs(x + (COLUMN - 5 * STUD) / 2, BASE - high, 5, `fill="${fill}"`) : ''}<rect x="${x}" y="${BASE - high}" width="${COLUMN}" height="${high}" fill="${fill}"/>
<text x="${x + 12}" y="${BASE - high + 34}" font-size="30" class="n" fill="${on}">${t.stone}</text>${lines.map((line, i) => `<text x="${x + 12}" y="${BASE - 13 - (lines.length - 1 - i) * 18}" font-size="15" font-weight="600" letter-spacing="-.2" fill="${on}">${line}</text>`).join('')}`;
  }).join('')}
${bricks.map(({ name, at, row, size }) => {
    const [x, y] = [from + at * STUD, top - (row + 1) * BRICK];
    return `${studs(x, y, size, `fill="${c.brick}" stroke="${c.line}"`)}<rect x="${x + 0.5}" y="${y + 0.5}" width="${size * STUD - 1}" height="${BRICK - 1}" fill="${c.brick}" stroke="${c.line}"/><text x="${x + (size * STUD) / 2}" y="${y + 21}" text-anchor="middle" font-size="13.5" font-weight="550" fill="${c.ink}">${name}</text>`;
  }).join('')}
<g transform="rotate(-5 ${mine.x + 50} ${mine.y - lift})">${studs(mine.x, mine.y - lift, mine.size, `fill="${c.mine}"`)}<rect x="${mine.x}" y="${mine.y - lift}" width="${mine.size * STUD}" height="${BRICK}" fill="${c.mine}"/><text x="${mine.x + (mine.size * STUD) / 2}" y="${mine.y - lift + 21}" text-anchor="middle" font-size="13.5" font-weight="650" fill="${c.onMine}">yours</text></g>
${BRANCHES.map(({ name }, i) => `<text x="${columns.find(({ t }) => branch(t) === i)!.x}" y="606" font-size="15" font-weight="500" fill="${c.muted}">${name}</text>`).join('')}</svg>`;
}

if (import.meta.main) {
  const chrome = process.env.CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  if (!chrome) {
    console.error('✖ no Google Chrome here. CHROME_PATH says where yours is');
    process.exit(2);
  }
  const blocks = blocksIn(await Bun.file(join(root, 'docs/blocks.md')).text());
  const temp = mkdtempSync(join(tmpdir(), 'cover-'));
  try {
    for (const look of ['light', 'dark'] as const) {
      const [page, picture] = [join(temp, `${look}.html`), join(root, `docs/assets/cover-${look}.png`)];
      await Bun.write(page, draw(blocks, look));
      const shot = Bun.spawn([chrome, '--headless=new', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=1280,640', `--user-data-dir=${join(temp, 'chrome')}`, `--screenshot=${picture}`, `file://${page}`], { stdout: 'ignore', stderr: 'ignore', timeout: 30_000 });
      if ((await shot.exited) !== 0) throw new Error(`Chrome drew no ${look} cover`);
      console.log(`✔ ${picture.slice(root.length + 1)} ${(Bun.file(picture).size / 1024).toFixed(0)} KB`);
    }
    await Bun.write(coverList, `${inPicture(blocks.map(({ name }) => name))}\n`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
