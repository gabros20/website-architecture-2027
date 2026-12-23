import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { env } from "../server/env.server.ts";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${env().SITE_URL}/sitemap.xml`,
  };
}
