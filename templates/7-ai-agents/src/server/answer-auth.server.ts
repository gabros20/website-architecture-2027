import { isAuthCall } from "../features/account/account.ts";

type Auth = {
  handler: (request: Request) => Promise<Response>;
  api: { getSession: (ask: { headers: Headers }) => Promise<unknown> };
};

/** Answers the calls of the browser to the login service, and only those this site uses. */
export async function answerAuth(request: Request, getAuth: () => Promise<Auth>) {
  if (!isAuthCall(request.url)) return new Response(null, { status: 404 });
  const auth = await getAuth();
  const answer = await auth.handler(request);
  // Better Auth says "signed out" also when the database could not end the session. A copy of the cookie would still
  // work then, so ask. The visitor keeps the cookie and can try again.
  const leaves = answer.ok && new URL(request.url).pathname.endsWith("/sign-out");
  if (leaves && (await auth.api.getSession({ headers: request.headers }))) return new Response(null, { status: 500 });
  return answer;
}
