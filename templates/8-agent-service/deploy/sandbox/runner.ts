/**
 * Sandboxes on your own server. A box is a folder that stays (a volume) and a container that comes and goes. It has no
 * way out: its network leads only to this program, which lets a command through to the hosts in SANDBOX_HOSTS when it
 * was started with `open`. A box with a screen reaches the hosts that its agent was given, all the time.
 *
 * The containers run in gVisor, so code in them talks to a kernel of its own. Plain Docker shares yours, and one hole
 * in it is enough. That's why this refuses to start without gVisor, unless SANDBOX_RUNTIME names another one.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, connect, createServer, isIPv6, type Socket } from "node:net";
import { hostname } from "node:os";

const {
  SANDBOX_KEY = "",
  SANDBOX_RUNTIME = "runsc",
  SANDBOX_IMAGE = "ai-agents-box",
  SANDBOX_HOSTS = "registry.npmjs.org,registry.yarnpkg.com,pypi.org,files.pythonhosted.org",
  SANDBOX_MOST = "10",
  SANDBOX_MEMORY = "4",
  SANDBOX_IDLE_MINUTES = "10",
  SANDBOX_KEEP_DAYS = "7",
} = process.env;
const MINUTE = 60_000;
/** Gigabytes a box may fill. It is looked at once a minute. */
const DISK = 5;
const PROGRAMS = 1_000;
const [API, PROXY, DESK] = [8080, 8081, 7070];
/** So many minutes a box with a screen may rest. A person who has to say yes may be at lunch, and its windows close with it. */
const DESK_IDLE = 120;
const hosts = new Set(SANDBOX_HOSTS.split(",").map((host) => host.trim()));

async function docker(method: string, path: string, body?: unknown) {
  const response = await fetch(`http://docker${path}`, {
    method,
    unix: "/var/run/docker.sock",
    ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  } as RequestInit);
  if (!response.ok && response.status !== 304) {
    const reason = await response.text();
    throw Object.assign(new Error(`${method} ${path}: ${response.status} ${reason}`), { status: response.status });
  }
  return response;
}
const get = async <T>(path: string) => (await docker("GET", path)).json() as Promise<T>;
const gone = (error: { status?: number }) => {
  if (error.status !== 404) throw error;
};

interface Box {
  id: string;
  ip: string;
  /** Where the box finds this program. */
  home: string;
  /** So many commands of it run right now that may go out. */
  open: number;
  /** Its connections to the outside. They end with the last of these commands. */
  ways: Set<Socket>;
  used: number;
  /** Its screen, when it has one: the hosts it may reach, and whether it is ready. */
  desk?: { hosts: string; ready: Promise<unknown> };
}
interface Command {
  box: string;
  out: string;
  code?: number;
  /** A program of it was ended because there was no memory left. */
  short?: boolean;
}
const boxes = new Map<string, Promise<Box>>();
const commands = new Map<string, Command>();
/** Files on their way in or out, each for one request. */
const passing = new Map<string, { bytes?: Uint8Array<ArrayBuffer>; got?: (bytes: Uint8Array) => void }>();
/** When a folder was used last. In a file, because a folder outlives this program. */
const USED = "/state/used.json";
const used: Record<string, number> = (await Bun.file(USED)
  .json()
  .catch(() => ({}))) as Record<string, number>;

/** Requests for a box that are not answered yet. */
const asked = new Map<string, number>();
const isBusy = (name: string) =>
  !!asked.get(name) || [...commands.values()].some((command) => command.box === name && command.code === undefined);

const me = (await get<{ Id: string }>(`/containers/${hostname()}/json`)).Id;

