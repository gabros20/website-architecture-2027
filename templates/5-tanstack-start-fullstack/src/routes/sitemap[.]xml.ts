import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "../server/db.server.ts";
import { env } from "../server/env.server.ts";
import { tools } from "../server/schema.ts";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const rows = await (await getDb()).select({ id: tools.id }).from(tools);
        const urls = ["/", "/tools", ...rows.map(({ id }) => `/tools/${id}`)]
          .map((path) => `  <url><loc>${env().SITE_URL}${path}</loc></url>`)
          .join("\n");
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
          { headers: { "content-type": "application/xml", "cache-control": "public, max-age=3600" } },
        );
      },
    },
  },
});
