// A real Postgres in a container, for checks that the one inside the tests can't do: it does one thing at a time.
import { $ } from 'bun';

export const hasDocker = async () => !(await $`docker info`.quiet().nothrow()).exitCode;

export interface Postgres extends AsyncDisposable {
  /** Makes an empty database and gives its address. */
  database: (name: string) => Promise<string>;
}

/** `await using` it: the container goes when the block ends, also after an error. */
export async function postgres(): Promise<Postgres> {
  // A name of its own: Docker removes a stopped container a moment later, and until then its name is taken.
  const name = `web-templates-postgres-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  const stop = async () => void (await $`docker stop ${name}`.quiet().nothrow());
  try {
    // With the search by meaning, which some templates need and the others don't mind.
    await $`docker run -d --rm --name ${name} -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 pgvector/pgvector:pg17 -c max_connections=300`.quiet();
    const port = (await $`docker port ${name} 5432`.text()).trim().split(':').at(-1);
    // Asked over the network: during its very first start Postgres answers only inside the container.
    for (let i = 0; i < 120 && (await $`docker exec ${name} pg_isready -h 127.0.0.1 -U postgres`.quiet().nothrow()).exitCode; i++) await Bun.sleep(250);
    return {
      [Symbol.asyncDispose]: stop,
      database: async (database) => {
        await $`docker exec ${name} createdb -h 127.0.0.1 -U postgres ${database}`.quiet();
        return `postgres://postgres:test@127.0.0.1:${port}/${database}`;
      },
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