/** The running container of a box. Whoever asks at the same moment gets the same one. */
function open(name: string) {
  const known = boxes.get(name);
  if (known) return known;
  if (boxes.size >= Number(SANDBOX_MOST)) {
    // Whoever waits for a model needs no container. The one that rested longest makes room, and its folder stays.
    const [idle] = [...boxes.keys()].filter((one) => !isBusy(one)).sort((a, b) => (used[a] ?? 0) - (used[b] ?? 0));
    if (!idle) throw new Response("All sandboxes are in use", { status: 503 });
    close(idle).catch(console.error);
  }
  const made = create(name);
  boxes.set(name, made);
  made.catch(() => boxes.delete(name));
  return made;
}

async function create(name: string): Promise<Box> {
  await closing.get(name)?.catch(() => {});
  await clear(name);
  // One network for each box, or they could reach each other.
  await docker("POST", "/networks/create", { Name: name, Internal: true, Labels: { box: name } });
  await docker("POST", `/networks/${name}/connect`, { Container: me });
  await docker("POST", "/volumes/create", { Name: name, Labels: { box: name } });
  const { Id: id } = (await (
    await docker("POST", `/containers/create?name=${name}`, {
      Image: SANDBOX_IMAGE,
      Cmd: ["sleep", "infinity"],
      WorkingDir: "/box",
      Labels: { box: name },
      HostConfig: {
        Runtime: SANDBOX_RUNTIME,
        NetworkMode: name,
        Binds: [`${name}:/box`],
        ReadonlyRootfs: true,
        // Without `exec` no program starts there, and many installers want that.
        Tmpfs: { "/tmp": "size=512m,exec" },
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges"],
        Memory: Number(SANDBOX_MEMORY) * 1024 ** 3,
        MemorySwap: Number(SANDBOX_MEMORY) * 1024 ** 3,
        NanoCpus: 2e9,
        PidsLimit: PROGRAMS,
        Init: true,
        LogConfig: { Type: "none" },
      },
    })
  ).json()) as { Id: string };
  await docker("POST", `/containers/${id}/start`);
  const { Containers: all } = await get<{ Containers: Record<string, { IPv4Address: string }> }>(`/networks/${name}`);
  const address = (one: string) => all[one]!.IPv4Address.split("/")[0]!;
  return { id, ip: address(id), home: address(me), open: 0, ways: new Set(), used: Date.now() };
}

/** Takes the container and its network away. The folder stays. */
async function clear(name: string) {
  await docker("DELETE", `/containers/${name}?force=1`).catch(gone);
  await docker("POST", `/networks/${name}/disconnect`, { Container: me, Force: true }).catch(() => {});
  await docker("DELETE", `/networks/${name}`).catch(gone);
}

/** One after the other for each box: Docker refuses to remove what is being removed. */
const closing = new Map<string, Promise<void>>();
function close(name: string, forever = false) {
  boxes.delete(name);
  const before = closing.get(name) ?? Promise.resolve();
  const now = before.catch(() => {}).then(() => drop(name, forever));
  closing.set(name, now);
  return now.finally(() => closing.get(name) === now && closing.delete(name));
}

async function drop(name: string, forever: boolean) {
  for (const command of commands.values()) if (command.box === name) command.code ??= 137;
  await clear(name);
  if (!forever) return;
  await docker("DELETE", `/volumes/${name}?force=1`).catch(gone);
  delete used[name];
}

