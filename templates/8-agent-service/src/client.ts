// The client: this file, and the types in features/tasks/task.ts. It runs wherever there is `fetch`: Bun, Node, a
// browser, a phone. A key belongs on a server, never into a page.
import type { Hand } from "./features/computer/step.ts";
import type { Event, Part, Question, Status, Task } from "./features/tasks/task.ts";

export type { Event, Hand, Part, Question, Status, Task };

export interface AgentCard {
  name: string;
  about: string;
  version: string;
  dollars: number;
  /** None: code decides what is next, and no model. */
  steps: number;
  tools: { name: string; about: string; risk: string }[];
  /** For a flow that wants more than a text: the schema of the JSON that belongs into `text`. */
  input?: unknown;
  /** People can talk with it. */
  calls?: true;
}

/** The computer of an agent. `isHeld` means that a person is at it. */
export interface Screen {
  version: number;
  isHeld: boolean;
  /** A JPEG with 1280 × 800 dots. */
  picture: Blob;
}

/** The server said no. `code` is for programs, the message for people. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** A task ended without a result. */
export class Ended extends Error {
  constructor(readonly task: Task) {
    super(`The task ended early: ${task.state}`);
  }
}

export interface Options {
  /** In whose name: needs a key with the right "for". */
  person?: string;
  /** How long it keeps trying while the server is away, in seconds. */
  patience?: number;
  /** Seconds without a sign of life after which a stream counts as dead. The server gives one every five. */
  silence?: number;
  signal?: AbortSignal;
}

interface Words {
  /** The same id again is the same task, or the same message. Without one, every call is a new one. */
  id?: string;
  /** Who wrote the text, when it wasn't the person: "stranger" for a letter, a comment or a page that you pass on,
   * "model" for what an agent wrote. An agent believes the words of its person more than any others. */
  by?: "model" | "stranger";
}

interface Start extends Words {
  dollars?: number;
  group?: { name: string; dollars: number; hours?: number };
}

const rest = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
export const isOver = (state: Status) => state !== "working" && state !== "away" && state !== "waiting";

const at = (id: string, more = "") => `/v1/tasks/${id}${more}`;

