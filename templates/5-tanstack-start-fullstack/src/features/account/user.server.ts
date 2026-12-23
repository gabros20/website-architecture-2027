import { getRequest } from "@tanstack/react-start/server";
import { getAuth } from "../../server/auth.server.ts";

async function findUser({ headers }: Request) {
  const session = await (await getAuth()).api.getSession({ headers });
  return session && { id: session.user.id, name: session.user.name, email: session.user.email };
}

const found = new WeakMap<Request, ReturnType<typeof findUser>>();

/** Who sent this request, or null. The header, the page guard and every server function of one request share one
 * lookup. The next request asks again. Works in a server route too. */
export function currentUser() {
  const request = getRequest();
  const user = found.get(request) ?? findUser(request);
  found.set(request, user);
  return user;
}
