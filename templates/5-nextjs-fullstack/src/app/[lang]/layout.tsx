import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Header } from "../../features/account/Header.tsx";
import { env } from "../../server/env.server.ts";
import { LanguageProvider } from "../../words/client.tsx";
import { getLocale, getWords } from "../../words/index.ts";
import "../../styles/index.css";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    metadataBase: new URL(env().SITE_URL),
    icons: { icon: { url: "/icon.svg", type: "image/svg+xml" } },
  };
}

export default async function Layout({ children }: { children: ReactNode }) {
  // Every page waits for its visitor: it carries their name, and scripts allowed for this one answer. See AGENTS.md.
  await connection();
  const [locale, words] = await Promise.all([getLocale(), getWords()]);
  return (
    // theme.js sets data-theme before React starts.
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script src="/theme.js" />
      </head>
      <body>
        <LanguageProvider
          locale={locale}
          intl={words.intl}
          loading={words.loading}
          problems={words.problems}
          broken={words.broken}
        >
          <a className="skip" href="#main">
            {words.skip}
          </a>
          <Header />
          <main id="main">{children}</main>
          <footer className="page section small muted">
            <p>{words.footer}</p>
          </footer>
        </LanguageProvider>
      </body>
    </html>
  );
}
