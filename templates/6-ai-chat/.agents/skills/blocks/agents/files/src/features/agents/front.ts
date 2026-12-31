// The door for browsers. A page never gets a key, so something in between has to add it and say who is asking. This is
// it: a request goes in, a response comes out, and it needs nothing but `fetch`. The service opens it for the visitors of
// one site (SITE_URL). An app with a server of its own copies this file into a route and says who is signed in.

export interface Front {
  /** The address of the service, or what answers a request inside the same program. */
  service: string | ((request: Request) => Promise<Response>);
  /** A key with the rights read, work and for. Its dollars are for all visitors together, for a day. */
  key: string;
  /** The only agent that people reach through here. */
  agent: string;
  /** Who is signed in, or null for nobody. Without it everybody may ask, and gets a random number in a cookie. */
  who?: (request: Request) => Promise<string | null | undefined>;
  /** The origin of the site, when requests arrive under another name because a proxy forwards them. */
  site?: string;
  /** The most one conversation may cost, and one person in a day. */
  dollars?: number;
  day?: number;
  /** Letters in one question. */
  longest?: number;
  /** People may say yes to what the agent wants to do. The key needs the right `answer` for that. */
  answers?: boolean;
}

const AWAY = "The assistant is away. Try again in a moment";
const COOKIE = "ai-visitor";
const MONTH = 30 * 24 * 60 * 60;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** What a browser may do. Everything else is not there. */
const OPEN = new RegExp(
  `^(GET /v1/tasks|POST /v1/tasks|(GET|DELETE) /v1/tasks/${UUID}|GET /v1/tasks/${UUID}/events|POST /v1/tasks/${UUID}/(messages|stop|answers))$`,
  "i",
);

/** The chat window. It is the same for everybody and holds no secret. */
const WINDOW = "/chat.js";

const no = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export function front({ service, key, agent, who, site, answers = false, ...most }: Front) {
  const { dollars = 0.25, day = 1, longest = 4_000 } = most;

  /** The browser says where a request comes from. An old one only says it when something changes. */
  function isOwn(request: Request) {
    const from = request.headers.get("sec-fetch-site");
    if (from) return from === "same-origin";
    return request.method === "GET" || request.headers.get("origin") === (site ?? new URL(request.url).origin);
  }

  /** The id and the words of a question, and nothing else that came along. */
  async function questionOf(request: Request) {
    const { id, text, ...more } = (await request.json().catch(() => ({}))) as { id?: unknown; text?: unknown };
    const isRight = typeof id === "string" && typeof text === "string" && text.trim() && text.length <= longest;
    return isRight && !Object.keys(more).length ? { id, text } : undefined;
  }

  return async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // Whatever stands before it is where this door is, such as /api/ai.
    const [, at = "", path = ""] = /^([\w/-]*?)(\/v1\/.*|\/chat\.js)$/.exec(url.pathname) ?? [];
    const asked = `${request.method} ${path}`;
    const from = typeof service === "string" ? service : url.origin;
    const pass = (passed: Request) =>
      (typeof service === "string" ? fetch(passed) : service(passed)).catch(() => undefined);
    if (asked === `GET ${WINDOW}`) return (await pass(new Request(new URL(WINDOW, from)))) ?? no(502, "away", AWAY);
    if (!OPEN.test(asked) || (!answers && path.endsWith("/answers")))
      return no(404, "missing", "There is nothing here");
    if (!isOwn(request)) return no(403, "site", "Only the pages of this site may ask");

    const known = new RegExp(`(?:^|; )${COOKIE}=(${UUID})(?:;|$)`).exec(request.headers.get("cookie") ?? "")?.[1];
    // The number is made with the first question, not with a look at a page.
    const visitor = who ? undefined : (known ?? (asked === "POST /v1/tasks" ? crypto.randomUUID() : undefined));
    const person = who ? await who(request) : visitor;
    if (!person) return who ? no(401, "nobody", "Sign in first") : no(404, "missing", "There is nothing here");

    let body: unknown;
    if (request.method === "POST" && /\/(tasks|messages)$/.test(path)) {
      const question = await questionOf(request);
      if (!question) return no(400, "wrong", `Send an id and a text of at most ${longest} letters`);
      // One purse for each person, and it is full again every day. So a conversation from yesterday pays from the money of
      // today. That of the key is the one above it, for everybody.
      const purse = { name: "day", dollars: day, hours: 24 };
      body = path === "/v1/tasks" ? { ...question, agent, dollars, group: purse } : question;
    } else if (request.method === "POST") body = await request.json().catch(() => undefined);

    // Made new, so nothing that the browser sent along gets through.
    const passed = new Request(new URL(path + url.search, from), {
      method: request.method,
      headers: {
        Authorization: `Bearer ${key}`,
        For: person,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? null : JSON.stringify(body),
      signal: request.signal,
      redirect: "error",
    });
    const given = await pass(passed);
    // A visitor can do nothing about our key.
    if (given?.status === 401) console.error("The service doesn't know the key of this door");
    if (!given || given.status === 401) return no(502, "away", AWAY);

    const headers = new Headers({ "X-Accel-Buffering": "no" });
    for (const name of ["content-type", "cache-control"]) {
      const value = given.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (visitor && asked === "POST /v1/tasks") {
      const secure = url.protocol === "https:" || site?.startsWith("https:") ? "; Secure" : "";
      headers.set(
        "Set-Cookie",
        `${COOKIE}=${visitor}; Path=${at || "/"}; Max-Age=${MONTH}; HttpOnly; SameSite=Lax${secure}`,
      );
    }
    return new Response(given.body, { status: given.status, headers });
  };
}
