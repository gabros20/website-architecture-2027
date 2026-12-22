import type { MetadataRoute } from "next";
import { env } from "../server/env.server.ts";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/my"] },
    sitemap: `${env().SITE_URL}/sitemap.xml`,
  };
}
