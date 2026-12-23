import { fallback, z } from "../../lib/zod.ts";

export const Credentials = z.object({
  email: z.email("email"),
  password: z.string().check(z.minLength(10, "password")),
});
export const NewAccount = z.extend(Credentials, {
  name: z.string().check(z.trim(), z.minLength(2, "name")),
});

export const Address = z.pick(Credentials, { email: true });
const long = z.string().check(z.minLength(10, "password"));
const typed = z.string().check(z.minLength(1, "currentPassword"));
export const NewPassword = z.object({ newPassword: long });
export const ChangedPassword = z.object({ currentPassword: typed, newPassword: long });
export const Leaving = z.object({ password: typed });

/** What the link in a mail carries. */
export const Token = z.object({
  token: fallback(z.optional(z.string().check(z.maxLength(2000))), undefined),
});

/**
 * An address on this site, or the start page. "//evil.example", "/de//evil.example" and "https://…" never pass, and
 * nothing with a space, tab or line break: browsers drop those, so "/<tab>/evil.example" is "//evil.example" too.
 */
export const NextPage = z.object({
  next: fallback(z.optional(z.string().check(z.regex(/^\/(?!(?:[a-z]{2}\/)?\/)[^\\\s]*$/))), undefined),
});

/**
 * What a browser may call of the login service. It has many more addresses, and it counts every one it is asked for in
 * the database, made-up ones too.
 */
const authCalls = {
  "sign-in/email": "POST",
  "sign-up/email": "POST",
  "sign-out": "POST",
  "verify-email": "GET",
  "request-password-reset": "POST",
  "reset-password": "POST",
  "change-password": "POST",
  "delete-user": "POST",
} as const;
export type AuthCall = keyof typeof authCalls;
export const isAuthCall = (url: string) =>
  Object.keys(authCalls).some((call) => new URL(url).pathname === `/api/auth/${call}`);

/** After these the other tabs show somebody who is no longer there. */
const changesWho: AuthCall[] = ["sign-in/email", "sign-up/email", "sign-out", "delete-user"];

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
export async function callAuth(call: AuthCall, body: Record<string, unknown> = {}) {
  const method = authCalls[call];
  try {
    const answer = await (method === "GET"
      ? fetch(`/api/auth/${call}?${new URLSearchParams(body as Record<string, string>)}`)
      : fetch(`/api/auth/${call}`, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }));
    if (answer.ok) {
      if (changesWho.includes(call)) otherTabs()?.postMessage(call);
      return null;
    }
    if (answer.status === 429) return "tooMany";
    const { code } = (await answer.json()) as { code?: string };
    return code ?? "failed";
  } catch {
    return "offline";
  }
}
