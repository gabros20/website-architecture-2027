import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "../from-template/index.css";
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
          Skip to the content
        </a>
        <header className="page bar">
          <Link className="brand" href="/plan">
            <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <path key={i} d="M22 0h8l-5 18h-4z" transform={`rotate(${i * 30} 24 24)`} />
              ))}
            </svg>
            Print studio
          </Link>
          <nav aria-label="Main">
            <Link href="/plan">Plan a loan</Link>
            <Link href="/how-lending-works">How lending works</Link>
          </nav>
          <Theme />
        </header>
        <main id="main">{children}</main>
        <footer className="page section small muted">
          <p>The print studio is sample content. Replace the words, the data and the tokens.</p>
        </footer>
      </body>
    </html>
  );
}
