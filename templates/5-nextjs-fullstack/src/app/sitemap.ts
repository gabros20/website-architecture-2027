import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listTools } from "../features/catalogue/read.server.ts"; // example
import { env } from "../server/env.server.ts";
import { locales, localize, type Locale } from "../words/locales.ts";

const at = (path: string, locale: Locale) => env().SITE_URL + localize(path, locale);

/** Every address in every language, each naming the others. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const pages = ["/"];
  pages.push("/tools", ...(await listTools()).map(({ id }) => `/tools/${id}`)); // example
  return pages.flatMap((path) => {
    const languages = { ...Object.fromEntries(locales.map((l) => [l, at(path, l)])), "x-default": at(path, "en") };
    return locales.map((l) => ({ url: at(path, l), alternates: { languages } }));
  });
}
