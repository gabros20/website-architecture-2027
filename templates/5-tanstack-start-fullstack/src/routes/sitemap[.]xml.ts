import { createFileRoute } from "@tanstack/react-router";
import { allTools } from "../features/catalogue/store.server.ts";
import { sitemap } from "../lib/sitemap.server.ts";
import { getDb } from "../server/db.server.ts";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const tools = await allTools(await getDb());
        return sitemap(["/", "/tools", ...tools.map(({ id }) => `/tools/${id}`)]);
      },
    },
  },
});
