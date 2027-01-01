const mark = (body: ArrayBuffer) => `"${Bun.hash(body)}"`;

/** Stands in for a file store in tests and in `bun run preview`. It takes what a signed address allows, and answers the
 * browser like a bucket whose CORS settings let `site` send. It doesn't check the signature: sign.test.ts has Amazon's
 * own example for that. Everything is in memory. */
export function storeStandIn({ port = 0, site = "" } = {}) {
  const kept = new Map<string, { body: ArrayBuffer; type: string }>();
  /** A test may set these: the store is away, a copy breaks off, or it is slow to say what it has. */
  const is = { down: false, broken: false, slow: async () => {} };
  const cors = {
    "access-control-allow-origin": site,
    "access-control-allow-methods": "PUT",
    // The second one is from the browser tests: each of them says that it comes from somewhere else.
    "access-control-allow-headers": "content-type, x-forwarded-for",
  };
  const say = (status: number, body?: BodyInit, headers = {}) =>
    new Response(body ?? null, { status, headers: { ...cors, ...headers } });
  const server = Bun.serve({
    port,
    async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      if (is.down) return say(503);
      if (request.method === "OPTIONS") return say(204);
      if (!searchParams.get("X-Amz-Signature")) return say(403);
      const from = request.headers.get("x-amz-copy-source");
      if (request.method === "PUT" && from) {
        const file = kept.get(from);
        if (!file) return say(404);
        if (request.headers.get("x-amz-copy-source-if-match") !== mark(file.body)) return say(412);
        if (is.broken) return say(200, "<Error><Code>InternalError</Code></Error>");
        kept.set(pathname, file);
        return say(200, "<CopyObjectResult/>");
      }
      if (request.method === "PUT") {
        kept.set(pathname, { body: await request.arrayBuffer(), type: request.headers.get("content-type")! });
        return say(200);
      }
      if (request.method === "DELETE") return say(kept.delete(pathname) ? 204 : 404);
      if (request.method === "HEAD") await is.slow();
      const file = kept.get(from ?? pathname);
      if (!file) return say(404);
      const how = searchParams.get("response-content-disposition");
      return say(200, file.body, {
        "content-type": file.type,
        etag: mark(file.body),
        ...(how && { "content-disposition": how }),
      });
    },
  });
  return { address: `http://localhost:${server.port}/bucket`, kept, is, stop: () => server.stop(true) };
}
