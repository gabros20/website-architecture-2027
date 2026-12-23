import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { env } from "../server/env.server.ts";
import { locales, localize } from "../words/locales.ts";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...locales.map((l) => localize("/my", l))] },
    sitemap: `${env().SITE_URL}/sitemap.xml`,
  };
}
