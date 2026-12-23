import "server-only";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { titled } from "../../lib/seo.ts";
import { getLocale } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { getUser, type User } from "./user.server.ts";

/** Call this first in a page that needs an account. It sends visitors to the login and back to `path` afterwards.
 * It only shows the way: whatever reads or changes data calls signedIn() itself. */
export async function visitor(path: string): Promise<User> {
  const [user, locale] = await Promise.all([getUser(), getLocale()]);
  return user ?? redirect(localize(`/sign-in?next=${encodeURIComponent(localize(path, locale))}`, locale));
}

/** The title of a page that needs an account. No search engine lists it. */
export const privately = (title: string): Metadata => ({ title: titled(title), robots: "noindex" });
