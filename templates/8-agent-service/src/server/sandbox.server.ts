import { setTimeout as sleep } from "node:timers/promises";
import type { NetworkPolicy, Sandbox } from "@vercel/sandbox";
import { env } from "./env.server.ts";
import { Refused } from "./outside.server.ts";
import { tarOf, type Entry } from "./tar.server.ts";

export interface Look {
  /** Nothing while it still runs. 124 when its time was over. */
  code?: number;
  /** What it printed. Of a long text only the beginning and the last 100,000 characters or so. */
  out: string;
}

/**
 * A computer for code that nobody has read: what a model wrote, or a project from elsewhere. It has a folder that
 * stays between commands, no secret of ours, and no way out. A command that was started with `open` reaches the
 * package registries and nothing else.
 */
export interface Box {
  /** Paths start in the folder. */
  write: (files: Entry[]) => Promise<void>;
  /** Unpacks an archive (tar) into the folder. */
  unpack: (tar: Uint8Array) => Promise<void>;
  read: (path: string) => Promise<Uint8Array | undefined>;
  /** Doesn't wait. It gives back what `look` wants to know. `isOurs` is for a command that no model wrote and that needs
   * no network: it leaves the network as it is for whatever still runs. */
  start: (command: string, how: How) => Promise<string>;
  look: (ref: string) => Promise<Look>;
  /** Ends a command, and maybe whatever else runs in the box. */
  kill: (ref: string) => Promise<void>;
  /** Asks the program that has its screen, see deploy/sandbox/desk.ts. `hosts` is what the computer may reach. Only a
   * runner of your own has one. */
  desk?: (path: string, how: { hosts: string; body?: unknown; signal?: AbortSignal }) => Promise<Response>;
  /** Deletes it with its folder. */
  remove: () => Promise<void>;
}

interface How {
  seconds: number;
  open?: boolean;
  isOurs?: boolean;
}

/** Without a place for it there is no sandbox. Code never runs on the server of the app instead. */
export const hasSandbox = () => !!env().SANDBOX;

/** The box with this name. It comes into being with the first thing that happens in it. When all of them are in use, it
 * waits so many seconds for a place. */
export function boxOf(name: string, patience?: number): Box {
  const { SANDBOX, SANDBOX_KEY } = env();
  if (!SANDBOX) throw new Refused("There is no sandbox here");
  if (SANDBOX === "vercel") return onVercel(name);
  if (SANDBOX === "e2b") return onE2b(name);
  return onOwn(SANDBOX, SANDBOX_KEY!, name, patience);
}

/** Your own server, see deploy/sandbox. */
export function onOwn(url: string, key: string, name: string, patience = 30): Box {
  interface More {
    headers?: Record<string, string>;
    signal?: AbortSignal;
  }
  async function call(
    method: string,
    path: string,
    body?: BodyInit,
    more: More = {},
    until = Date.now() + patience * 1000,
  ): Promise<Response> {
    const response = await fetch(new URL(path, url), {
      method,
      headers: { ...more.headers, Authorization: `Bearer ${key}` },
      signal: more.signal ?? AbortSignal.timeout(90_000),
      ...(body !== undefined && { body }),
    });
    if (response.status === 503) {
      if (Date.now() > until) throw new Refused("All sandboxes are in use. Try again in a few minutes.");
      await sleep(500);
      return call(method, path, body, more, until);
    }
    if (response.status === 501) throw new Refused(await response.text());
    if (!response.ok && response.status !== 404)
      throw new Error(`Sandbox: ${response.status} ${await response.text()}`);
    return response;
  }
  const unpack = async (tar: Uint8Array) => {
    await call("PUT", `/files/${name}`, tar as BodyInit);
  };
  return {
    unpack,
    write: (files) => unpack(tarOf(files)),
    async read(path) {
      const response = await call("GET", `/files/${name}?path=${encodeURIComponent(path)}`);
      return response.ok ? response.bytes() : undefined;
    },
    async start(command, how) {
      const response = await call("POST", `/run/${name}`, JSON.stringify({ command, ...how }));
      return ((await response.json()) as { ref: string }).ref;
    },
    async look(ref) {
      const response = await call("GET", `/run/${name}/${ref}`);
      return response.ok ? ((await response.json()) as Look) : { code: 137, out: "The sandbox was started again." };
    },
    async kill(ref) {
      await call("DELETE", `/run/${name}/${ref}`);
    },
    desk: (path, { hosts, body, signal }) =>
      call(body ? "POST" : "GET", `/desk/${name}/${path}`, body ? JSON.stringify(body) : undefined, {
        headers: { "X-Hosts": hosts },
        ...(signal && { signal }),
      }),
    async remove() {
      await call("DELETE", `/box/${name}`);
    },
  };
}

