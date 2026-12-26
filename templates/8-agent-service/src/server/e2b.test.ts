import { expect, test } from "bun:test";
import { fakeE2b } from "./e2b.fake.ts";
import { onE2b } from "./sandbox.server.ts";

/** A machine that runs nothing and says that a command has ended. */
const run = (_: string, script: string) => Promise.resolve(script.includes("cat code") ? "0\nfine\n" : "");

test("a machine on E2B is closed from its first second, and rests when nobody uses it", async () => {
  const world = await fakeE2b({ run });
  await onE2b("one").start("bun test", { seconds: 60 });
  expect(world.machines[0]!.options).toMatchObject({
    allowInternetAccess: false,
    network: { allowPublicTraffic: false },
    lifecycle: { onTimeout: "pause" },
  });
});

test("two servers that are as fast as each other work in the same machine", async () => {
  const world = await fakeE2b({ run });
  await Promise.all([1, 2, 3].map(() => onE2b("one").start("true", { seconds: 60 })));
  expect(world.machines).toHaveLength(1);
  expect(world.ended).toHaveLength(2);
  await onE2b("two").start("true", { seconds: 60 });
  await onE2b("one").remove();
  expect(world.machines.map(({ box }) => box)).toEqual(["two"]);
});

test("a command with the network gets the registries and no name server, and whoever sees it end closes it", async () => {
  const world = await fakeE2b({ run });
  const ref = await onE2b("one").start("bun install", { seconds: 60, open: true });
  expect(world.networks.at(-1)).toMatchObject({ denyOut: ["0.0.0.0/0"], dnsServers: [] });
  // Another server looks. It knows nothing but the number.
  expect(await onE2b("one").look(ref)).toEqual({ code: 0, out: "fine\n" });
  expect(world.networks.at(-1)).toEqual({ denyOut: ["0.0.0.0/0"] });
  // Ours leaves it as it is, because something else may still need it.
  const before = world.networks.length;
  await onE2b("one").look(await onE2b("one").start("git status", { seconds: 60, isOurs: true }));
  expect(world.networks).toHaveLength(before);
});

test("a machine that couldn't be made is tried again with the next command", async () => {
  let isAway = true;
  await fakeE2b({ run, make: () => (isAway ? Promise.reject(new Error("No room")) : Promise.resolve()) });
  const box = onE2b("one");
  await expect(box.start("true", { seconds: 60 })).rejects.toThrow("No room");
  isAway = false;
  await box.start("true", { seconds: 60 });
});
