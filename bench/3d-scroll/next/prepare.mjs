// Stage the very same inputs for Turbopack, without coupling the starter to Next.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = '../../../code/';
const dir = 'app/generated/';
mkdirSync(dir, { recursive: true });
for (const file of ['styles', 'elements/site-pin.css', 'elements/site-scene.css', 'scenes/chair-turn/look.js']) {
  cpSync(root + file, dir + file, { recursive: true });
}
cpSync(root + 'public/iv', 'public/iv', { recursive: true });
const font = '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
cpSync(root + 'node_modules/' + font, 'public/inter.woff2');
const css = dir + 'styles/chair-lab.css';
writeFileSync(css, readFileSync(css, 'utf8').replace(font, '/inter.woff2'));
const home = JSON.parse(readFileSync(root + 'content/pages/home/en.json'));
writeFileSync(dir + 'chair.json', JSON.stringify(home.sections.find(s => s.type === 'turntable')));