const REGISTRIES = ["registry.npmjs.org", "registry.yarnpkg.com", "pypi.org", "files.pythonhosted.org"];
const DAY = 24 * 60 * 60_000;
/** In front of the number of a command that got the network, so whoever sees it end closes it again. */
const WIDE = "open.";

const load = async () => (await import("@vercel/sandbox")).Sandbox;

/** The beginning and the end of what a command printed, without ever holding all of it. */
async function printed(logs: AsyncIterable<{ data: string }>) {
  let out = "";
  for await (const { data } of logs) {
    out += data;
    if (out.length > 200_000) out = `${out.slice(0, 5_000)}\n[Left out here.]\n${out.slice(-90_000)}`;
  }
  return out;
}

/** Vercel Sandbox. On Vercel it signs in by itself, elsewhere it wants VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID.
 * SANDBOX_IMAGE is an image of your own in Vercel's registry, such as the one with a browser. */
export function onVercel(name: string): Box {
  const {
    VERCEL_TOKEN: token,
    VERCEL_TEAM_ID: teamId,
    VERCEL_PROJECT_ID: projectId,
    SANDBOX_IMAGE: image,
  } = process.env;
  const who = token && teamId && projectId ? { token, teamId, projectId } : {};
  const closed: NetworkPolicy = "deny-all";
  let policy: NetworkPolicy | undefined;
  let made: Promise<Sandbox> | undefined;
  const open = () =>
    (made ??= load().then((Sandbox) =>
      Sandbox.getOrCreate({
        ...who,
        ...(image && { image }),
        name,
        networkPolicy: closed,
        timeout: 40 * 60_000,
        resources: { vcpus: 2 },
        snapshotExpiration: 7 * DAY,
      }),
    ));
  const command = async (ref: string) => (await open()).getCommand(idOf(ref));
  /** Something that a command with the network leaves running has no way out after it. */
  async function shut(ref: string) {
    if (ref.startsWith(WIDE)) await (await open()).update({ networkPolicy: (policy = closed) });
  }
  const box: Box = {
    write: async (files) =>
      (await open()).writeFiles(files.map((file) => ({ ...file, content: Buffer.from(file.content) }))),
    async unpack(tar) {
      await box.write([{ path: ".in.tar", content: tar }]);
      const { exitCode } = await (await open()).runCommand("sh", ["-c", "tar xf .in.tar && rm .in.tar"]);
      if (exitCode) throw new Error("Sandbox: could not unpack");
    },
    read: async (path) => (await (await open()).readFileToBuffer({ path })) ?? undefined,
    async start(line, { seconds, open: wide = false, isOurs = false }) {
      const sandbox = await open();
      const wanted: NetworkPolicy = wide ? { allow: REGISTRIES } : closed;
      if (!isOurs && policy !== wanted) await sandbox.update({ networkPolicy: (policy = wanted) });
      const args = ["-k", "5", `${seconds}`, "bash", "-c", line];
      const { cmdId } = await sandbox.runCommand({
        cmd: "timeout",
        args,
        detached: true,
        env: { CI: "1", NO_COLOR: "1" },
      });
      return wide ? WIDE + cmdId : cmdId;
    },
    async look(ref) {
      const { exitCode, ...rest } = await command(ref).then(async (one) => ({
        exitCode: one.exitCode,
        out: one.exitCode === null ? "" : await printed(one.logs()),
      }));
      if (exitCode !== null) await shut(ref);
      return { ...(exitCode !== null && { code: exitCode }), ...rest };
    },
    async kill(ref) {
      await (await command(ref)).kill("SIGKILL");
      await shut(ref);
    },
    async remove() {
      const Sandbox = await load();
      const known = await Sandbox.get({ ...who, name }).catch((error: { response?: Response }) => {
        if (error.response?.status !== 404) throw error;
      });
      await known?.delete();
    },
  };
  return box;
}

/** So long a box on E2B runs after the last thing that we did in it, longer than any command may take. Then it rests
 * with its files and costs almost nothing. */
const AWAKE = 12 * 60_000;
const NOWHERE = { denyOut: ["0.0.0.0/0"] };
/** Without a list of name servers E2B opens one, and words can leave in the names that somebody asks it for. */
const REGISTRIES_ONLY = { allowOut: REGISTRIES, denyOut: ["0.0.0.0/0"], dnsServers: [] };
/** So the names stand in a file, before the first command that gets the network. The address says nothing, because E2B goes by the name in the request. */
const NAMES = `cd /etc; grep -q attempts:1 resolv.conf && exit 0
printf '1.1.1.1 %s\\n' ${REGISTRIES.join(" ")} >> hosts; echo 'options timeout:1 attempts:1' > resolv.conf`;

