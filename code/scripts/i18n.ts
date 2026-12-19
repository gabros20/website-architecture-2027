// pnpm i18n:status            list missing and stale translations
// pnpm i18n:lock <file…>      record that a translation matches its current source (after a native speaker approved it)
// pnpm i18n:lock --all        lock every stale translation (use only when you have reviewed them all)
import { loadContentOrThrow } from '../lib/content.ts';
import { translationStatus, lockTranslation } from '../lib/i18n.ts';

const [cmd, ...args] = process.argv.slice(2);
const content = loadContentOrThrow();
const states = translationStatus(content);

if (cmd === 'status') {
  for (const s of states) console.log(`${s.state === 'ok' ? '✔' : s.state === 'stale' ? '⚠' : '✖'} ${s.state.padEnd(7)} ${s.item} [${s.locale}] ${s.file}`);
  const bad = states.filter((s) => s.state !== 'ok');
  console.log(`${bad.length ? bad.length : 'no'} translation(s) need attention`);
  process.exit(states.some((s) => s.state === 'missing') ? 1 : 0);
} else if (cmd === 'lock') {
  const targets = args.includes('--all') ? states.filter((s) => s.state === 'stale') : states.filter((s) => args.includes(s.file));
  if (!targets.length) {
    console.error(args.length ? `No translation file matches: ${args.join(', ')}` : 'usage: pnpm i18n:lock <translation file…> | --all');
    process.exit(1);
  }
  for (const t of targets) {
    if (t.state === 'missing') { console.error(`✖ ${t.file} does not exist`); process.exitCode = 1; continue; }
    console.log(`locked ${t.file} → ${lockTranslation(content.root, t.source, t.file)} (source ${t.source})`);
  }
} else {
  console.error('usage: node scripts/i18n.ts status | lock <file…> | lock --all');
  process.exit(1);
}