/** Starts a command and gives back its number. What it prints and how it ends comes into `commands`. */
async function start(box: Box, name: string, command: string[], seconds: number) {
  const proxy = `http://${box.home}:${PROXY}`;
  const { Id: id } = (await (
    await docker("POST", `/containers/${box.id}/exec`, {
      AttachStdout: true,
      AttachStderr: true,
      WorkingDir: "/box/work",
      Env: [
        `HTTPS_PROXY=${proxy}`,
        `https_proxy=${proxy}`,
        `NPM_CONFIG_HTTPS_PROXY=${proxy}`,
        "HOME=/box/home",
        "CI=1",
        "NO_COLOR=1",
      ],
      Cmd: ["timeout", "-k", "5", `${seconds}`, ...command],
    })
  ).json()) as { Id: string };
  const running: Command = { box: name, out: "" };
  commands.set(id, running);
  const { body } = await docker("POST", `/exec/${id}/start`, { Detach: false, Tty: false });
  const ends = (async () => {
    await listen(body!, (text) => (running.out = kept(running.out + text)));
    const { ExitCode } = await get<{ ExitCode: number | null }>(`/exec/${id}/json`);
    // Docker tells a moment later than it happens.
    if (ExitCode && !running.short) await Bun.sleep(200);
    if (running.short) running.out += NO_MEMORY;
    // So many programs in there that not one more can start. The folder stays, the rest begins anew.
    if (ExitCode && (await isFull(box))) {
      running.out =
        "The sandbox was full of running programs. They are gone now, the files are still there. Try again.";
      await close(name);
    }
    running.code ??= ExitCode ?? 137;
  })()
    // The container is gone, or Docker is.
    .catch(() => (running.code ??= 137))
    .finally(() => {
      box.used = Date.now();
      setTimeout(() => commands.delete(id), 60 * MINUTE);
    });
  return { id, running, ends };
}

/** In there a program only sees that it was killed, and `free` shows the memory of the whole server. Without this line
 * whoever started it looks for a mistake that isn't there. */
const NO_MEMORY = `\n[The sandbox ran out of memory and ended programs. It has ${SANDBOX_MEMORY} GB. Do less at the same time.]`;
async function hearOfMemory() {
  const filters = encodeURIComponent('{"type":["container"],"event":["oom"],"label":["box"]}');
  const { body } = await docker("GET", `/events?filters=${filters}`);
  const text = new TextDecoder();
  let rest = "";
  for await (const chunk of body!) {
    const lines = (rest + text.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const { Actor } = JSON.parse(line) as { Actor: { Attributes: { box?: string } } };
      for (const one of commands.values())
        if (one.box === Actor.Attributes.box && one.code === undefined) one.short = true;
    }
  }
}
const keepHearing = (): Promise<unknown> =>
  hearOfMemory()
    .catch(console.error)
    .then(() => Bun.sleep(1_000))
    .then(keepHearing);

async function isFull({ id }: Box) {
  const { pids_stats: programs } = await get<{ pids_stats: { current?: number } }>(
    `/containers/${id}/stats?stream=false&one-shot=true`,
  );
  return (programs.current ?? 0) > PROGRAMS * 0.9;
}

/** The beginning and the end of what a command printed. */
const kept = (out: string) =>
  out.length <= 200_000 ? out : `${out.slice(0, 5_000)}\n[Left out here.]\n${out.slice(-90_000)}`;

/** Docker sends what a command prints in pieces, each with its kind and its length in front. */
async function listen(body: ReadableStream<Uint8Array>, heard: (text: string) => void) {
  const text = new TextDecoder();
  let rest = Buffer.alloc(0);
  for await (const chunk of body) {
    rest = Buffer.concat([rest, chunk]);
    while (rest.length >= 8 && rest.length >= 8 + rest.readUInt32BE(4)) {
      const end = 8 + rest.readUInt32BE(4);
      heard(text.decode(rest.subarray(8, end), { stream: true }));
      rest = rest.subarray(end);
    }
  }
}

/** Runs something of ours in a box, and says whether it worked. */
async function quick(name: string, box: Box, command: string[]) {
  const { running, ends } = await start(box, name, command, 60);
  await ends;
  return running.code === 0;
}

// ---- The screen ----
const deskAt = (box: Box, path: string, init?: RequestInit) =>
  // Whatever runs in there could answer here too. So nobody follows it to another address.
  fetch(`http://${box.ip}:${DESK}/${path}`, { ...init, redirect: "manual", signal: AbortSignal.timeout(110_000) });