export function connect(address: string, key: string, { person, patience = 60, silence = 20, signal }: Options = {}) {
  const base = address.replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${key}`, ...(person && { For: person }) };

  /** Sends a request until somebody answers. That is safe: everything that starts something has an id. */
  async function send(method: string, path: string, body?: unknown, stream = false): Promise<Response> {
    for (const until = Date.now() + patience * 1000, wait = { next: 0.2 }; ;) {
      const late = stream ? [] : [AbortSignal.timeout(30_000)];
      const answer = await fetch(base + path, {
        method,
        headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
        body: body === undefined ? null : JSON.stringify(body),
        signal: AbortSignal.any([...late, ...(signal ? [signal] : [])]),
      }).catch((error: unknown) => {
        if (signal?.aborted || Date.now() > until) throw error;
      });
      if (answer?.ok) return answer;
      if (answer && (answer.status < 500 || Date.now() > until)) {
        const { error } = (await answer.json().catch(() => ({}))) as { error?: { code: string; message: string } };
        throw new Refusal(answer.status, error?.code ?? "unknown", error?.message ?? answer.statusText);
      }
      await answer?.body?.cancel();
      // Not all at the same moment when a server comes back.
      await rest(wait.next * (0.5 + Math.random()));
      wait.next = Math.min(wait.next * 2, 5);
    }
  }
  const call = async <T>(method: string, path: string, body?: unknown) =>
    (await (await send(method, path, body)).json()) as T;

  const client = {
    agents: async () => (await call<{ agents: AgentCard[] }>("GET", "/v1/agents")).agents,
    /** Without a name when the door in front.ts chooses the agent. */
    start: (agent: string, text: string, { id = crypto.randomUUID(), ...more }: Start = {}) =>
      call<Task>("POST", "/v1/tasks", { id, ...(agent && { agent }), text, ...more }),
    task: (id: string) => call<Task>("GET", at(id)),
    tasks: async (which: { state?: Status; group?: string; parent?: string; before?: string } = {}) =>
      (await call<{ tasks: Task[] }>("GET", `/v1/tasks?${new URLSearchParams(which)}`)).tasks,
    tell: (task: string, text: string, { id = crypto.randomUUID(), by }: Words = {}) =>
      call<Task>("POST", at(task, "/messages"), { id, text, by }),
    answer: (id: string, question: string, yes: boolean) =>
      call<Task>("POST", at(id, "/answers"), { call: question, yes }),
    stop: (id: string) => call<Task>("POST", at(id, "/stop")),
    /** The next picture after `after`, or nothing while there is no computer. A version of 0 gives it at once. */
    async screen(id: string, after = 0): Promise<Screen | undefined> {
      const answer = await send("GET", at(id, `/screen?after=${after}`));
      if (answer.status === 204) return undefined;
      const { headers: about } = answer;
      return {
        version: Number(about.get("x-version")),
        isHeld: about.get("x-held") === "yes",
        picture: await answer.blob(),
      };
    },
    /** Does something at the computer, and takes it from the agent. `release` gives it back. */
    use: (id: string, steps: Hand[], release = false) => call("POST", at(id, "/screen"), { steps, release }),
    /** Takes the offer of a WebRTC connection and gives the answer to it. What is said in the call goes to this task. For
     * one that isn't there yet, `agent` says who is called. See watch/talk.ts for the rest in a browser. */
    call: (id: string, sdp: string, agent?: string) =>
      call<{ sdp: string; minutes: number }>("POST", at(id, "/call"), { sdp, ...(agent && { agent }) }),
    /** Ends the call. What the agent does goes on. */
    hangUp: (id: string) => call("DELETE", at(id, "/call")),
    remove: (id: string) => call<{ removed: string }>("DELETE", at(id)),

    /** Everything after an event, then what happens, until the task is over. A lost connection only makes a pause. */
    async *events(id: string, after = 0): AsyncGenerator<Event> {
      for (let seen = after; ;) {
        const answer = await send("GET", at(id, `/events?after=${seen}`), undefined, true);
        try {
          for await (const event of lines(answer, silence)) {
            seen = event.n;
            yield event;
            const end = event.parts.findLast((part) => part.type === "end");
            if (end?.type === "end" && isOver(end.status) && isOver((await client.task(id)).state)) return;
          }
        } catch (error) {
          if (signal?.aborted || error instanceof Refusal) throw error;
        }
        await rest(0.2);
      }
    },

    /** Starts a task and waits for its result. Also when it was started before, and by another process. */
    async run(agent: string, text: string, { onEvent, ...start }: Start & { onEvent?: (event: Event) => void } = {}) {
      const { id } = await client.start(agent, text, start);
      for await (const event of client.events(id)) onEvent?.(event);
      const task = await client.task(id);
      if (task.state !== "done") throw new Ended(task);
      return task.result ?? "";
    },
  };
  return client;
}

export type Client = ReturnType<typeof connect>;

/** A connection can be dead without anybody telling us: a laptop slept, or the network changed. */
async function* lines(answer: Response, silence: number): AsyncGenerator<Event> {
  const reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader();
  let left = "";
  try {
    for (;;) {
      let timer: ReturnType<typeof setTimeout>;
      const dead = new Promise<never>((_, no) => {
        timer = setTimeout(() => no(new Error("The connection is dead")), silence * 1000);
      });
      const { value, done } = await Promise.race([reader.read(), dead]).finally(() => clearTimeout(timer));
      if (done) return;
      const all = (left + value).split("\n\n");
      left = all.pop()!;
      for (const line of all) if (line.startsWith("data: ")) yield JSON.parse(line.slice(6)) as Event;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** The same words always give the same id. A program that names its steps this way can be started again after a crash:
 * what it began before is found, and nothing happens twice. */
export async function stepId(...names: string[]) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(names))),
  ).slice(0, 16);
  // Marked as version 8, the one for rules of our own.
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
