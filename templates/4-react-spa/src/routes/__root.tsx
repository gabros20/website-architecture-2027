import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet } from "@tanstack/react-router";
import { wordsNow } from "../lib/words/index.ts";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ title: wordsNow().title }, { name: "description", content: wordsNow().description }] }),
  component: () => (
    <>
      <HeadContent />
      <Outlet />
    </>
  ),
});
