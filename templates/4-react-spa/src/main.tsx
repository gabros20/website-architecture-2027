import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { sessionEnded, whenSessionChanges } from "./features/session/api.ts";
import { HttpError } from "./lib/http.ts";
import { ErrorPage, MissingPage } from "./lib/pages.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { setLang, startLang } from "./words/index.ts";
import "./styles/index.css";

// Read before the router: it takes ?lang= out of the address.
const lang = startLang();

/** The login ran out: the guard in _signed-in.tsx sends this tab to the login, and back here afterwards. */
async function checkLogin() {
  // A wrong password is a 401 too, and there is no login to lose.
  if (!router.state.matches.some(({ routeId }) => routeId === "/_signed-in")) return;
  try {
    if (await sessionEnded(queryClient)) await router.invalidate();
  } catch {
    // No answer either. The page says so already.
  }
}

/** Every read and every change that failed passes here once. An error service (Sentry, Axiom) goes here too. */
function failed(error: unknown) {
  // Not from the API: an answer that does not fit its schema, or a mistake in our own code.
  if (!(error instanceof HttpError)) console.error(error);
  else if (error.status === 401) void checkLogin();
}

const refused = (error: unknown) => error instanceof HttpError && error.status >= 400 && error.status < 500;

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: failed }),
  mutationCache: new MutationCache({ onError: failed }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // One more try, unless the API said no.
      retry: (tries, error) => tries < 1 && !refused(error),
      networkMode: "always",
      refetchOnReconnect: true,
    },
    // Without a connection Query would hold a change back in silence, and send it later, when nobody expects it any more.
    mutations: { networkMode: "always" },
  },
});

const router = createRouter({
  routeTree,
  context: { queryClient },
  // Data loads when a link is hovered or touched. Query decides what is fresh, so the router keeps no copy.
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultErrorComponent: ErrorPage,
  defaultNotFoundComponent: MissingPage,
});

// A new page moves focus to its content, so a screen reader says where it is. The view stays at the menu.
router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
  if (fromLocation && pathChanged) document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
});

// A new document shows nothing of the person before.
whenSessionChanges(() => location.reload());

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// The language is loaded before the first render, so nobody who chose another one sees English first. Not a top-level await:
// with one, the bundler splits the first load into many small files that compress worse.
async function start() {
  await setLang(lang).catch(() => setLang("en"));
  // Until the first page is ready, index.html shows its logo and the line at the top.
  await router.load();
  // Every route has its own title. The one from index.html would stay in the page behind it, in English.
  document.querySelector("title")?.remove();
  createRoot(document.querySelector("#app")!).render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
void start();
