import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { forVisitors } from "./lib/expected.ts";
import { requestForLog } from "./lib/log.server.ts";

const headers = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

/** Security and caching headers on every answer. The content policy is in __root.tsx, because it needs the page's nonce. */
const secure = createMiddleware().server(async ({ next }) => {
  const result = await next();
  for (const [name, value] of Object.entries(headers))
    // The frame of an artifact says for itself who may show it.
    if (!result.response.headers.has(name)) result.response.headers.set(name, value);
  // Pages and answers can be about one person, so nobody keeps a copy. A route that everyone may share says so itself.
  if (!result.response.headers.has("Cache-Control")) result.response.headers.set("Cache-Control", "private, no-store");
  return result;
});

/** Says which request went wrong, in the line after the error. */
const named = createMiddleware().server(async ({ request, next }) => {
  const line = () => requestForLog(request.method, new URL(request.url).pathname, (name) => request.headers.get(name));
  try {
    const result = await next();
    if (result.response.status >= 500) console.error(`${line()} answered ${result.response.status}`);
    return result;
  } catch (error) {
    console.error(`${line()} failed`);
    throw error;
  }
});

/** Only this site's own pages call its server functions. */
const ownPages = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  // For Safari before 16.4, which sends nothing newer. Without the protocol: behind a proxy the app itself runs on HTTP.
  origin: (origin, { request }) => URL.canParse(origin) && new URL(origin).host === new URL(request.url).host,
});

/** Another site can't use a visitor's login to change something at an address in routes/api either. Servers and apps
 * don't send this header, so a webhook arrives. */
const ownSite = createMiddleware().server(({ request, next }) => {
  const from = request.headers.get("sec-fetch-site");
  const reads = request.method === "GET" || request.method === "HEAD";
  if (!reads && (from === "cross-site" || from === "same-site")) return new Response(null, { status: 403 });
  return next();
});

/** Logs what went wrong here, and sends only what visitors may read. An error service (Sentry, Axiom) goes here too. */
const quiet = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    const shown = forVisitors(error);
    if (shown !== error) console.error(error);
    throw shown;
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [named, secure, ownPages, ownSite],
  functionMiddleware: [quiet],
}));