/** Starts the screen, or takes the one that is there. */
function deskOf(box: Box, given: string) {
  if (box.desk) {
    box.desk.hosts = given;
    return box.desk.ready;
  }
  const ready = (async () => {
    const { Id } = (await (
      await docker("POST", `/containers/${box.id}/exec`, {
        WorkingDir: "/box/work",
        Env: ["HOME=/box/home", `PROXY=http://${box.home}:${PROXY}`, `https_proxy=http://${box.home}:${PROXY}`],
        // What goes wrong stands in a file in there. Nobody else would ever see it.
        Cmd: ["sh", "-c", "exec bun /usr/local/lib/desk.ts > /tmp/desk.log 2>&1"],
      })
    ).json()) as { Id: string };
    await docker("POST", `/exec/${Id}/start`, { Detach: true });
    for (let i = 0; i < 300; i++) {
      if ((await deskAt(box, "health").catch(() => undefined))?.ok) return;
      const { Running } = await get<{ Running: boolean }>(`/exec/${Id}/json`);
      if (!Running) break;
      await Bun.sleep(50);
    }
    throw new Response("This sandbox has no screen. Build it with SANDBOX_KIND=desk", { status: 501 });
  })();
  box.desk = { hosts: given, ready };
  ready.catch(() => delete box.desk);
  return ready;
}

async function askDesk(request: Request, box: Box, path: string) {
  const { search } = new URL(request.url);
  const body = request.method === "POST" ? await request.bytes() : undefined;
  const send = async () => {
    await deskOf(box, request.headers.get("x-hosts") ?? "");
    return deskAt(box, path + search, { method: request.method, ...(body && { body: body as BodyInit }) });
  };
  // Its program ended, and a new one can't know what was open. Nothing was done yet when nobody took the call.
  const told = await send().catch((error: unknown) => {
    if ((error as { code?: string }).code !== "ConnectionRefused") throw error;
    delete box.desk;
    return send();
  });
  const headers = new Headers();
  for (const name of ["content-type", "x-version", "x-held"]) headers.set(name, told.headers.get(name) ?? "");
  return new Response(told.body, { status: told.status, headers });
}

/** Addresses inside: of this server, of its network, and where a cloud keeps its keys. */
const inside = new BlockList();
for (const range of "0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.168.0.0/16 198.18.0.0/15 224.0.0.0/3".split(
  " ",
)) {
  const [net, size] = range.split("/") as [string, string];
  inside.addSubnet(net, Number(size), "ipv4");
}
/** Only what is public has an address that begins with 2 or 3. Those of the second line lead to version 4 again. */
const outside6 = new BlockList();
outside6.addSubnet("2000::", 3, "ipv6");
for (const [net, size] of [
  ["2002::", 16],
  ["2001::", 32],
] as const)
  inside.addSubnet(net, size, "ipv6");
const isPublic = ({ address }: { address: string }) =>
  isIPv6(address) ? outside6.check(address, "ipv6") && !inside.check(address, "ipv6") : !inside.check(address, "ipv4");
/** The address to go to, or nothing when one of them is inside. The name is looked up only once, so it can't lead somewhere else a moment later. */
async function publicAddress(host: string) {
  const all = await lookup(host, { all: true }).catch(() => []);
  return all.every(isPublic) ? all[0]?.address : undefined;
}
/** "example.com", "*.example.com" for everything below it, or "*". */
const isIn = (list: string, host: string) =>
  list.split(",").some((one) => one === "*" || one === host || (one.startsWith("*.") && host.endsWith(one.slice(1))));

const NAME = /^[a-z][a-z0-9-]{2,80}$/;
const hash = (text: string) => createHash("sha256").update(text).digest();

