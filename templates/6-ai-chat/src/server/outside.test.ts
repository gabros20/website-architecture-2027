import { afterAll, expect, spyOn, test } from "bun:test";
import dns from "node:dns";
import { gzipSync } from "bun";
import { isPublic, outside } from "./outside.server.ts";

// Stands in for a server on the internet. INSIDE_HOSTS lets the tests reach it, and nothing else here.
const seen: Request[] = [];
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    seen.push(request);
    const { pathname } = new URL(request.url);
    if (pathname === "/moved") return Response.redirect("/page");
    if (pathname === "/secrets") return Response.redirect("http://169.254.169.254/latest/meta-data/");
    if (pathname === "/round") return Response.redirect("/round");
    if (pathname === "/packed")
      return new Response(gzipSync(Buffer.from("small")), { headers: { "content-encoding": "gzip" } });
    if (pathname === "/bomb")
      return new Response(gzipSync(Buffer.alloc(20_000_000)), { headers: { "content-encoding": "gzip" } });
    if (pathname === "/slow") await Bun.sleep(3000);
    return new Response(`${request.method} ${await request.text()}`, { headers: { "set-cookie": "a=b" } });
  },
});
const here = `http://localhost:${server.port}`;
process.env.INSIDE_HOSTS = "localhost,one.test";
afterAll(async () => {
  delete process.env.INSIDE_HOSTS;
  await server.stop(true);
});

test("knows which addresses are public", () => {
  for (const address of ["8.8.8.8", "104.20.23.154", "172.32.0.1", "2606:4700::1111"])
    expect([address, isPublic(address)]).toEqual([address, true]);
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "198.18.0.1",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "2001:0:1::",
    "localhost",
    "",
  ])
    expect([address, isPublic(address)]).toEqual([address, false]);
});

test("refuses everything that is not a public https address, however it is written", async () => {
  for (const address of [
    "http://example.com:8080/",
    "ftp://example.com/",
    "file:///etc/passwd",
    "https://example.com:8443/",
    "https://127.0.0.1/",
    "https://0x7f.1/",
    "https://2130706433/",
    "https://[::1]/",
    "http://10.0.0.1/",
    "https://[::ffff:127.0.0.1]/",
    "https://169.254.169.254/latest/",
    "https://me:secret@example.com/",
  ])
    await expect(outside(address)).rejects.toThrow();
  expect(seen).toHaveLength(0);
});

test("connects to the address it checked, and asks for it only once", async () => {
  // Exactly there: another program may hold the port of a server that listens everywhere, only for 127.0.0.1.
  using exact = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("that one") });
  // A name that no real server knows. A second question, by whoever opens the connection, would get no answer.
  const names = spyOn(dns, "lookup").mockImplementation(((name: string, _: unknown, done: (...a: unknown[]) => void) =>
    done(null, [{ address: name === "one.test" ? "127.0.0.1" : "10.0.0.1", family: 4 }])) as never);
  try {
    expect(await (await outside(`http://one.test:${exact.port}/`)).text()).toBe("that one");
    expect(names).toHaveBeenCalledTimes(1);
    await expect(outside("https://looks-public.test/")).rejects.toThrow("Not a public address");
  } finally {
    names.mockRestore();
  }
});

test("a redirect is refused unless it is allowed, and its target is checked like any other address", async () => {
  await expect(outside(`${here}/moved`)).rejects.toThrow("another address");
  expect(await (await outside(`${here}/moved`, { hops: 1 })).text()).toBe("GET ");
  await expect(outside(`${here}/secrets`, { hops: 5 })).rejects.toThrow("Not a public");
  await expect(outside(`${here}/round`, { hops: 3 })).rejects.toThrow("another address");
});

test("unpacks, but not without end", async () => {
  expect(await (await outside(`${here}/packed`)).text()).toBe("small");
  await expect(outside(`${here}/bomb`).then((r) => r.text())).rejects.toThrow("Too long");
});

test("sends what it is told and nothing else, and forgets cookies", async () => {
  const answer = await outside(here, { method: "POST", body: "smørbrød", headers: { "x-one": "1" } });
  expect(await answer.text()).toBe("POST smørbrød");
  expect(answer.headers.get("set-cookie")).toBeNull();
  const headers = Object.keys(Object.fromEntries(seen.at(-1)!.headers)).toSorted();
  expect(headers).toEqual(["accept-encoding", "connection", "content-length", "host", "user-agent", "x-one"]);
});

test("gives up when it is told to", async () => {
  await expect(outside(`${here}/slow`, { signal: AbortSignal.timeout(50) })).rejects.toThrow();
});
