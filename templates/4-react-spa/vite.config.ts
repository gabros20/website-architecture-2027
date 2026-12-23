import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/** Answers /api/ from mock/api.ts while no API_URL is set. Development only: it never reaches the build. */
function mockApi(): Plugin {
  return {
    name: "mock-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const answer = async () => {
          const { default: handle } = (await server.ssrLoadModule("/mock/api.ts")) as typeof import("./mock/api.ts");
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const body = chunks.length ? Buffer.concat(chunks) : null;
          const headers = new Headers(Object.entries(req.headers).map(([name, value]) => [name, String(value)]));
          const url = `http://localhost${req.url}`;
          const reply = await handle(new Request(url, { method: req.method ?? "GET", headers, body }));
          res.writeHead(reply.status, Object.fromEntries(reply.headers));
          res.end(await reply.bytes());
        };
        if (req.url?.startsWith("/api/")) answer().catch(next);
        else next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, import.meta.dirname, "API_").API_URL;
  return {
    // The router plugin writes src/routeTree.gen.ts and has to come before React.
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), api ? undefined : mockApi()],
    build: { assetsInlineLimit: 0 },
    server: api ? { proxy: { "/api": { target: api, changeOrigin: true } } } : {},
  };
});
