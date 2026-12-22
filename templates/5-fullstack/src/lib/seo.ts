interface Page {
  /** From head({ matches }): the root route knows the public address. */
  matches: readonly { loaderData?: unknown }[];
  path: string;
  title: string;
  description: string;
}

/** The title, description, canonical link and share tags of one public page. */
export function seo({ matches, path, title, description }: Page) {
  const site = (matches[0]?.loaderData as { site: string } | undefined)?.site ?? "";
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: site + path },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: `${site}/share.png` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: site + path }],
  };
}
