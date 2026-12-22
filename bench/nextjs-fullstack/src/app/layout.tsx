import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "../features/account/Header.tsx";
import { env } from "../server/env.server.ts";
import "../styles/index.css";

// Every page reads the session and carries a nonce, so nothing is made at build time.
export const dynamic = "force-dynamic";

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(env().SITE_URL),
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml" } },
});

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // theme.js sets data-theme before React starts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script src="/theme.js" />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to the content
        </a>
        <Header />
        <main id="main">{children}</main>
        <footer className="page section small muted">
          <p>The print studio is sample content. Replace the words, the data and the tokens.</p>
        </footer>
      </body>
    </html>
  );
}
