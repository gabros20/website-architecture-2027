"use client";

import NextLink, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { useLanguage } from "../words/client.tsx";
import { delocalize, localize } from "../words/locales.ts";
import { Progress } from "./Progress.tsx";

/** Between the click on this link and its page. */
const OnItsWay = () => useLinkStatus().pending && <Progress leaving />;

/** A link inside the site. Write href="/about": it keeps the page's language, and knows when its page is open. */
export function Link({
  href,
  className = "",
  children,
  ...rest
}: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  const { locale } = useLanguage();
  const here = delocalize(usePathname());
  const open = here === href || (href !== "/" && here.startsWith(`${href}/`));
  return (
    <NextLink
      {...rest}
      href={localize(href, locale)}
      className={`${className}${open ? " active" : ""}`.trim() || undefined}
      aria-current={here === href ? "page" : undefined}
    >
      {children}
      <OnItsWay />
    </NextLink>
  );
}
