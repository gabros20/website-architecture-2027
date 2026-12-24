import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { env } from "./env.server.ts";

const key = () => Buffer.from(hkdfSync("sha256", env().BETTER_AUTH_SECRET, "", "sealed secrets", 32));

/**
 * Locks a secret before it goes into the database, so a copy of the database is not enough to use it. `about` says
 * whose it is: a row that was copied to somebody else doesn't open. A new BETTER_AUTH_SECRET opens none of the old.
 */
export function seal(secret: unknown, about: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce).setAAD(Buffer.from(about));
  const locked = Buffer.concat([cipher.update(JSON.stringify(secret)), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), locked]).toString("base64");
}

/** Nothing when it can't be opened. */
export function unseal(sealed: string, about: string): unknown {
  try {
    const all = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key(), all.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(about)).setAuthTag(all.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]).toString());
  } catch {
    return undefined;
  }
}
