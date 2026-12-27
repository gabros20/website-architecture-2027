import { getAuth } from "../../../server/auth.server.ts";

/** Moves the end of a session on, once a day, in the database and in the cookie. Pages can only read cookies. */
export async function POST(request: Request) {
  await (await getAuth()).api.getSession({ headers: request.headers });
  return new Response(null, { status: 204 });
}
