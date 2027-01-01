import { fallback, z } from "../../lib/zod.ts";

export const Credentials = z.object({
  email: z.email("email"),
  password: z.string().check(z.minLength(10, "password")),
});
export const NewAccount = z.extend(Credentials, {
  name: z.string().check(z.trim(), z.minLength(2, "name"), z.maxLength(100, "longName")),
});
/** What a new account may bring, and nothing else: the login service would store any text it is given. */
export const SignUp = z.strictObject({ ...NewAccount.shape, callbackURL: z.optional(z.string()) });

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

/** What the login page finds in its address. Google brings a visitor back with `error` when something went wrong. */
export const Arrival = z.extend(NextPage, {
  error: fallback(z.optional(z.string().check(z.maxLength(60))), undefined),
});

/**
 * What a browser may call of the login service. It has many more addresses, and it counts every one it is asked for in
 * the database, made-up ones too.
 */
const authCalls = {
  "sign-in/email": "POST",
  "sign-up/email": "POST",
  "sign-in/social": "POST",
  "sign-out": "POST",
  "verify-email": "GET",
  "request-password-reset": "POST",
  "reset-password": "POST",
  "change-password": "POST",
  "delete-user": "POST",
} as const;
export type AuthCall = keyof typeof authCalls;
/** Not called by a page: Google sends the visitor here. */
const arrivals = ["callback/google"];
export const isAuthCall = (url: string) =>
  [...Object.keys(authCalls), ...arrivals].some((call) => new URL(url).pathname === `/api/auth/${call}`);

/** After these the other tabs show somebody who is no longer there. */
const changesWho: AuthCall[] = ["sign-in/email", "sign-up/email", "sign-out", "delete-user"];

let tabs: BroadcastChannel | undefined;
const otherTabs = () =>
  (tabs ??= typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("account"));

/** Set while this tab is away at Google. It comes back as a new page, which has to tell the other tabs. */
const AWAY = "google";
function comeBack() {
  try {
    if (!sessionStorage.getItem(AWAY)) return;
    sessionStorage.removeItem(AWAY);
    if (!new URLSearchParams(location.search).has("error")) otherTabs()?.postMessage("sign-in/social");
  } catch {
    // A browser that keeps nothing. The other tabs notice with their next click.
  }
}

/** Somebody signed in or out in another tab. What this one shows belongs to the person before. */
export function whenAccountChanges(then: () => void) {
  comeBack();
  const channel = otherTabs();
  channel?.addEventListener("message", then);
  return () => channel?.removeEventListener("message", then);
}

/** What the login service answers. */
export interface Said {
  code?: string;
  url?: string;
  [more: string]: unknown;
}

/** Calls the login endpoints directly, so their rate limit applies. */
async function ask(call: AuthCall, body: Record<string, unknown>): Promise<{ problem?: string; said?: Said }> {
  const method = authCalls[call];
  try {
    const answer = await (method === "GET"
      ? fetch(`/api/auth/${call}?${new URLSearchParams(body as Record<string, string>)}`)
      : fetch(`/api/auth/${call}`, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }));
    if (answer.status === 429) return { problem: "tooMany" };
    const said = ((await answer.json().catch(() => null)) ?? {}) as Said;
    return answer.ok ? { said } : { problem: said.code ?? "failed" };
  } catch {
    return { problem: "offline" };
  }
}

/** Returns a problem code when it did not work. What the service answered goes to `got`. */
export async function callAuth(call: AuthCall, body: Record<string, unknown> = {}, got?: (said: Said) => void) {
  const { problem, said = {} } = await ask(call, body);
  if (problem) return problem;
  got?.(said);
  if (changesWho.includes(call)) otherTabs()?.postMessage(call);
  return null;
}

/** Leaves for Google, which brings the visitor to `next`, or to `back` with an error. Returns a problem code when it
 * could not even leave. */
export async function goToGoogle(next: string, back: string) {
  const { problem, said } = await ask("sign-in/social", {
    provider: "google",
    callbackURL: next,
    errorCallbackURL: back,
  });
  if (!said?.url) return problem ?? "failed";
  try {
    sessionStorage.setItem(AWAY, "1");
  } catch {
    // As above.
  }
  location.assign(said.url);
  return null;
}
