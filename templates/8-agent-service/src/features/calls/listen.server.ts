import { and, eq, lte, sql } from "drizzle-orm";
import { stepId } from "../../client.ts";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { WRITER, type Line, type Used } from "../../server/line.server.ts";
import { models } from "../../server/models.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { begin, readTask, stop as stopTask, tell } from "../tasks/store.server.ts";
import { settle } from "../usage/store.server.ts";
import { holdFor, LONGEST, newsOf, type Call } from "./call.server.ts";
import { calls } from "./tables.server.ts";

/** Seconds that a server has a call without saying so again. */
const LEASE = 15;
/** Seconds in which nobody says a word, and no agent is at work. Then somebody has left the page open. */
const QUIET = 120;
/** Letters of a result that the voice gets. It tells it in a few sentences, and the whole of it is on the screen. */
const LETTERS = 6_000;
/** Milliseconds to wait for what the caller said, written down. It comes a little after the voice has understood it. */
const WORDS = 2_000;

const WAITS =
  "The agent waits for a yes or no, and that counts only on the screen. Ask the caller to press it there. If they want something else instead, call stop_agent and then ask_agent.";

interface Parts {
  db: () => Promise<Db>;
  agents: Map<string, Agent>;
  poke: () => void;
}

/** What we use of what a voice model tells us. */
interface Told {
  type: string;
  transcript?: string;
  usage?: { type?: string; seconds?: number };
  response?: {
    status?: string;
    status_details?: { error?: { code?: string } };
    usage?: Used & { input_tokens?: number; output_tokens?: number };
    output?: { type: string; status?: string; name?: string; call_id?: string; arguments?: string }[];
  };
  error?: { code?: string; message?: string };
}

/**
 * Listens to one call on the second connection. It holds nothing that would be lost: what the caller wants is a task,
 * and how far the call is stands in its row, so another server can go on in the middle.
 */
