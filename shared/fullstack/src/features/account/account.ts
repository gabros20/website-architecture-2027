import { fallback, z } from "../../lib/zod.ts";

export const Credentials = z.object({
  email: z.email("email"),
  password: z.string().check(z.minLength(10, "password")),
});
export const NewAccount = z.extend(Credentials, {
  name: z.string().check(z.trim(), z.minLength(2, "name")),
});

/** An address on this site, or the start page. "//evil.example", "/hu//evil.example" and "https://…" never pass. */
export const NextPage = z.object({
  next: fallback(z.optional(z.string().check(z.regex(/^\/(?!(?:[a-z]{2}\/)?[/\\])/))), undefined),
});

/** Calls the login endpoints directly, so their rate limit applies. Returns a problem code when it did not work. */
export async function callAuth(action: "sign-in/email" | "sign-up/email" | "sign-out", body: object = {}) {
  try {
    const answer = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (answer.ok) return null;
    if (answer.status === 429) return "tooMany";
    const { code } = (await answer.json()) as { code?: string };
    return code ?? "failed";
  } catch {
    return "offline";
  }
}
