import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { Expected } from "../../lib/expected.ts";
import { getAuth } from "../../server/auth.server.ts";

/** Who is signed in, or null. The header, the page and its metadata share one lookup per request. */
export const getUser = cache(async () => {
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return session && { id: session.user.id, name: session.user.name, email: session.user.email };
});

/** Call this first in every action that needs an account. It is the real guard: a page guard only hides things. */
export async function signedIn() {
  const user = await getUser();
  if (!user) throw new Expected("Sign in first.");
  return user;
}
