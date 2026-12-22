import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { Expected } from "../../lib/expected.ts";
import { getAuth } from "../../server/auth.server.ts";

async function currentUser() {
  const session = await (await getAuth()).api.getSession({ headers: getRequestHeaders() });
  return session && { id: session.user.id, name: session.user.name, email: session.user.email };
}

/** Who is signed in, or null. Use it to decide what to show. */
export const getUser = createServerFn().handler(currentUser);

/** Put this on every server function that needs an account. It is the real guard: a page guard only hides things. */
export const signedIn = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = await currentUser();
  if (!user) throw new Expected("Sign in first.");
  return next({ context: { user } });
});
