import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { mailWorks } from "../../server/mail.server.ts";
import { currentUser } from "./user.server.ts";

/** Who is signed in, or null. Use it to decide what to show. */
export const getUser = createServerFn().handler(() => currentUser());

/** Whether this site can send mail: only then is there a way back from a lost password. */
export const canMail = createServerFn().handler(() => mailWorks());

/** Put this on every server function that needs an account. It is the real guard: a page guard only hides things. */
export const signedIn = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = await currentUser();
  if (!user) throw new Expected("signInFirst");
  return next({ context: { user } });
});
