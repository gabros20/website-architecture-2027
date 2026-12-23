import { createFileRoute } from "@tanstack/react-router";
import { sitemap } from "../lib/sitemap.server.ts";

export const Route = createFileRoute("/sitemap.xml")({
  // Every public page goes on this list. Addresses from the database can be read here too.
  server: { handlers: { GET: () => sitemap(["/"]) } },
});