/** Each command has a folder, because E2B forgets how it ended after half a minute. */
const folder = (ref: string) => `~/.box/${ref}`;
/** `setsid` gives it a session of its own, so everything it starts can be ended with it. */
const starting = (ref: string, seconds: number) => `mkdir -p ${folder(ref)} ~/work && cd ~/work && {
  setsid sh -c 'env -u LINE timeout -k 5 ${seconds} bash -c "$1" > "$0/out" 2>&1; echo $? > "$0/end"; mv "$0/end" "$0/code"' \
    ${folder(ref)} "$LINE" < /dev/null > /dev/null 2>&1 & echo $! > ${folder(ref)}/session; }`;
const looking = (
  ref: string,
) => `cd ${folder(ref)} 2> /dev/null || { echo 137; echo "The sandbox was started again."; exit; }
[ -f code ] || exit 0
cat code
if [ "$(wc -c < out)" -gt 200000 ]; then head -c 5000 out; printf '\n[Left out here.]\n'; tail -c 90000 out; else cat out; fi`;
const ending = (ref: string) =>
  `cd ${folder(ref)} && { pkill -9 -s "$(cat session)"; [ -f code ] || echo 137 > code; }`;

const client = async () => (await import("e2b")).Sandbox;
type Machines = Awaited<ReturnType<typeof client>>;
const idOf = (ref: string) => ref.replace(WIDE, "");

/** E2B: its cloud, or the same on a server of yours. The client reads E2B_API_KEY and, for your own, E2B_API_URL and
 * E2B_SANDBOX_URL. SANDBOX_IMAGE is a template of your own. */
export function onE2b(name: string): Box {
  const { SANDBOX_IMAGE: template } = process.env;
  const who = { box: name };
  let made: Promise<InstanceType<Machines>> | undefined;

  const oldest = async (Sandbox: Machines) => {
    const [one] = await Sandbox.list({ query: { metadata: who }, order: "asc", limit: 1 }).nextItems();
    return one?.sandboxId;
  };
  async function find() {
    const Sandbox = await client();
    const known = await oldest(Sandbox);
    if (known) return Sandbox.connect(known, { timeoutMs: AWAKE });
    const mine = await Sandbox.create({
      ...(template && { template }),
      metadata: who,
      timeoutMs: AWAKE,
      allowInternetAccess: false,
      network: { allowPublicTraffic: false },
      lifecycle: { onTimeout: "pause", autoResume: true, pausedRetentionMs: 7 * DAY },
    });
    // E2B lets two have the same name. When two servers were as fast as each other, both take the older one.
    const first = await oldest(Sandbox);
    if (first && first !== mine.sandboxId) {
      await mine.kill();
      return Sandbox.connect(first, { timeoutMs: AWAKE });
    }
    // Or a program that asks for a name waits half a minute for an answer that never comes.
    await mine.commands.run(NAMES, { user: "root" });
    return mine;
  }
  const open = () =>
    (made ??= find().catch((error: unknown) => {
      made = undefined;
      throw error;
    }));
  const own = async (script: string) => (await (await open()).commands.run(script)).stdout;
  async function shut(ref: string) {
    if (ref.startsWith(WIDE)) await (await open()).updateNetwork(NOWHERE);
  }

  const box: Box = {
    write: (files) => box.unpack(tarOf(files)),
    async unpack(tar) {
      const file = `.in-${crypto.randomUUID()}`;
      await (await open()).files.write(file, new Blob([tar as BlobPart]));
      await own(`mkdir -p ~/work && tar xf ~/${file} -C ~/work && rm ~/${file}`);
    },
    async read(path) {
      const { files } = await open();
      if (!(await files.exists(`work/${path}`))) return undefined;
      return files.read(`work/${path}`, { format: "bytes" });
    },
    async start(line, { seconds, open: wide = false, isOurs = false }) {
      const machine = await open();
      await machine.setTimeout(Math.max(AWAKE, (seconds + 120) * 1000));
      if (wide) await machine.commands.run(NAMES, { user: "root" });
      if (!isOurs) await machine.updateNetwork(wide ? REGISTRIES_ONLY : NOWHERE);
      const ref = crypto.randomUUID();
      await machine.commands.run(starting(ref, seconds), { envs: { LINE: line, CI: "1", NO_COLOR: "1" } });
      return wide ? WIDE + ref : ref;
    },
    async look(ref) {
      const told = await own(looking(idOf(ref)));
      if (!told) return { out: "" };
      await shut(ref);
      const at = told.indexOf("\n");
      return { code: Number(told.slice(0, at)), out: told.slice(at + 1) };
    },
    async kill(ref) {
      await own(`${ending(idOf(ref))}; true`);
      await shut(ref);
    },
    async remove() {
      const Sandbox = await client();
      const all = Sandbox.list({ query: { metadata: who } });
      while (all.hasNext) await Promise.all((await all.nextItems()).map((one) => Sandbox.kill(one.sandboxId)));
    },
  };
  return box;
}
