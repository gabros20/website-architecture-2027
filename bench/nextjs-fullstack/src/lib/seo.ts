import type { Metadata } from "next";

/** The title, description, canonical link and share tags of one public page. The layout knows the public address. */
export const seo = ({ path, title, description }: { path: string; title: string; description: string }): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, title, description, images: "/share.png" },
  twitter: { card: "summary_large_image" },
});
