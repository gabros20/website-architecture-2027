import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { ErrorPage, MissingPage } from "./lib/pages.tsx";
import { routeTree } from "./routeTree.gen.ts";

/** A new random value for every page. Only scripts that carry it may run. */
const ssr = createIsomorphicFn().server(() => ({
  nonce: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64"),
}));

export const getRouter = () =>
  createRouter({
    routeTree,
    ssr: ssr(),
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: MissingPage,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