async function answer(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const [, what = "", name = "", id = ""] = pathname.split("/");
  if (what === "health") return new Response("ok");
  if (what === "pass") return pass(request, name);
  if (!timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${SANDBOX_KEY}`)))
    return new Response(null, { status: 401 });
  if (!NAME.test(name)) return new Response("Wrong name", { status: 400 });
  const wish = { what, name, id, path: searchParams.get("path") ?? "" };
  if (what === "desk" && id === "picture") return watch(request, name);
  used[name] = Date.now();
  asked.set(name, (asked.get(name) ?? 0) + 1);
  try {
    return await act(request, wish);
  } finally {
    const left = asked.get(name)! - 1;
    if (left) asked.set(name, left);
    else asked.delete(name);
  }
}

/** Whoever only watches starts nothing, and keeps nothing awake. */
async function watch(request: Request, name: string) {
  const box = await boxes.get(name)?.catch(() => undefined);
  const nothing = new Response(null, { status: 404 });
  // It may go away while somebody waits for its next picture.
  return box?.desk ? askDesk(request, box, "picture").catch(() => nothing) : nothing;
}

interface Wish {
  what: string;
  name: string;
  id: string;
  path: string;
}
async function act(request: Request, { what, name, id, path }: Wish): Promise<Response> {
  if (what === "box" && request.method === "DELETE") {
    await close(name, true);
    return Response.json({});
  }
  if (what === "run" && id) {
    const command = commands.get(id);
    if (command?.box !== name) return new Response("No such command", { status: 404 });
    // Everything in the box ends with it. The folder stays.
    if (request.method === "DELETE") await close(name);
    return Response.json({ code: command.code, out: command.out });
  }
  let box = await open(name);
  // It ended by itself: out of memory, or a command that ended everything.
  if (
    !(await get<{ State: { Running: boolean } }>(`/containers/${box.id}/json`).catch(() => undefined))?.State.Running
  ) {
    await close(name);
    box = await open(name);
  }
  box.used = Date.now();
  if (what === "desk") return askDesk(request, box, id);
  if (what === "run") {
    const wanted = (await request.json()) as { command: string; seconds: number; open?: boolean };
    // Something that it leaves running has no way out after it.
    const shut = () => {
      if (!wanted.open || --box.open) return;
      for (const way of box.ways) way.destroy();
    };
    if (wanted.open) box.open++;
    const started = start(box, name, ["bash", "-c", wanted.command], wanted.seconds);
    void started.then(({ ends }) => ends).then(shut, shut);
    const { id: ref } = await started;
    return Response.json({ ref });
  }
  if (what === "files") {
    const token = crypto.randomUUID();
    const url = `http://${box.home}:${API}/pass/${token}`;
    try {
      if (request.method === "PUT") {
        // A tar archive, unpacked in the folder.
        passing.set(token, { bytes: await request.bytes() });
        const done = await quick(name, box, ["sh", "-c", 'curl -sf --noproxy "*" "$0" | tar xf - -C /box/work', url]);
        return done ? Response.json({}) : new Response("Could not write", { status: 422 });
      }
      let bytes: Uint8Array | undefined;
      passing.set(token, { got: (all) => (bytes = all) });
      const done = await quick(name, box, ["curl", "-sfg", "--noproxy", "*", "-T", path, url]);
      return done && bytes ? new Response(bytes as BodyInit) : new Response("No such file", { status: 404 });
    } finally {
      passing.delete(token);
    }
  }
  return new Response(null, { status: 404 });
}

/** The other end of a file on its way: the box fetches it here or leaves it here. */
async function pass(request: Request, token: string) {
  const one = passing.get(token);
  passing.delete(token);
  if (one?.bytes && request.method === "GET") return new Response(one.bytes);
  if (!one?.got || request.method !== "PUT") return new Response(null, { status: 404 });
  one.got(await request.bytes());
  return new Response("ok");
}

