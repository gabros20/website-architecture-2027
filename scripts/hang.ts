// A server that hangs has to start again by itself, and one whose database is away has to stay up. Tried on the real
// image with the Docker on this machine, the way deploy/compose.yml runs it. Part of `bun run images`.
import { $ } from 'bun';

/** Each template reads what it needs of these. */
const settings = {
  DATABASE_URL: 'postgres://postgres:only-here@db:5432/postgres', SITE_URL: 'https://site.example', BETTER_AUTH_SECRET: crypto.randomUUID().repeat(2),
  MAIL_KEY: 'none', MAIL_FROM: 'Site <site@site.example>', ANTHROPIC_KEY: 'none', API_KEY: crypto.randomUUID().repeat(2), SCRIPT: 'on',
};

/** `folder` and `file`: where the image is built, for the step of it that can bring the tables. */
export async function startsAgain(id: string, tag: string, folder: string, file: string) {
  const name = `web-templates-hang-${process.pid}`;
  const [db, tables] = [`${name}-db`, `${name}-tables`];
  const env = Object.entries(settings).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
  const until = async (what: string, is: () => Promise<boolean>) => {
    for (let i = 0; i < 150; i++) { if (await is()) return; await Bun.sleep(200); }
    throw new Error(`${what}: ${(await $`docker logs --tail 20 ${name}`.quiet().nothrow()).stderr.toString()}`);
  };
  try {
    await $`docker network create ${name}`.quiet();
    await $`docker run -d --name ${db} --network ${name} --network-alias db -e POSTGRES_PASSWORD=only-here pgvector/pgvector:pg17`.quiet();
    await $`docker build --target build --file ${file} --tag ${tables} .`.cwd(folder).quiet();
    const isReady = async () => (await $`docker exec ${db} pg_isready -h 127.0.0.1`.quiet().nothrow()).exitCode === 0;
    await until('The database never came', isReady);
    await $`docker run --rm --network ${name} -e DATABASE_URL=${settings.DATABASE_URL} ${tables} bun run db:migrate`.quiet();
    // The health check is asked by hand, or this would take minutes.
    await $`docker run -d --name ${name} --network ${name} --init --restart unless-stopped --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true --no-healthcheck ${env} ${tag}`.quiet();
    const test = JSON.parse(await $`docker image inspect ${tag} --format ${'{{json .Config.Healthcheck.Test}}'}`.text()) as string[];
    const ask = async () => (await $`docker exec ${name} ${test.slice(1)}`.quiet().nothrow()).exitCode;
    const starts = async () => (await $`docker inspect ${name} --format ${'{{.RestartCount}}'}`.text()).trim();
    const isWell = async () => (await ask()) === 0;
    await until("It didn't start", isWell);
    await $`docker stop -t 1 ${db}`.quiet();
    for (let i = 0; i < 4; i++) if (await isWell()) throw new Error('It says that it is well without a database');
    if ((await starts()) !== '0') throw new Error('It starts again only because the database is away');
    await $`docker start ${db}`.quiet();
    await until('The database never came back', isReady);
    await until("It didn't find the database again", isWell);
    await $`docker exec ${name} sh -c ${'kill -STOP $(cat /proc/1/task/1/children)'}`.quiet();
    for (let i = 0; i < 3; i++) await ask();
    await until('It hangs, and nobody starts it again', async () => (await starts()) === '1');
    await until("It didn't come back", isWell);
    console.log(`✔ ${id} starts again after it hung`);
    return true;
  } catch (error) {
    console.error(`✖ ${id}: ${(error as Error).message}`);
    return false;
  } finally {
    await $`docker rm -f -v ${name} ${db}`.quiet().nothrow();
    await $`docker network rm ${name}`.quiet().nothrow();
    await $`docker image rm ${tables}`.quiet().nothrow();
  }
}
