// A stand-in for the real API: same addresses, same answers, data in memory. The dev server and the browser tests use
// it. A build contains it only with VITE_SAMPLE_DATA=true. It is also the shortest description of what the app expects
// from a backend. This file has the login. Each feature has a file of its own beside it.
import { freshStudio, studio, type Studio } from "./studio.ts"; // example

const json = (body: unknown, status = 200) => Response.json(body, { status });
// `code` is what the app reads. `error` is for the person who reads the logs.
const no = (status: number, code: string, error: string) => json({ code, error }, status);

export type Data = {
  session: boolean;
  studio: Studio; // example
};

export const freshData = (session = true): Data => ({
  session,
  studio: freshStudio(), // example
});

/** What a feature needs to answer one request. It returns nothing when the address is not its own. */
export interface Ask {
  /** "GET /things" */
  route: string;
  request: Request;
  lang: string;
  body: () => Promise<Record<string, unknown>>;
  json: typeof json;
  no: typeof no;
  /** Call it after every change, for a copy that has to survive a reload. */
  changed: () => void;
}

export function createApi({ data = freshData(), changed = (_data: Data) => {} } = {}) {
  return async (request: Request): Promise<Response> => {
    const ask: Ask = {
      route: `${request.method} ${new URL(request.url).pathname.replace("/api", "")}`,
      request,
      lang: request.headers.get("accept-language") ?? "en",
      body: async () => (await request.json()) as Record<string, unknown>,
      json,
      no,
      changed: () => changed(data),
    };
    const { route } = ask;

    if (route === "POST /session") {
      // Any email with this password. The login page writes it for you when the app runs on sample data.
      if ((await ask.body()).password !== "sample")
        return no(401, "wrong_login", "That email and password do not match.");
      data.session = true;
      ask.changed();
      return json({ name: "Ada" });
    }
    if (!data.session) return no(401, "signed_out", "Sign in first.");
    if (route === "GET /session") return json({ name: "Ada" });
    if (route === "DELETE /session") {
      data.session = false;
      ask.changed();
      return new Response(null, { status: 204 });
    }
    const machines = await studio(ask, data.studio); // example
    if (machines) return machines; // example
    return no(404, "not_found", "There is no such address.");
  };
}

export default createApi();