/** The only way out of a box: https to a listed host, and only while its command was started with `open`. */
const proxy = createServer((socket) => {
  socket.on("error", () => socket.destroy());
  socket.setTimeout(MINUTE, () => socket.destroy());
  const lead = async (first: Buffer | string) => {
    const [, host = "", port] = /^CONNECT ([^:\s]+):(\d+) HTTP/.exec(first.toString("latin1")) ?? [];
    const from = socket.remoteAddress?.replace("::ffff:", "");
    const all = await Promise.all([...boxes.values()].map((box) => box.catch(() => undefined)));
    const box = all.find((one) => one?.ip === from);
    const isListed = !!box?.open && hosts.has(host);
    const isGiven = !!box?.desk && isIn(box.desk.hosts, host.toLowerCase());
    // Your own list may name a registry in your network. What a computer was given may not lead there.
    const address = port !== "443" ? undefined : isListed ? host : isGiven ? await publicAddress(host) : undefined;
    if (!box || !address) {
      socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const there = connect(443, address, () => {
      socket.write("HTTP/1.1 200 OK\r\n\r\n");
      socket.pipe(there).pipe(socket);
    });
    there.on("error", () => socket.destroy());
    if (isListed && !isGiven) box.ways.add(there);
    socket.on("close", () => {
      there.destroy();
      box.ways.delete(there);
    });
  };
  socket.once("data", (first) => void lead(first));
});

/** Once a minute: containers that nobody uses, folders that nobody came back for, and boxes that filled the disk. */
async function tidy() {
  const now = Date.now();
  for (const [name, made] of boxes) {
    const box = await made.catch(() => undefined);
    if (box && !isBusy(name) && now - box.used > (box.desk ? DESK_IDLE : Number(SANDBOX_IDLE_MINUTES)) * MINUTE)
      await close(name);
  }
  const { Volumes: volumes } = await get<{
    Volumes: { Name: string; Labels: Record<string, string> | null; UsageData?: { Size: number } }[] | null;
  }>("/system/df?type=volume");
  for (const { Name: name, Labels, UsageData } of volumes ?? []) {
    if (!Labels?.box) continue;
    used[name] ??= now;
    const old = !boxes.has(name) && now - used[name] > Number(SANDBOX_KEEP_DAYS) * 24 * 60 * MINUTE;
    if (old || (UsageData?.Size ?? 0) > DISK * 1024 ** 3) await close(name, true);
  }
  await Bun.write(USED, JSON.stringify(used));
}

if (SANDBOX_KEY.length < 32) throw new Error("SANDBOX_KEY needs at least 32 characters: openssl rand -hex 32");
const { Runtimes } = await get<{ Runtimes: Record<string, unknown> }>("/info");
if (!Runtimes[SANDBOX_RUNTIME])
  throw new Error(`Docker here has no runtime "${SANDBOX_RUNTIME}". Install gVisor first, see SANDBOX.md.`);
// Containers of the program before this one. Their folders stay.
const left = await get<{ Labels: { box: string } }[]>(
  `/containers/json?all=1&filters=${encodeURIComponent('{"label":["box"]}')}`,
);
await Promise.all(left.map(({ Labels }) => clear(Labels.box)));

void keepHearing();
proxy.listen(PROXY, "0.0.0.0");
Bun.serve({
  port: API,
  idleTimeout: 120,
  maxRequestBodySize: 100 * 1024 ** 2,
  async fetch(request) {
    try {
      return await answer(request);
    } catch (error) {
      if (error instanceof Response) return error;
      console.error(error);
      return new Response("The sandbox failed", { status: 500 });
    }
  },
});
setInterval(() => void tidy().catch(console.error), MINUTE);
process.on("SIGTERM", () => process.exit(0));
if (/^(runc|crun|youki|io\.containerd\.runc)/.test(SANDBOX_RUNTIME))
  console.warn(
    `"${SANDBOX_RUNTIME}" gives no kernel of its own: one hole in this one, and the code in here has your server. Fine on your own machine, not for what other people or web pages had a say in.`,
  );
console.log(`Sandboxes in ${SANDBOX_RUNTIME}, at most ${SANDBOX_MOST} at once`);
