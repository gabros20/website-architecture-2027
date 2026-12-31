import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../server/env.server.ts";

const VERSION = "2026-12-16.endive";

/** What Stripe says no with. Its sentence can name the person, so it stays out of the log. */
export class StripeError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`Stripe answered ${status} (${code})`);
  }
}

/** One call: stripe("POST", "refunds", { payment_intent }, "refund:pi_1"). Lists and objects are written as Stripe
 * wants them: "expand[0]". The same `key` again within a day does nothing new. */
export async function stripe(
  method: "GET" | "POST" | "DELETE",
  path: string,
  fields: Record<string, string | number> = {},
  key?: string,
): Promise<unknown> {
  const { STRIPE_KEY, STRIPE_URL = "https://api.stripe.com" } = env();
  if (!STRIPE_KEY) throw new Error("STRIPE_KEY is missing");
  const url = new URL(`/v1/${path}`, STRIPE_URL);
  const body = new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, String(value)]));
  if (method === "GET") url.search = String(body);
  const answer = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${STRIPE_KEY}`,
      "stripe-version": VERSION,
      ...(key && { "idempotency-key": key }),
    },
    ...(method === "POST" && { body }),
    signal: AbortSignal.timeout(10_000),
  });
  const said: unknown = await answer.json().catch(() => null);
  if (answer.ok) return said;
  const { code, type } = (said as { error?: { code?: unknown; type?: unknown } } | null)?.error ?? {};
  const words = [code, type].filter((one) => typeof one === "string");
  throw new StripeError(answer.status, words.find((word) => /^[a-z_]{1,60}$/.test(word)) ?? "unknown");
}

/** Everything in a list, page after page. */
export async function pages(path: string, fields: Record<string, string | number>) {
  const all: { id: string }[] = [];
  for (let page: Record<string, string> = {}; ;) {
    const said = await stripe("GET", path, { ...fields, limit: 100, ...page });
    const { data, has_more } = said as { data: { id: string }[]; has_more: boolean };
    all.push(...data);
    if (!has_more || !data.length) return all;
    page = { starting_after: data.at(-1)!.id };
  }
}

/** Does it, and is fine with one of these answers too. */
export const unless = (work: Promise<unknown>, ...codes: string[]) =>
  work.catch((error: unknown) => {
    if (!(error instanceof StripeError) || !codes.includes(error.code)) throw error;
  });

/** Whether this text really comes from Stripe, and was sent just now. */
export function fromStripe(header: string | null, text: string, secret: string | undefined) {
  const parts = (header ?? "").split(",").map((part) => part.trim().split("=") as [string, string?]);
  const at = Number(parts.find(([name]) => name === "t")?.[1]);
  if (!secret || !(Math.abs(Date.now() / 1000 - at) < 300)) return false;
  const wanted = createHmac("sha256", secret).update(`${at}.${text}`).digest();
  // Several while the secret changes.
  return parts.some(([name, value = ""]) => {
    const given = Buffer.from(value, "hex");
    return name === "v1" && given.length === wanted.length && timingSafeEqual(given, wanted);
  });
}
