// A real sandbox, attacked. `bun run images` starts one and gives its address. Elsewhere this is skipped.
import { afterAll, expect, test } from "bun:test";
import { onOwn, type Box } from "./sandbox.server.ts";

const { BOX_URL: url, BOX_KEY: key = "" } = process.env;
const real = test.skipIf(!url);
const made: Box[] = [];
function open() {
  const box = onOwn(url!, key, `test-${crypto.randomUUID()}`);
  made.push(box);
  return box;
}
afterAll(() => Promise.all(made.map((box) => box.remove())));

async function run(box: Box, command: string, how: { seconds?: number; open?: boolean } = {}) {
  const ref = await box.start(command, { seconds: 60, ...how });
  for (;;) {
    const look = await box.look(ref);
    if (look.code !== undefined) return look;
    await Bun.sleep(100);
  }
}

real("files go in and come out, and stay between commands", async () => {
  const box = open();
  const bytes = new Uint8Array(3_000_000).map((_, i) => (i * 7) % 256);
  await box.write([
    { path: "src/a.ts", content: "console.log(6 * 7)" },
    { path: "big", content: bytes },
  ]);
  expect(await run(box, "bun src/a.ts && node --version && python3 --version && git --version")).toMatchObject({
    code: 0,
    out: expect.stringContaining("42\n") as string,
  });
  expect(Buffer.from((await box.read("big"))!).equals(Buffer.from(bytes))).toBe(true);
  expect(await box.read("nothing")).toBeUndefined();
  expect(await run(box, "echo oh >&2; exit 3")).toEqual({ code: 3, out: "oh\n" });
});

real("a command that takes too long ends, and one can be stopped", async () => {
  const box = open();
  expect((await run(box, "sleep 30", { seconds: 1 })).code).toBe(124);
  await box.write([{ path: "kept", content: "yes" }]);
  const ref = await box.start("sleep 30", { seconds: 60 });
  await box.kill(ref);
  expect((await box.look(ref)).code).toBe(137);
  expect((await run(box, "cat kept")).out).toBe("yes");
});

const reach = (address: string) => `curl -s -m 5 -o /dev/null ${address} && echo OUT; true`;
const direct = (address: string) => `curl -s -m 5 --noproxy '*' -o /dev/null ${address} && echo OUT; true`;
real("there is no way out, except to the registries when it is open", async () => {
  const [box, other] = [open(), open()];
  await run(other, "true");
  for (const opened of [false, true]) {
    const tries = [
      reach("https://example.com"),
      reach("http://169.254.169.254/latest/meta-data/"),
      direct("https://1.1.1.1"),
      direct("https://registry.npmjs.org"),
      direct("http://host.docker.internal"),
      "nslookup example.com 1.1.1.1 | grep -A1 Name && echo OUT; true",
    ];
    for (const { out } of await Promise.all(tries.map((line) => run(box, line, { open: opened }))))
      expect(out).not.toContain("OUT");
  }
  expect((await run(box, reach("https://registry.npmjs.org/left-pad"))).out).toBe("");
  expect((await run(box, reach("https://registry.npmjs.org/left-pad"), { open: true })).out).toContain("OUT");
  expect((await run(box, "npm view left-pad version", { open: true })).out).toContain("1.3.0");
});

real("what a command leaves running has no way out after it, also when it holds on to the output", async () => {
  const box = open();
  const tries = `for i in $(seq 40); do curl -s -m 5 -o /dev/null https://registry.npmjs.org/left-pad && date +%s >> /box/work/out; sleep 0.5; done`;
  const { code } = await run(box, `setsid bash -c '${tries}' & sleep 3`, { open: true });
  expect(code).toBe(0);
  await Bun.sleep(3_000);
  const count = async () => Number((await run(box, "wc -l < /box/work/out")).out);
  const before = await count();
  expect(before).toBeGreaterThan(0);
  await Bun.sleep(5_000);
  expect((await run(box, "pgrep -f registry.npmjs.org | wc -l")).out.trim()).not.toBe("0");
  expect(await count()).toBe(before);
});

real("it can't write outside, become more than it is, or take the whole machine", async () => {
  const box = open();
  expect((await run(box, "touch /usr/bin/x")).code).not.toBe(0);
  expect((await run(box, "ls /var/run/docker.sock")).code).not.toBe(0);
  expect((await run(box, "mount -t tmpfs none /mnt")).code).not.toBe(0);
  expect((await run(box, "env")).out).not.toContain(key);
  // Ten times the memory it may have. The command dies, the box lives on.
  await run(box, "python3 -c 'x = bytearray(20 * 1024**3)'");
  await run(box, ":(){ :|:& };:", { seconds: 5 });
  const after = await run(box, "echo alive");
  // What it left running filled the box. Then it says so and begins anew.
  if (after.code !== 0) expect(after.out).toContain("Try again");
  await run(box, "kill -9 -1");
  expect((await run(box, "echo alive")).out).toBe("alive\n");
});

// The runner has ten places, unless SANDBOX_MOST says otherwise.
real("more boxes than there is room for take turns, and what one works on is never taken away", async () => {
  const all = Array.from({ length: 13 }, open);
  await Promise.all(all.map((box, i) => box.write([{ path: "mine", content: `${i}` }])));
  const ends = await Promise.all(all.map((box) => run(box, "sleep 2; cat mine")));
  expect(ends).toEqual(all.map((_, i) => ({ code: 0, out: `${i}` })));
});

real("the runner wants its key, and boxes don't know it", async () => {
  const none = await fetch(new URL("/run/test-x", url), { method: "POST", body: "{}" });
  expect(none.status).toBe(401);
  const box = open();
  const { out } = await run(
    box,
    'curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X DELETE ${HTTPS_PROXY%:*}:8080/box/test-x',
  );
  expect(out).toBe("401");
});

real("whoever runs out of memory hears why, also when only a program inside was ended", async () => {
  const box = open();
  const eat = `node -e 'const all = []; for (;;) all.push(Buffer.alloc(5e7, 1))'`;
  const { out } = await run(box, `${eat}; echo "it ended with $?"; exit 1`);
  expect(out).toContain("it ended with 137");
  expect(out).toContain("The sandbox ran out of memory");
  expect((await run(box, "echo fine")).out).toBe("fine\n");
});

real("a program can be started in /tmp too, as many installers do", async () => {
  const { out } = await run(open(), "cd /tmp && echo 'echo fine' > a && chmod +x a && ./a");
  expect(out).toBe("fine\n");
});