function attend(call: Call, isTakenOver: boolean, me: string, line: Line, { db: getDb, agents, poke }: Parts) {
  const { id, owner, task, agent: name } = call;
  let { held, told } = call;
  const news: string[] = [];
  const missed = () =>
    news.push("The line to the agent was away for a moment. Ask the caller to repeat the last request if it is open.");
  if (isTakenOver) missed();
  /** Who makes a sound, and whether an answer is on its way. The voice only begins to speak when nobody does. */
  const silence = {
    calls: false,
    answers: false,
    sounds: false,
    /** Sentences that aren't written down yet. */ open: 0,
  };
  const now = { ...silence };
  /** We asked it to speak, and it was already saying something else. */
  let isOwing = false;
  let hasFailed = false;
  let heard = Date.now();
  let isLeaving = false;
  let isAtWork = false;
  let isWarned = false;
  let words: string[] = [];
  let socket: WebSocket | undefined;
  const done = Promise.withResolvers<void>();
  /** `over`: we don't listen any more. `ended`: nobody does. */
  const is = { over: false, ended: false };

  /** One after the other: two of them would settle the same money. */
  let work = Promise.resolve();
  async function after(before: Promise<void>, what: () => Promise<unknown>) {
    await before;
    await what().catch((error: unknown) => console.error(`Call ${id}:`, error));
  }
  const later = (what: () => Promise<unknown>) => (work = after(work, what));

  const send = (event: object) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
  };
  const speak = () => {
    now.answers = true;
    isOwing = false;
    send({ type: "response.create" });
  };
  function tellNews() {
    if (!news.length && !isOwing) return;
    if (now.calls || now.answers || now.sounds || socket?.readyState !== WebSocket.OPEN) return;
    if (news.length) {
      const text = news.splice(0).join("\n\n");
      const content = [{ type: "input_text", text: `[From the agent] ${text}` }];
      send({ type: "conversation.item.create", item: { type: "message", role: "user", content } });
      // Only now: a server that dies before this leaves the news to the next one.
      void later(async () => (await getDb()).update(calls).set({ told }).where(eq(calls.id, id)));
    }
    speak();
  }

  /** What it cost to write down the caller. It is small, and paid with the next answer. */
  let owed = 0;
  /** Puts money aside for the next answer. Without any, the call is over. */
  async function putAside() {
    const db = await getDb();
    const next = await holdFor(db, line, call);
    if (!next.ok) {
      await end("There is no money left for today");
      return;
    }
    // Somebody hung up meanwhile.
    if (is.ended) {
      await db.transaction((tx) => settle(tx, next.id, 0));
      return;
    }
    held = next.id;
    await db.update(calls).set({ held }).where(eq(calls.id, id));
  }
  const labels = { agent: name, caller: call.caller, conversation: task };
  const row = { userId: owner, task: "call" as const, labels, reported: false, cached: 0, written: 0 };
  const listening = (cost: number) => (cost ? [{ ...row, model: WRITER, cost, fresh: 0, output: 0 }] : []);
  async function pay({ usage }: NonNullable<Told["response"]>) {
    const db = await getDb();
    const [cost, forWords, paid] = [line.costOf(usage ?? {}), owed, held];
    [owed, held] = [0, null];
    const cached = usage?.input_token_details?.cached_tokens ?? 0;
    const fresh = (usage?.input_tokens ?? 0) - cached;
    await db.transaction(async (tx) => {
      const said = { ...row, model: line.model, cost, fresh, cached, output: usage?.output_tokens ?? 0 };
      await settle(tx, paid, cost + forWords, [said, ...listening(forWords)]);
      await tx.update(calls).set({ held: null }).where(eq(calls.id, id));
    });
    if (!is.ended) await putAside();
  }

  /** What the voice asks for. The same request again, after a crash, is the same task. */
  async function use(what: string, input: string, number: string): Promise<string> {
    const db = await getDb();
    if (what === "hang_up") return ((isLeaving = true), "Goodbye.");
    if (what === "stop_agent") return (await stopTask(db, owner, task), "It is stopped.");
    if (what !== "ask_agent") return "There is no such tool.";
    const { request } = JSON.parse(input) as { request?: unknown };
    if (typeof request !== "string" || !request.trim()) return "Say what the agent should do.";
    for (const until = Date.now() + WORDS; now.open > 0 && Date.now() < until;) await Bun.sleep(50);
    const said = words.join(" ").trim();
    words = [];
    const heardAs = said && `\n\n(From a call. What was said, as a machine wrote it down: “${said}”)`;
    const text = (request + heardAs).slice(0, 20_000).toWellFormed();
    // The voice is a model too, and has heard results. So this is what it says, and not what the person wrote.
    const by = "model" as const;
    const there = await readTask(db, owner, task).catch(() => undefined);
    // Words would take the question back, and a spoken yes is only words.
    if (there?.state === "waiting") return WAITS;
    if (there) await tell(db, owner, task, { id: await stepId("call", id, number), text, by });
    else {
      const agent = agents.get(name);
      if (!agent) return "This agent isn't here any more.";
      const wanted = { id: task, agent: name, text, by };
      await begin(db, { name: call.caller, owner }, wanted, agent, agent.model ?? models()[0]!.id);
    }
    isAtWork = true;
    poke();
    return "The agent has it. Its result comes by itself.";
  }

  async function answer(response: NonNullable<Told["response"]>) {
    await pay(response);
    const { output = [] } = response;
    const asked = output.filter((item) => item.type === "function_call" && item.status !== "incomplete");
    for (const { name: what = "", arguments: input = "{}", call_id: number = "" } of asked) {
      const said = await use(what, input, number).catch((error: unknown) => {
        if (error instanceof Expected) return `That didn't work: ${error.why ?? error.code}`;
        console.error(`Call ${id}:`, error);
        return "That didn't work. Try again in a moment.";
      });
      send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: number, output: said } });
    }
    // It has said already that it is on its way, or goodbye.
    if (asked.length && !isLeaving && !output.some((item) => item.type === "message") && !now.calls) speak();
  }

  /** One that began before the line broke is not among those we count. */
  const written = () => void (now.open = Math.max(0, now.open - 1));

  const hear: Record<string, (event: Told) => void> = {
    "input_audio_buffer.speech_started": () => (now.calls = true),
    "input_audio_buffer.speech_stopped": () => (now.calls = false),
    "input_audio_buffer.committed": () => now.open++,
    "conversation.item.input_audio_transcription.completed"({ transcript = "", usage }) {
      written();
      words.push(transcript);
      owed += line.costOfWords(usage?.seconds ?? 0);
    },
    "conversation.item.input_audio_transcription.failed": () => written(),
    "response.created": () => (now.answers = true),
    "response.done"({ response = {} }) {
      now.answers = false;
      if (response.status === "failed") {
        console.error(`Call ${id}: an answer failed, ${response.status_details?.error?.code}`);
        // The caller hears nothing. Once more, and not for ever.
        isOwing ||= !hasFailed;
      }
      hasFailed = response.status === "failed";
      void later(() => answer(response));
    },
    "output_audio_buffer.started": () => (now.sounds = true),
    "output_audio_buffer.stopped": () => (now.sounds = false),
    "output_audio_buffer.cleared": () => (now.sounds = false),
    error({ error }) {
      // It was already speaking when we asked it to. Its end tells us when to try again.
      now.answers = error?.code === "conversation_already_has_active_response";
      if (now.answers) isOwing = true;
      else console.error(`Call ${id}: ${error?.code} ${error?.message}`);
    },
  };

  /** Listens until the line is closed. False when it never opened. */
  const connect = () =>
    new Promise<boolean>((closed) => {
      let isOpen = false;
      const isAgain = !!socket;
      socket = line.listen(id);
      socket.addEventListener("open", () => {
        isOpen = true;
        // Whatever it said meanwhile, we didn't hear it end.
        Object.assign(now, silence);
        if (isAgain) missed();
      });
      socket.addEventListener("message", ({ data }) => {
        const event = JSON.parse(String(data)) as Told;
        if (!Object.hasOwn(hear, event.type)) return;
        heard = Date.now();
        hear[event.type]!(event);
        tellNews();
      });
      socket.addEventListener("close", () => closed(isOpen));
    });
  /** The network can break off, on our side alone. When nobody picks up any more, the caller has left. */
  async function stay() {
    // The server before this one died between two answers.
    if (!held) void later(putAside);
    for (let tries = 0; !is.over && tries < 3; await Bun.sleep(300)) tries = (await connect()) ? 0 : tries + 1;
    await end("The caller has left");
  }

  async function close() {
    is.over = true;
    clearInterval(clock);
    socket?.close();
    await work;
    done.resolve();
  }
  async function end(why: string) {
    if (is.over) return;
    is.over = is.ended = true;
    console.log(`Call ${id} ends: ${why}`);
    const db = await getDb();
    await line.hangUp(id).catch(() => {});
    await db.delete(calls).where(and(eq(calls.id, id), eq(calls.server, me)));
    // Whatever it was saying is paid. The money that was put aside for it counts when nobody claims it.
    const [paid, forWords] = [held, owed];
    [held, owed] = [null, 0];
    await db.transaction((tx) => settle(tx, now.answers ? null : paid, forWords, listening(forWords)));
    void close();
  }

  let isLooking = false;
  async function look() {
    const db = await getDb();
    const [mine] = await db
      .update(calls)
      .set({ until: sql`now() + interval '1 second' * ${LEASE}` })
      .where(and(eq(calls.id, id), eq(calls.server, me)))
      .returning({ id: calls.id });
    if (is.over) return;
    if (!mine) {
      const others = await db.select({ id: calls.id }).from(calls).where(eq(calls.id, id));
      // Another server has it, or somebody hung up.
      await (others.length ? close() : end("Somebody hung up"));
      return;
    }
    const { isAtWork: isBusy, key, say } = await newsOf(db, owner, task, told);
    isAtWork = isBusy;
    if (key && say && key !== told) {
      told = key;
      news.push(say.length > LETTERS ? `${say.slice(0, LETTERS).toWellFormed()}…` : say);
    }
    const minutes = (Date.now() - call.createdAt.getTime()) / 60_000;
    if (minutes > LONGEST - 1 && !isWarned) {
      isWarned = true;
      news.push("This call ends in one minute. The caller can call again.");
    }
    if (minutes > LONGEST) await end("It was long enough");
    else if (isLeaving && !now.answers && !now.sounds) await end("Goodbye");
    else if (!isAtWork && Date.now() - heard > QUIET * 1000) await end("Nobody said anything");
    else tellNews();
  }
  const clock = setInterval(() => {
    if (isLooking || is.over) return;
    isLooking = true;
    void look()
      .catch((error: unknown) => console.error(`Call ${id}:`, error))
      .finally(() => (isLooking = false));
  }, 1_000);
  void stay();

  return {
    over: done.promise,
    /** The call stays, and the next server takes it at once. */
    async leave() {
      if (is.over) return;
      await close();
      const db = await getDb();
      const free = { until: sql`now()` };
      await db
        .update(calls)
        .set(free)
        .where(and(eq(calls.id, id), eq(calls.server, me)));
    },
  };
}

/** Listens to every call that no server has. Any number of servers can share them. */
export function exchange(line: Line, parts: Parts) {
  const me = crypto.randomUUID();
  const busy = new Map<string, ReturnType<typeof attend>>();
  let isStopped = false;
  async function look() {
    if (isStopped) return;
    const db = await parts.db();
    const free = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(calls)
        .where(lte(calls.until, sql`now()`))
        .limit(20)
        .for("update", { skipLocked: true });
      for (const { id } of rows)
        await tx
          .update(calls)
          .set({ server: me, until: sql`now() + interval '1 second' * ${LEASE}` })
          .where(eq(calls.id, id));
      return rows;
    });
    for (const call of free) {
      const one = attend(call, call.server !== null, me, line, parts);
      busy.set(call.id, one);
      void one.over.then(() => busy.delete(call.id));
    }
  }
  const poke = () => void look().catch((error: unknown) => console.error(error));
  const clock = setInterval(poke, 1_000);
  clock.unref();
  return {
    poke,
    busy: () => busy.size,
    async stop() {
      isStopped = true;
      clearInterval(clock);
      await Promise.all([...busy.values()].map((one) => one.leave()));
    },
  };
}
