// Speaks like the runner in deploy/sandbox, but runs every command right here, in a temporary folder. Nothing is locked
// in, so it is only for tests, which know what they run.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const BOX_KEY = "only-for-tests-only-for-tests-only-for-tests";

export function boxes(port = 0) {
  const folders = new Map<string, Promise<string>>();
  const commands = new Map<string, { out: string; code?: number; stop: () => void }>();
  /** What was started, for tests that count. */
  const started: { name: string; command: string; open: boolean }[] = [];
  const folderOf = (name: string) => {
    if (!folders.has(name)) folders.set(name, mkdtemp(join(tmpdir(), "box-")));
    return folders.get(name)!;
  };
  async function run(name: string, command: string, seconds: number) {
    const ref = crypto.randomUUID();
    const child = Bun.spawn(["bash", "-c", `exec 2>&1\n${command}`], {
      cwd: await folderOf(name),
      stdio: ["ignore", "pipe", "ignore"],
      timeout: seconds * 1000,
      env: { PATH: process.env.PATH!, HOME: tmpdir() },
    });
    const one: { out: string; code?: number; stop: () => void } = { out: "", stop: () => child.kill("SIGKILL") };
    commands.set(ref, one);
    void (async () => {
      const text = new TextDecoder();
      for await (const chunk of child.stdout) one.out += text.decode(chunk, { stream: true });
      one.code = await child.exited;
    })();
    return ref;
  }
  const server = Bun.serve({
    port,
    async fetch(request) {
      if (request.headers.get("authorization") !== `Bearer ${BOX_KEY}`) return new Response(null, { status: 401 });
      const { pathname, searchParams } = new URL(request.url);
      const [, what, name = "", id = ""] = pathname.split("/");
      if (what === "box") {
        const folder = folders.get(name);
        folders.delete(name);
        if (folder) await rm(await folder, { recursive: true, force: true });
        return Response.json({});
      }
      if (what === "files" && request.method === "PUT") {
        const tar = Bun.spawn(["tar", "xf", "-", "-C", await folderOf(name)], { stdin: await request.bytes() });
        return new Response(null, { status: (await tar.exited) ? 422 : 200 });
      }
      if (what === "files") {
        const file = Bun.file(join(await folderOf(name), searchParams.get("path")!));
        return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
      }
      if (id) {
        const one = commands.get(id);
        if (request.method === "DELETE") one?.stop();
        return one ? Response.json({ code: one.code, out: one.out }) : new Response(null, { status: 404 });
      }
      const wanted = (await request.json()) as { command: string; seconds: number; open?: boolean };
      started.push({ name, command: wanted.command, open: !!wanted.open });
      return Response.json({ ref: await run(name, wanted.command, wanted.seconds) });
    },
  });
  return {
    url: server.url.origin,
    running: () => [...commands.values()].filter((one) => one.code === undefined).length,
    folders,
    started,
    async stop() {
      await server.stop(true);
      for (const one of commands.values()) one.stop();
      await Promise.all(
        [...folders.values()].map(async (folder) => rm(await folder, { recursive: true, force: true })),
      );
    },
  };
}
