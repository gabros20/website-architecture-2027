import { createRootRoute, HeadContent, Link, Scripts, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { callAuth } from "../features/account/account.ts";
import { getUser } from "../features/account/functions.ts";
import { env } from "../server/env.server.ts";
import styles from "../styles/index.css?url";

const getSite = createServerFn().handler(() => env().SITE_URL);

export const Route = createRootRoute({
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

function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const user = Route.useLoaderData({ select: (data) => data?.user });

  async function leave() {
    await callAuth("sign-out");
    await router.navigate({ to: "/" });
    await router.invalidate();
  }

  return (
    // theme.js sets data-theme before React starts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to the content
        </a>
        <header className="page bar">
          <Link className="brand" to="/">
            Toolshed
          </Link>
          <nav aria-label="Main">
            <Link to="/" activeOptions={{ exact: true }}>
              Tools
            </Link>
            {user ? <Link to="/my">My reservations</Link> : <Link to="/sign-in">Sign in</Link>}
          </nav>
          {user && (
            <button className="button quiet" onClick={() => void leave()}>
              Sign out
            </button>
          )}
        </header>
        <main id="main">{children}</main>
        <footer className="page section small muted">
          <p>Toolshed is a sample. Replace the copy, the data and the tokens.</p>
        </footer>
        <Scripts />
      </body>
    </html>
  );
}
