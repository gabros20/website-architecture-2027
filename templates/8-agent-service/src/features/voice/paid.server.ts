import type { Db } from "../../server/db.server.ts";
import type { Listener } from "../../server/listen.server.ts";
import type { Speaker } from "../../server/speak.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { pay, type Purse } from "../usage/pay.server.ts";

/** The most seconds that fit into so many bytes: speech at 6 kilobits. Used until the service says how long it was. */
const secondsIn = (bytes: number) => Math.ceil(bytes / 750);

/** The words in a recording. `languages` are those that somebody may speak, the likeliest first. We keep no sound. */
export function writeDown(
  db: Db,
  userId: string,
  service: Listener,
  sound: Blob,
  languages: string[],
  purse: Purse = {},
) {
  const cost = (seconds: number) => Math.ceil((service.price * DOLLAR * seconds) / 3600);
  const call = async () => {
    const { text, seconds = secondsIn(sound.size) } = await service.hear(sound, languages);
    return { got: text.trim(), cost: cost(seconds) };
  };
  return pay(db, userId, service.id, cost(secondsIn(sound.size)), call, { task: "voice", ...purse });
}

/** The sound of a text. */
export function readOut(db: Db, userId: string, service: Speaker, text: string, purse: Purse = {}) {
  const cost = Math.ceil((text.length * service.price * DOLLAR) / 1_000_000);
  const call = async () => ({ got: await service.say(text), cost });
  return pay(db, userId, service.id, cost, call, { task: "voice", ...purse });
}
