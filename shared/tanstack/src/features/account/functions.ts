import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { googleKeys } from "../../server/auth-options.server.ts";
import { getDb } from "../../server/db.server.ts";
import { mailWorks } from "../../server/mail.server.ts";
import { hasPassword } from "./store.server.ts";
import { currentUser } from "./user.server.ts";

/** Who is signed in, or null. Use it to decide what to show. */
export const getUser = createServerFn().handler(() => currentUser());

/** What this site is connected to. Without mail there is no way back from a lost password. */
export const connected = createServerFn().handler(() => ({ mail: mailWorks(), google: !!googleKeys() }));

/** Put this on every server function that needs an account. It is the real guard: a page guard only hides things. */
export const signedIn = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = await currentUser();
  if (!user) throw new Expected("signInFirst");
  return next({ context: { user } });
});

/** Whether the visitor has a password, or only came with Google. */
export const ownPassword = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => hasPassword(await getDb(), context.user.id));
