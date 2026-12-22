import { fallback, z } from "../../lib/zod.ts";

export const Credentials = z.object({
  email: z.email("This address looks incomplete. Example: ada@example.com"),
  password: z.string().check(z.minLength(10, "At least 10 characters.")),
});
export const NewAccount = z.extend(Credentials, {
  name: z.string().check(z.trim(), z.minLength(2, "Write your name.")),
});

/** An address on this site, or the start page. "//evil.example" and "https://…" never pass. */
export const NextPage = z.object({
  next: fallback(z.optional(z.string().check(z.regex(/^\/(?![/\\])/))), undefined),
});

/** Calls the login endpoints directly, so their rate limit applies. Returns a message when it did not work. */
export async function callAuth(action: "sign-in/email" | "sign-up/email" | "sign-out", body: object = {}) {
  try {
    const answer = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (answer.ok) return null;
    if (answer.status === 429) return "Too many tries. Wait a minute and try again.";
    const { message } = (await answer.json()) as { message?: string };
    return message ?? "That did not work. Try again.";
  } catch {
    return "No connection. Check your network and try again.";
  }
}
