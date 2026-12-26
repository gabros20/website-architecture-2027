// Our half of the work with E2B in a real Linux: how commands start, are watched and end. A container stands in for its
// machine, so this says nothing about E2B's walls. `bun run images` starts it. Elsewhere this is skipped.
import { $ } from "bun";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { fakeE2b } from "./e2b.fake.ts";
import { onE2b, type Box } from "./sandbox.server.ts";

const { BOX_IMAGE: image } = process.env;
const real = test.skipIf(!image);
const names: string[] = [];
const root = "/home/user";

beforeAll(() =>
  fakeE2b({
    async make(id) {
      names.push(id);
      await $`docker run -d --init --network none --name ${id} --entrypoint sleep ${image} 600`.quiet();
      await $`docker exec ${id} sh -c "adduser -D -h ${root} user"`.quiet();
    },
    async run(id, script, { user = "user", envs = {} }) {
      const env = Object.entries({ HOME: root, ...envs }).flatMap(([name, value]) => ["-e", `${name}=${value}`]);
      const { exitCode, stdout, stderr } = await $`docker exec -u ${user} -w ${root} ${env} ${id} bash -c ${script}`
        .nothrow()
        .quiet();
      // As the client does it.
      if (exitCode) throw new Error(`exit status ${exitCode}: ${stderr.toString()}`);
      return stdout.toString();
    },
    async write(id, path, content) {
      await $`docker exec -i -u user -w ${root} ${id} sh -c ${`cat > ${path}`} < ${new Response(content as BodyInit)}`.quiet();
    },
    async read(id, path) {
      const { exitCode, stdout } = await $`docker exec -u user -w ${root} ${id} cat ${path}`.nothrow().quiet();
      return exitCode ? undefined : new Uint8Array(stdout);
    },
    async end(id) {
      await $`docker rm -f ${id}`.quiet();
    },
  }),
);
afterAll(async () => {
  if (names.length) await $`docker rm -f ${names}`.nothrow().quiet();
});

async function run(box: Box, command: string, seconds = 60, open = false) {
  const ref = await box.start(command, { seconds, open });
  for (;;) {
    const look = await box.look(ref);
    if (look.code !== undefined) return look;
    await Bun.sleep(50);
  }
}

real("files go in and come out, and a command says how it ended", async () => {
  const box = onE2b("files");
  const bytes = new Uint8Array(3_000_000).map((_, i) => (i * 7) % 256);
  await box.write([
    { path: "src/a.ts", content: "console.log(6 * 7)" },
    { path: "run it", content: "#!/bin/sh\necho it runs", mode: 0o755 },
    { path: "big", content: bytes },
  ]);
  expect(await run(box, "bun src/a.ts && './run it'")).toEqual({ code: 0, out: "42\nit runs\n" });
  expect(Buffer.from((await box.read("big"))!).equals(Buffer.from(bytes))).toBe(true);
  expect(await box.read("nothing")).toBeUndefined();
  expect(await run(box, `echo "it's" '$HOME' >&2; exit 3`)).toEqual({ code: 3, out: "it's $HOME\n" });
  // Another server, which knows only the name.
  expect(await run(onE2b("files"), "cat src/a.ts; echo $LINE")).toEqual({ code: 0, out: "console.log(6 * 7)\n" });
});

real("a command that takes too long ends, and a stopped one takes along what it started", async () => {
  const box = onE2b("ends");
  expect((await run(box, "sleep 30", 1)).code).toBe(124);
  const ref = await box.start("(sleep 1; echo late > late) & sleep 30", { seconds: 60 });
  await Bun.sleep(200);
  expect(await box.look(ref)).toEqual({ out: "" });
  await box.kill(ref);
  expect((await box.look(ref)).code).toBe(137);
  await Bun.sleep(1_200);
  expect(await box.read("late")).toBeUndefined();
  // What it left behind on purpose stays, such as a server for a page.
  await run(box, "sleep 20 > /dev/null 2>&1 & echo $! > pid");
  expect((await run(box, 'kill -0 "$(cat pid)" && echo there')).out).toBe("there\n");
  expect(await box.look("00000000-gone")).toEqual({ code: 137, out: "The sandbox was started again.\n" });
});

real("of a long text it brings the beginning and the end", async () => {
  const { code, out } = await run(onE2b("long"), "seq 1 100000");
  expect(code).toBe(0);
  expect(out.length).toBeLessThan(100_000);
  expect(out).toStartWith("1\n2\n");
  expect(out).toContain("[Left out here.]");
  expect(out).toEndWith("99999\n100000\n");
});

real("it knows the registries without asking a name server, and nobody else", async () => {
  const box = onE2b("names");
  await run(box, "true", 60, true);
  expect((await run(box, "getent hosts registry.npmjs.org")).out).toContain("1.1.1.1");
  expect((await run(box, "grep -c npmjs /etc/hosts")).out).toBe("1\n");
  const started = Date.now();
  expect((await run(box, "getent hosts example.com")).code).not.toBe(0);
  expect(Date.now() - started).toBeLessThan(3_000);
});
