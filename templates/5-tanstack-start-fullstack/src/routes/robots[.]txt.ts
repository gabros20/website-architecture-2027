import { createFileRoute } from "@tanstack/react-router";
import { env } from "../server/env.server.ts";
import { locales, localize } from "../words/index.ts";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          `User-agent: *\nAllow: /\nDisallow: /api/\n${locales.map((l) => `Disallow: ${localize("/my", l)}\n`).join("")}Sitemap: ${env().SITE_URL}/sitemap.xml\n`,
        ),
    },
  },
});
