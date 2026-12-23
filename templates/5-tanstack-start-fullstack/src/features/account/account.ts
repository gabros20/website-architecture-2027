import { fallback, z } from "../../lib/zod.ts";

export const Credentials = z.object({
  email: z.email("email"),
  password: z.string().check(z.minLength(10, "password")),
});
export const NewAccount = z.extend(Credentials, {
  name: z.string().check(z.trim(), z.minLength(2, "name")),
});

/**
 * An address on this site, or the start page. "//evil.example", "/hu//evil.example" and "https://…" never pass, and
 * nothing with a space, tab or line break: browsers drop those, so "/<tab>/evil.example" is "//evil.example" too.
 */
export const NextPage = z.object({
  next: fallback(z.optional(z.string().check(z.regex(/^\/(?!(?:[a-z]{2}\/)?\/)[^\\\s]*$/))), undefined),
});

/**
 * What a browser may call of the login service. It has many more addresses, and it counts every one it is asked for in
 * the database, made-up ones too. Password resets and address checks by mail need theirs here.
 */
const authCalls = ["sign-in/email", "sign-up/email", "sign-out"] as const;
export const isAuthCall = (url: string) => authCalls.some((call) => new URL(url).pathname === `/api/auth/${call}`);

let tabs: BroadcastChannel | undefined;
const otherTabs = () =>
  (tabs ??= typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("account"));

/** Somebody signed in or out in another tab. What this one shows belongs to the person before. */
export function whenAccountChanges(then: () => void) {
  const channel = otherTabs();
  channel?.addEventListener("message", then);
  return () => channel?.removeEventListener("message", then);
}

/** Calls the login endpoints directly, so their rate limit applies. Returns a problem code when it did not work. */
export async function callAuth(action: (typeof authCalls)[number], body: object = {}) {
  try {
    const answer = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (answer.ok) {
      otherTabs()?.postMessage(action);
      return null;
    }
    if (answer.status === 429) return "tooMany";
    const { code } = (await answer.json()) as { code?: string };
    return code ?? "failed";
  } catch {
    return "offline";
  }
}
