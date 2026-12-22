import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "../from-template/index.css";
import { en } from "../i18n/en.ts";
import { Theme } from "./client.tsx";

export const metadata: Metadata = { metadataBase: new URL("https://print-studio.example"), openGraph: { type: "website", images: "/share.png" } };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script src="/theme.js" />
      </head>
      <body>
        <a className="skip" href="#main">
          {en.skip}
        </a>
        <header className="page bar">
          <Link className="brand" href="/plan">
            <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <path key={i} d="M22 0h8l-5 18h-4z" transform={`rotate(${i * 30} 24 24)`} />
              ))}
            </svg>
            {en.brand}
          </Link>
          <nav aria-label={en.nav.label}>
            <Link href="/plan">{en.nav.plan}</Link>
            <Link href="/how-lending-works">{en.nav.lending}</Link>
          </nav>
          {/* The Hungarian pages are not part of this comparison, only the link to them. */}
          <a className="button quiet" href="/hu" hrefLang="hu" lang="hu">
            Magyar
          </a>
          <Theme label={en.theme} />
        </header>
        <main id="main">{children}</main>
        <footer className="page section small muted">
          <p>{en.footer}</p>
        </footer>
      </body>
    </html>
  );
}
