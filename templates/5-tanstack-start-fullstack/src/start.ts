import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { forVisitors } from "./lib/expected.ts";

const headers = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

/** Security and caching headers on every answer. The content policy is in __root.tsx, because it needs the page's nonce. */
const secure = createMiddleware().server(async ({ next }) => {
  const result = await next();
  for (const [name, value] of Object.entries(headers)) result.response.headers.set(name, value);
  // Pages and answers can be about one person, so nobody keeps a copy. A route that everyone may share says so itself.
  if (!result.response.headers.has("Cache-Control")) result.response.headers.set("Cache-Control", "private, no-store");
  return result;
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
  requestMiddleware: [secure, createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" })],
  functionMiddleware: [quiet],
}));
