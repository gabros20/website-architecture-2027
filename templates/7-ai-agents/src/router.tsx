import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { focusPage } from "./lib/focus.ts";
import { ErrorPage, MissingPage } from "./lib/pages.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { delocalize, loadWords, localeOf, localize, type Locale, type Words } from "./words/index.ts";

/** A new random value for every page. Only scripts that carry it may run. */
const ssr = createIsomorphicFn().server(() => ({
  nonce: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64"),
}));

export interface Context {
  locale: Locale;
  words: Words;
}

const address = createIsomorphicFn()
  .server(() => getRequestUrl().pathname)
  .client(() => location.pathname);

export async function getRouter() {
  // A page has one language, taken from its address. Changing it loads a new page.
  const locale = localeOf(address());
  const router = createRouter({
    routeTree,
    ssr: ssr(),
    context: { locale, words: await loadWords(locale) } satisfies Context,
    // The routes know "/about". The browser shows "/de/about", and every Link keeps the language by itself.
    rewrite: {
      input: ({ url }) => {
        url.pathname = delocalize(url.pathname);
        return url;
      },
      output: ({ url }) => {
        url.pathname = localize(url.pathname, locale);
        return url;
      },
    },
    defaultPreload: "intent",
    // A conversation keeps its end in view by itself (useFollow.ts). The router would throw readers to the top when an
    // answer ends before the browser has reported the last scrolling.
    scrollRestoration: ({ location }) => !location.pathname.startsWith("/chat/"),
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: MissingPage,
  });
  // A new page moves the focus to its content, so a screen reader says where it is. The view stays at the menu.
  router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
    if (fromLocation && pathChanged) focusPage();
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: Awaited<ReturnType<typeof getRouter>>;
  }
}
