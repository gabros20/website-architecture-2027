import type { MetadataRoute } from "next";
import { getDb } from "../server/db.server.ts";
import { env } from "../server/env.server.ts";
import { tools } from "../server/schema.ts";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await (await getDb()).select({ id: tools.id }).from(tools);
  return ["/", "/tools", ...rows.map(({ id }) => `/tools/${id}`)].map((path) => ({ url: env().SITE_URL + path }));
}
