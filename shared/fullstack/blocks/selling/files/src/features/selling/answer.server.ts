import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { Act } from "./selling.ts";
import { buy, manage, openCode, withdraw } from "./store.server.ts";

interface Options {
  db: Db;
  user: { id: string; email: string } | null;
  wake: () => void;
}
interface Answer {
  /** Where to go now. */
  url?: string;
  /** Which of the texts to show. */
  done?: string;
  problem?: string;
  wrong?: Record<string, string[]>;
}

async function run(act: Act, { db, user, wake }: Options): Promise<Answer> {
  if (act.act === "buy") return { url: await buy(db, user, act) };
  if (act.act === "withdraw") {
    const byItself = await withdraw(db, act);
    wake();
    return { done: byItself ? "back" : "read" };
  }
  if (!user) return { problem: "signInFirst" };
  if (act.act === "manage") return { url: await manage(db, user.id, act.number, act.locale) };
  await openCode(db, user.id, act.code);
  return { done: "opened" };
}

const say = (status: number, answer: Answer) => Response.json(answer, { status });

/** Everything a visitor can do, at /api/selling. The answer says where to go, what to show or what went wrong. */
export async function answerSelling(request: Request, options: Options) {
  const checked = Act.safeParse(await request.json().catch(() => null));
  if (!checked.success) return say(422, { problem: "failed", wrong: z.flattenError(checked.error).fieldErrors });
  const visitor = visitorOf(request);
  if (visitor && !(await allow(options.db, `selling:${visitor}`, { most: 20, seconds: 600 })))
    return say(429, { problem: "tooMany" });
  // Anybody can type the address of somebody else, and each time a mail goes there.
  const to = checked.data.act === "withdraw" && checked.data.email.toLowerCase();
  if (to && !(await allow(options.db, `withdraw:${to}`, { most: 5, seconds: 86_400 })))
    return say(429, { problem: "tooMany" });
  try {
    const answer = await run(checked.data, options);
    return say(answer.problem ? 401 : 200, answer);
  } catch (error) {
    if (error instanceof Expected) return say(409, { problem: error.code });
    console.error(error);
    return say(500, { problem: "internal" });
  }
}
