// bun run watch: a page in your browser that shows every task and lets you say yes or no. It is a client like the
// terminal: the page comes from this small program on your own machine, which adds the key to each request. So the key
// never gets into the browser, and the service itself keeps having no pages.
import { join } from "node:path";

const PAGE = join(import.meta.dirname, "page.html");
const HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const no = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

export async function watch({ service, key, port = 4419 }: { service: string; key: string; port?: number }) {
  const built = await Bun.build({ entrypoints: [PAGE], target: "browser", minify: true });
  const files = new Map(built.outputs.map((file) => [file.path.replace(/^\.?\//, ""), file]));

  return Bun.serve({
    port,
    // Whoever reaches this page can do what the key can, so nobody else in your network gets to it.
    hostname: "127.0.0.1",
    idleTimeout: 30,
    async fetch(request, server) {
      const url = new URL(request.url);
      // Another site can point its own name to this address, or send a request here from a page of its own.
      const names = [`localhost:${server.port}`, `127.0.0.1:${server.port}`];
      if (!names.includes(request.headers.get("host") ?? "")) return no(421, "host", "Open it with localhost");
      if (!url.pathname.startsWith("/v1/")) {
        const file = files.get(url.pathname === "/" ? "page.html" : url.pathname.slice(1));
        return file ? new Response(file, { headers: HEADERS }) : new Response("Not found", { status: 404 });
      }
      if (request.headers.get("sec-fetch-site") !== "same-origin") return no(403, "site", "Only its own page may ask");
      const headers = new Headers({ Authorization: `Bearer ${key}` });
      const type = request.headers.get("content-type");
      if (type) headers.set("Content-Type", type);
      return fetch(new URL(url.pathname + url.search, service), {
        method: request.method,
        headers,
        body: request.body,
        signal: request.signal,
        redirect: "error",
      }).then(
        (answer) => {
          const kind = answer.headers.get("content-type") ?? "application/json";
          return new Response(answer.body, {
            status: answer.status,
            headers: { "Content-Type": kind, "Cache-Control": "no-store" },
          });
        },
        () => no(502, "away", `The service at ${service} doesn't answer`),
      );
    },
  });
}

if (import.meta.main) {
  const { AGENT_URL = "http://localhost:4409", AGENT_KEY = "development-only-key-not-for-production" } = process.env;
  const server = await watch({ service: AGENT_URL, key: AGENT_KEY });
  console.log(`Watching ${AGENT_URL} on http://localhost:${server.port}`);
}
