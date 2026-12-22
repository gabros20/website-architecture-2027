import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { ErrorPage, MissingPage, WaitingPage } from "./lib/pages.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { setLang, startLang } from "./lib/words/index.ts";
import "./styles/index.css";

// Read before the router: it takes ?lang= out of the address.
const lang = startLang();

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

const router = createRouter({
  routeTree,
  context: { queryClient },
  // Data loads when a link is hovered or touched. Query decides what is fresh, so the router keeps no copy.
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultErrorComponent: ErrorPage,
  defaultNotFoundComponent: MissingPage,
  defaultPendingComponent: WaitingPage,
});

// A new page moves focus to its content, so a screen reader says where it is.
router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
  if (fromLocation && pathChanged) document.querySelector<HTMLElement>("main")?.focus();
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Hungarian is loaded before the first render, so nobody who chose it sees English first. Not a top-level await:
// with one, the bundler splits the first load into many small files that compress worse.
async function start() {
  await setLang(lang).catch(() => setLang("en"));
  // Every route has its own title. The one from index.html would stay in the page behind it, in English.
  document.querySelector("title")?.remove();
  createRoot(document.querySelector("#app")!).render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
void start();
