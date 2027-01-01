// bun run load [template …]: how much one running copy of a template carries, on this computer and a Postgres beside it.
// The numbers go into docs/hosts.md. They say where it bends and how that looks, not what your server will do.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';
import { root, templates } from './lib.ts';
import { hasDocker, postgres } from './postgres.ts';

const PORT = 4990;
const SITE = `http://localhost:${PORT}`;
const SECONDS = 5;

/** The time that a part of all answers stayed under. */
export const under = (times: number[], part: number) => times.toSorted((a, b) => a - b)[Math.min(times.length - 1, Math.floor(times.length * part))] ?? 0;

/** So many visitors at once, each asking again as soon as the answer is there. */
async function visit(path: string, together: number, headers: Record<string, string>) {
  const times: number[] = [];
  let wrong = 0;
  const until = performance.now() + SECONDS * 1000;
  await Promise.all(
    Array.from({ length: together }, async () => {
      while (performance.now() < until) {
        const start = performance.now();
        const answer = await fetch(SITE + path, { headers, redirect: 'manual' }).catch(() => undefined);
        await answer?.arrayBuffer();
        if (answer?.status === 200) times.push(performance.now() - start);
        else wrong++;
      }
    }),
  );
  return `${Math.round(times.length / SECONDS)} a second, half under ${Math.round(under(times, 0.5))} ms, 95% under ${Math.round(under(times, 0.95))} ms${wrong ? `, ${wrong} went wrong` : ''}`;
}

/** A website with accounts: a page for everybody, and one that asks the database who you are. */
async function website() {
  const answer = await fetch(`${SITE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: SITE },
    body: JSON.stringify({ name: 'Ada', email: 'ada@example.com', password: 'correct horse battery' }),
  });
  if (!answer.ok) throw new Error(`No account: ${answer.status} ${await answer.text()}`);
  const Cookie = answer.headers.getSetCookie().map((one) => one.split(';')[0]).join('; ');
  for (const path of ['/', '/account'])
    for (const together of [10, 100]) console.log(`  ${path} with ${together} at once: ${await visit(path, together, { Cookie })}`);
}

/** The agent service with a model that answers at once, so what is left is our own work. */
async function service(key: string) {
  const { connect } = (await import(join(root, 'templates/8-agent-service/src/client.ts'))) as typeof import('../templates/8-agent-service/src/client.ts');
  const client = connect(SITE, key);
  for (const count of [20, 200, 1000]) {
    const start = performance.now();
    await Promise.all(Array.from({ length: count }, () => client.run('editor', 'Hello')));
    const all = (performance.now() - start) / 1000;
    console.log(`  ${count} tasks at once: done in ${all.toFixed(1)} s, ${Math.round(count / all)} a second`);
  }
}

async function load(id: string, url: string) {
  const cwd = join(root, 'templates', id);
  const key = crypto.randomUUID() + crypto.randomUUID();
  const env = { ...process.env, NODE_ENV: 'production', PORT: String(PORT), DATABASE_URL: url, SITE_URL: id.startsWith('8') ? '' : SITE, BETTER_AUTH_SECRET: key, API_KEY: key, DOLLARS_A_DAY: '1000000', SCRIPT: 'on', ANTHROPIC_KEY: '', OPENAI_KEY: '', OPENROUTER_KEY: '' };
  await $`bun run db:migrate`.cwd(cwd).env(env).quiet();
  const server = Bun.spawn(['sh', '-c', `exec ${(await Bun.file(join(cwd, 'package.json')).json()).scripts.start.replace('NODE_ENV=production ', '')}`], { cwd, env, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    for (let i = 0; !(await fetch(`${SITE}${id.startsWith('8') ? '/health' : '/api/health'}`).catch(() => undefined))?.ok; i++) {
      if (i > 100) throw new Error(`${id} never answered`);
      await Bun.sleep(100);
    }
    console.log(id);
    await (id.startsWith('8') ? service(key) : website());
  } finally {
    server.kill();
    await server.exited;
  }
}

if (import.meta.main) {
  const able = templates.map(({ id }) => id).filter((id) => existsSync(join(root, 'templates', id, 'scripts/migrate.ts')));
  const wanted = process.argv.slice(2);
  const wrong = wanted.filter((id) => !able.includes(id));
  if (wrong.length || !(await hasDocker())) {
    console.error(wrong.length ? `✖ no ${wrong.join(', ')}. There are: ${able.join(', ')}` : '✖ it needs Docker for a Postgres');
    process.exit(2);
  }
  await using server = await postgres();
  // One after the other: they would take the processor from each other.
  for (const [i, id] of (wanted.length ? wanted : able).entries()) {
    await $`bun run build`.cwd(join(root, 'templates', id)).quiet();
    await load(id, await server.database(`load_${i}`));
  }
}
