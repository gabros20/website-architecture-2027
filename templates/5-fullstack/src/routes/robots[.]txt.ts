import { createFileRoute } from "@tanstack/react-router";
import { env } from "../server/env.server.ts";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /my\nSitemap: ${env().SITE_URL}/sitemap.xml\n`,
        ),
    },
  },
});
