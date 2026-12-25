/**
 * Sandboxes on your own server. A box is a folder that stays (a volume) and a container that comes and goes. It has no
 * way out: its network leads only to this program, which lets a command through to the hosts in SANDBOX_HOSTS when it
 * was started with `open`.
 *
 * The containers run in gVisor, so code in them talks to a kernel of its own. Plain Docker shares yours, and one hole
 * in it is enough. That's why this refuses to start without gVisor.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { connect, createServer, type Socket } from "node:net";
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
const [API, PROXY] = [8080, 8081];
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
  used[name] = Date.now();
  asked.set(name, (asked.get(name) ?? 0) + 1);
  try {
    return await act(request, { what, name, id, path: searchParams.get("path") ?? "" });
  } finally {
    const left = asked.get(name)! - 1;
    if (left) asked.set(name, left);
    else asked.delete(name);
  }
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
    if (!box?.open || !hosts.has(host) || port !== "443") {
      socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const there = connect(443, host, () => {
      socket.write("HTTP/1.1 200 OK\r\n\r\n");
      socket.pipe(there).pipe(socket);
    });
    there.on("error", () => socket.destroy());
    box.ways.add(there);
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
    if (box && !isBusy(name) && now - box.used > Number(SANDBOX_IDLE_MINUTES) * MINUTE) await close(name);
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
console.log(`Sandboxes in ${SANDBOX_RUNTIME}, at most ${SANDBOX_MOST} at once`);
