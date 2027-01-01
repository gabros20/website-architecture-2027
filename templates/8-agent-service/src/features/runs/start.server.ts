import { eq, inArray, not } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { findModel } from "../../server/models.server.ts";
import { user } from "../account/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { common } from "../agents/tools.server.ts";
import { VISITORS } from "../callers/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { lookBack, tidy } from "../chat/notes.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { runFlow, wake } from "../flows/run.server.ts";
import { lookAll, plain } from "../sandbox/store.server.ts";
import { isFlow, tasks } from "../tasks/tables.server.ts";
import { moneyOf } from "../tasks/store.server.ts";
import { comeBack } from "../team/store.server.ts";
import { limitsOfTask } from "../usage/limits.ts";
import { claim, expire, fold, toDo, type Run } from "./store.server.ts";
import { sendTraces } from "./trace.server.ts";
import { work } from "./work.server.ts";

/** What it finds was read in this task before, so that is known already. */
const always: Record<string, Tool> = { look_back: tool({ risk: "read", gives: [], ...lookBack }) };

/** What to begin with. Visitors of the website together get at most half of the places: anybody can be one, and a crowd of
 * them would let everybody else wait. `guests` is how many they have now. */
export async function nextOnes(db: Db, most: number, guests: number) {
  const visitors = db.select({ id: user.id }).from(user).where(eq(user.caller, VISITORS));
  const theirs = inArray(runs.userId, visitors);
  const places = Math.ceil(most / 2) - guests;
  const first = places > 0 ? await toDo(db, places, theirs) : [];
  const others = await toDo(db, most, not(theirs));
  return [...first.map((id) => ({ id, isGuest: true })), ...others.map((id) => ({ id, isGuest: false }))];
}

/** What works on tasks in this process. The database hands them out, so any number of processes can share the work. */
export function worker(getDb: () => Promise<Db>, agents: Map<string, Agent>) {
  const busy = new Map<string, Promise<void>>();
  const guests = new Set<string>();
  const leave = new AbortController();

  async function one(id: string) {
    try {
      const db = await getDb();
      const [its] = await db
        .select({ agent: tasks.agent, steps: tasks.steps })
        .from(runs)
        .innerJoin(tasks, eq(tasks.id, runs.threadId))
        .where(eq(runs.id, id));
      if (its && isFlow(its)) {
        const flow = agents.get(its.agent);
        if (flow?.flow) await runFlow(db, id, flow, leave.signal);
        else {
          // While a new version starts, an old server still looks for work. In half a minute another one may take it.
          console.error(`Run ${id}: there is no flow "${its.agent}" here`);
          await claim(db, id);
        }
        return;
      }
      let after: Parameters<typeof tidy>[1] | undefined;
      const setup = async ({ threadId, userId }: Run, name: string) => {
        const { task, above, group, caller } = await moneyOf(db, threadId);
        const model = findModel(name);
        const limits = limitsOfTask({ id: threadId, owner: userId, most: task.most, above, group, caller });
        const has = { ...common, ...agents.get(task.agent)?.has };
        // The names come from the task: a folder that changed meanwhile gives it no other rights.
        const gone = task.tools.filter((t) => !Object.hasOwn(has, t));
        if (gone.length) console.error(`Task ${threadId}: ${task.agent} has no ${gone.join(", ")} here any more`);
        const tools = { ...Object.fromEntries(task.tools.flatMap((t) => (has[t] ? [[t, has[t]]] : []))), ...always };
        const labels = { agent: task.agent, caller: caller.name, ...(task.group && { group: task.group }) };
        after = { threadId, userId, about: id, labels, model, limits };
        return { model, tools, limits, labels, steps: task.steps };
      };
      const status = await work(db, id, setup, { leave: leave.signal });
      if (status === "done" && after && !leave.signal.aborted) await tidy(db, after);
    } catch (error) {
      // In our log, and another server tries again.
      console.error(`Run ${id}:`, error);
    }
  }

  /** Takes what waits for a server. Call it whenever there could be something new. */
  async function look() {
    const most = env().AT_ONCE;
    if (busy.size >= most || leave.signal.aborted) return;
    const db = await getDb();
    await Promise.all([comeBack(db), wake(db)]);
    for (const { id, isGuest } of await nextOnes(db, most, guests.size)) {
      if (busy.size >= most || leave.signal.aborted) return;
      if (busy.has(id)) continue;
      if (isGuest) guests.add(id);
      busy.set(
        id,
        one(id).finally(() => {
          busy.delete(id);
          guests.delete(id);
          poke();
        }),
      );
    }
  }
  const poke = () => void look().catch((error: unknown) => console.error(error));
  // Tasks that another server was told about, or left behind. Whoever only answers looks for nothing.
  const quick = env().AT_ONCE ? setInterval(poke, 1_000) : undefined;
  const clock = setInterval(() => {
    if (!quick) return;
    void getDb()
      .then(expire)
      .catch((error: unknown) => console.error(error));
    // Long commands. A sandbox can be slow, and nothing else waits for it.
    void getDb()
      .then((db) => lookAll(db, plain))
      .catch((error: unknown) => console.error(error));
    void getDb()
      .then((db) => sendTraces(db))
      .catch((error: unknown) => console.error(error));
  }, 5_000);
  const seldom = setInterval(() => {
    if (!quick) return;
    void getDb()
      .then((db) => fold(db))
      .catch((error: unknown) => console.error(error));
  }, 10 * 60_000);
  // The server keeps the process open, not these.
  quick?.unref();
  clock.unref();
  seldom.unref();

  return {
    poke,
    busy: () => busy.size,
    /** Gives every task back after its step, so the next server goes on at once. */
    async stop() {
      clearInterval(quick);
      clearInterval(clock);
      clearInterval(seldom);
      leave.abort();
      await Promise.all(busy.values());
    },
  };
}
