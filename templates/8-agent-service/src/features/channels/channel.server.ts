import type { Db } from "../../server/db.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { callers } from "../callers/tables.server.ts";
import { collect, deliver, type Fits, type Sent } from "./outbox.server.ts";
import type { channelPosts } from "./tables.server.ts";

export interface Parts {
  db: () => Promise<Db>;
  agents: Map<string, Agent>;
  poke: () => void;
}

export type Post = typeof channelPosts.$inferSelect;

/** Seconds that "typing" is shown for. */
const TYPING = 4;
const TRIES = 5;

interface Round {
  /** For all people of this channel together, in a day. */
  dollars: number;
  /** Whether this process works, or only answers. */
  works: boolean;
  send: (post: Post) => Promise<Sent>;
  /** Before anything goes out. */
  before?: () => Promise<void>;
  /** When it isn't a chat. */
  fits?: Fits;
  /** Shows a person that something is at work. */
  typing?: (owner: string) => void;
}

/** What every channel needs: a caller with a budget, and a clock that sends what waits. */
export async function openRound(channel: string, round: Round, getDb: Parts["db"]) {
  const { dollars, works, send, before, fits, typing } = round;
  const row = { hash: null, may: [], dollars };
  /** Fails when the database can't write. */
  const register = async () => {
    const db = await getDb();
    await db
      .insert(callers)
      .values({ name: channel, ...row })
      .onConflictDoUpdate({ target: callers.name, set: row });
  };
  await register();

  const typed = new Map<string, number>();
  async function look() {
    const db = await getDb();
    await before?.();
    const now = Date.now();
    for (const owner of new Set(await collect(db, channel, fits))) {
      if (!typing || now - (typed.get(owner) ?? 0) < TYPING * 1000) continue;
      typed.set(owner, now);
      typing(owner);
    }
    await deliver(db, channel, send);
  }

  /** For a channel that we ask for news. True when a message is written down. One that fails again and again would hold up
   * everybody behind it, so it is left out. While the database is away, nothing is: they all wait where they are. */
  let failed = 0;
  async function heard(take: () => Promise<unknown>) {
    try {
      await take();
      failed = 0;
      return true;
    } catch (error) {
      console.error(error);
      // A database can also read and not write, for a while.
      const isAway = await register().then(
        () => false,
        () => true,
      );
      if (isAway || ++failed < TRIES) return false;
      failed = 0;
      return true;
    }
  }

  let looking: Promise<void> | undefined;
  const clock = works
    ? setInterval(() => {
        looking ??= look()
          .catch((error: unknown) => console.error(error))
          .finally(() => (looking = undefined));
      }, 1_000)
    : undefined;
  clock?.unref();
  return {
    heard,
    /** One round. The clock does this every second. */
    look,
    /** Lets what is going out finish. */
    async stop() {
      clearInterval(clock);
      await looking;
    },
  };
}
