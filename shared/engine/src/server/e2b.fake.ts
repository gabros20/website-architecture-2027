// Only for tests: the part of E2B's client that we use. What a machine does with a script is up to whoever makes it.
import { mock } from "bun:test";

type Run = (id: string, script: string, how: { user?: string; envs?: Record<string, string> }) => Promise<string>;
interface Hands {
  run: Run;
  write?: (id: string, path: string, content: Uint8Array) => Promise<void>;
  read?: (id: string, path: string) => Promise<Uint8Array | undefined>;
  make?: (id: string) => Promise<void>;
  end?: (id: string) => Promise<void>;
}

export async function fakeE2b({ run, write, read, make, end }: Hands) {
  const world = {
    machines: [] as { sandboxId: string; box: string; at: number; options: Record<string, unknown> }[],
    /** Every change of a network, in order. */
    networks: [] as unknown[],
    ended: [] as string[],
  };
  const open = (sandboxId: string) => ({
    sandboxId,
    commands: {
      run: async (script: string, how = {}) => ({ stdout: await run(sandboxId, script, how), exitCode: 0 }),
    },
    files: {
      write: async (path: string, content: Blob) => write?.(sandboxId, path, await content.bytes()),
      exists: async (path: string) => !!(await read?.(sandboxId, path)),
      read: (path: string) => read?.(sandboxId, path),
    },
    updateNetwork: (network: unknown) => Promise.resolve(void world.networks.push(network)),
    setTimeout: () => Promise.resolve(),
    kill: () => Sandbox.kill(sandboxId),
  });
  const Sandbox = {
    list({ query, limit = 100 }: { query: { metadata: { box: string } }; limit?: number }) {
      const page = {
        hasNext: true,
        async nextItems() {
          await Bun.sleep(1);
          page.hasNext = false;
          const all = world.machines.filter(({ box }) => box === query.metadata.box);
          return all.toSorted((a, b) => a.at - b.at).slice(0, limit);
        },
      };
      return page;
    },
    async create(options: { metadata: { box: string } }) {
      await Bun.sleep(1);
      const sandboxId = `e2b-${crypto.randomUUID()}`;
      world.machines.push({ sandboxId, box: options.metadata.box, at: world.machines.length, options: { ...options } });
      await make?.(sandboxId);
      return open(sandboxId);
    },
    connect: (sandboxId: string) => Promise.resolve(open(sandboxId)),
    async kill(sandboxId: string) {
      world.ended.push(sandboxId);
      world.machines = world.machines.filter((one) => one.sandboxId !== sandboxId);
      await end?.(sandboxId);
      return true;
    },
  };
  await mock.module("e2b", () => ({ Sandbox }));
  return world;
}
