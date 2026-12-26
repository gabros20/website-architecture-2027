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
  return SANDBOX === "vercel" ? onVercel(name) : onOwn(SANDBOX, SANDBOX_KEY!, name, patience);
}

/** Your own server, see deploy/sandbox. */
export function onOwn(url: string, key: string, name: string, patience = 30): Box {
  async function call(method: string, path: string, body?: BodyInit, until = Date.now() + patience * 1000) {
    const response = await fetch(new URL(path, url), {
      method,
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(90_000),
      ...(body !== undefined && { body }),
    });
    if (response.status === 503) {
      if (Date.now() > until) throw new Refused("All sandboxes are in use. Try again in a few minutes.");
      await sleep(500);
      return call(method, path, body, until);
    }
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
  const command = async (ref: string) => (await open()).getCommand(ref.replace(WIDE, ""));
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
