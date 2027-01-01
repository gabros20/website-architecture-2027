import { getRequest } from "@tanstack/react-start/server";
import { FRESH } from "../../server/auth-options.server.ts";
import { getAuth } from "../../server/auth.server.ts";

const readSession = async ({ headers }: Request) => (await getAuth()).api.getSession({ headers });
const found = new WeakMap<Request, ReturnType<typeof readSession>>();

/** The header, the page guard and every server function of one request share one lookup. The next request asks again. */
function currentSession() {
  const request = getRequest();
  const session = found.get(request) ?? readSession(request);
  found.set(request, session);
  return session;
}

/** Who sent this request, or null. Works in a server route too. */
export async function currentUser() {
  const session = await currentSession();
  return session && { id: session.user.id, name: session.user.name, email: session.user.email };
}

/** Whether they signed in within the last five minutes. For what would still be there when a stolen login is over. */
export async function isFresh() {
  const session = await currentSession();
  return !!session && Date.now() - session.session.createdAt.getTime() < FRESH * 1000;
}
