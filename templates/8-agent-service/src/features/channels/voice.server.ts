import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Listener } from "../../server/listen.server.ts";
import type { Speaker } from "../../server/speak.server.ts";
import { user } from "../account/tables.server.ts";
import { callers } from "../callers/tables.server.ts";
import { limitsOfCaller } from "../usage/limits.ts";
import type { Purse } from "../usage/pay.server.ts";
import { readOut, writeDown } from "../voice/paid.server.ts";
import { toSpeech } from "./format.ts";
import { ownerOf, type Desk } from "./inbox.server.ts";

const LETTERS = 300;

/** It counts against the money of the channel, like everything that people there cause. */
async function purseOf(db: Db, channel: string, agent: string): Promise<Purse> {
  const [caller] = await db.select().from(callers).where(eq(callers.name, channel));
  return { limits: limitsOfCaller(caller!), labels: { agent, caller: channel } };
}

/**
 * What a person said, as text, or what to answer them instead. `shown` goes back to them: a machine mishears, and
 * whoever spoke is the only one who can tell. No channel is known here.
 */
export async function understand(
  db: Db,
  { channel, agent }: Desk,
  service: Listener,
  { person, sound, languages }: { person: string; sound: Blob; languages: string[] },
): Promise<{ text: string; shown: string } | { say: string }> {
  const owner = ownerOf(channel, person);
  await db.insert(user).values({ id: owner, caller: channel }).onConflictDoNothing();
  const paid = await writeDown(db, owner, service, sound, languages, await purseOf(db, channel, agent.name));
  if (!paid.ok && paid.why === "limit") return { say: "The money for now is used up. Try again tomorrow." };
  if (!paid.ok) return { say: "I can't listen right now. Write it, or say it again in a moment." };
  const text = paid.got;
  if (!text) return { say: "I heard nothing in there. Say it again, or write it." };
  const start = text.length > LETTERS ? `${text.slice(0, LETTERS).toWellFormed()}…` : text;
  return { text, shown: `I heard: “${start}”` };
}

/** An answer as sound, or nothing when there is nothing to say or it can't. The same words are there as text. */
export async function aloud(db: Db, channel: string, agent: string, owner: string, service: Speaker, text: string) {
  const words = toSpeech(text);
  if (!words) return undefined;
  const paid = await readOut(db, owner, service, words, await purseOf(db, channel, agent));
  return paid.ok ? paid.got : undefined;
}
