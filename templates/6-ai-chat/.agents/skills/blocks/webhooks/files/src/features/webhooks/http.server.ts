import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db, Tx } from "../../server/db.server.ts";
import { once } from "./store.server.ts";

const FIVE_MINUTES = 300;
/** Bytes of a secret. The standard asks for 24. */
const SHORTEST = 16;
/** Bytes of an event. Until the signature is checked, anybody may have sent it. */
const LONGEST = 1_000_000;

/** What a request says, or undefined when it is too long. The rest isn't read. */
export async function saidBy(request: Request, most = LONGEST) {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const part of request.body ?? []) {
    length += part.length;
    if (length > most) return undefined;
    parts.push(part);
  }
  return Buffer.concat(parts).toString();
}

/** Whether this text really comes from the service that knows the secret, and was sent just now. */
export function signed(headers: Headers, text: string, secret: string | undefined) {
  const [id, at, signatures] = ["id", "timestamp", "signature"].map((name) => headers.get(`webhook-${name}`));
  if (!id || !at || !signatures || !(Math.abs(Date.now() / 1000 - Number(at)) < FIVE_MINUTES)) return false;
  const key = Buffer.from((secret ?? "").replace(/^whsec_/, ""), "base64");
  // Anybody can sign with nothing.
  if (key.length < SHORTEST) {
    console.error("A webhook came, and its secret is missing or too short");
    return false;
  }
  const wanted = createHmac("sha256", key).update(`${id}.${at}.${text}`).digest();
  // Several while the service changes its secret.
  return signatures.split(" ").some((one) => {
    const given = Buffer.from(one.replace(/^v1,/, ""), "base64");
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  });
}

interface Options {
  db: Db;
  /** The name of the service, such as "clerk". Two services may use the same id. */
  from: string;
  /** From the settings. Without one, every event is refused. */
  secret: string | undefined;
  /** Does its writing with `tx`, so it is all or nothing. */
  work: (tx: Tx, event: unknown) => Promise<void>;
}

/** Runs `work` once for every event. An error answers 500, and the service sends the event again later. */
export async function answerWebhook(request: Request, { db, from, secret, work }: Options) {
  const text = await saidBy(request);
  if (text === undefined) return new Response(null, { status: 413 });
  if (!signed(request.headers, text, secret)) return new Response(null, { status: 401 });
  await once(db, `${from}:${request.headers.get("webhook-id")!}`, (tx) => work(tx, JSON.parse(text)));
  return new Response(null, { status: 204 });
}
