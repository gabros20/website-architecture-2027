import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { Expected } from "../../lib/expected.ts";
import { getAuth } from "../../server/auth.server.ts";
import { getDb } from "../../server/db.server.ts";
import { hasPassword } from "./store.server.ts";

/** Who is signed in, or null. The header, the page and its metadata share one lookup per request. */
export const getUser = cache(async () => {
  // A page that is being drawn can't send a cookie. If it moved the end of the session on in the database, the cookie
  // would still end after a week, whoever comes every day. WatchAccount moves both: api/session.
  const session = await (await getAuth()).api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  return session && { id: session.user.id, name: session.user.name, email: session.user.email };
});
export type User = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/** Call this first in everything that reads or changes the data of one person. It is the real guard. */
export async function signedIn(): Promise<User> {
  const user = await getUser();
  if (!user) throw new Expected("signInFirst");
  return user;
}

/** Whether the visitor has a password, or only came with Google. */
export const ownPassword = async () => hasPassword(await getDb(), (await signedIn()).id);
