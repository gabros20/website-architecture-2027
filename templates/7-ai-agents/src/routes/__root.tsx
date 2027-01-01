import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Scripts,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";
import { callAuth, whenAccountChanges } from "../features/account/account.ts";
import { getUser } from "../features/account/functions.ts";
import { brand } from "../lib/brand.ts";
import { PageProgress } from "../lib/PageProgress.tsx";
import { Progress } from "../lib/Progress.tsx";
import { useReady } from "../lib/ready.ts";
import { env } from "../server/env.server.ts";
import type { Context } from "../router.tsx";
import styles from "../styles/index.css?url";
import { locales, localize, names, problem } from "../words/index.ts";

const getSite = createServerFn().handler(() => env().SITE_URL);

export const Route = createRootRouteWithContext<Context>()({
  loader: async () => {
    const [site, user] = await Promise.all([getSite(), getUser()]);
    return { site, user };
  },
  // Kept until router.invalidate(), which signing in and out call.
  staleTime: Infinity,
  headers: ({ ssr }): Record<string, string> => {
    // The dev server needs inline scripts of its own.
    if (!ssr?.nonce || !import.meta.env.PROD) return {};
    return {
      "Content-Security-Policy": [
        "default-src 'self'",
        `script-src 'self' 'nonce-${ssr.nonce}'`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        // Answers that are read aloud.
        "media-src 'self' blob: data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; "),
    };
  },
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }],
    links: [
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
    ],
    scripts: [{ src: "/theme.js" }],
  }),
  shellComponent: Shell,
});

const rays = Array.from({ length: 12 }, (_, i) => i * 30);

function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const user = Route.useLoaderData({ select: (data) => data?.user });
  const { locale, words } = router.options.context;
  const here = useRouterState({ select: (state) => state.location.href });

  const [stillIn, setStillIn] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const ready = useReady();
  // Another person signed in, or this one left, in another tab. A new document shows nothing of the one before.
  useEffect(() => whenAccountChanges(() => location.reload()), []);

  async function leave() {
    setLeaving(true);
    const failed = await callAuth("sign-out");
    // Somebody at a shared computer has to know that the account is still open.
    setStillIn(failed);
    if (!failed) {
      await router.navigate({ to: "/" });
      await router.invalidate();
    }
    setLeaving(false);
  }

  return (
    // theme.js sets data-theme before React starts.
    <html lang={locale} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="skip" href="#main">
          {words.skip}
        </a>
        <PageProgress />
        {leaving && <Progress />}
        <header className="page bar">
          <Link className="brand" to="/">
            <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
              {rays.map((angle) => (
                <path key={angle} d="M22 0h8l-5 18h-4z" transform={`rotate(${angle} 24 24)`} />
              ))}
            </svg>
            {brand}
          </Link>
          <nav aria-label={words.nav.label}>
            {user ? (
              <>
                <Link to="/chat">{words.nav.chat}</Link>
                <Link to="/files">{words.nav.files}</Link>
                <Link to="/artifacts">{words.nav.artifacts}</Link>
                <Link to="/assistant">{words.nav.assistant}</Link>
                <Link to="/usage">{words.nav.usage}</Link>
                <Link to="/account">{words.nav.account}</Link>
              </>
            ) : (
              <Link to="/sign-in">{words.nav.signIn}</Link>
            )}
          </nav>
          {user && (
            <button className="button quiet" disabled={!ready || leaving} onClick={() => void leave()}>
              {words.nav.signOut}
            </button>
          )}
          {locales
            .filter((other) => other !== locale)
            .map((other) => (
              <a className="button quiet" key={other} href={localize(here, other)} hrefLang={other} lang={other}>
                {names[other]}
              </a>
            ))}
        </header>
        {stillIn && (
          <p className="page notice danger" role="alert">
            {problem(words, stillIn)}
          </p>
        )}
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="page section small muted">
          <p>{words.footer}</p>
        </footer>
        <Scripts />
      </body>
    </html>
  );
}
