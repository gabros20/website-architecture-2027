import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet } from "@tanstack/react-router";
import { Progress } from "../lib/Progress.tsx";
import { wordsNow } from "../words/index.ts";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ title: wordsNow().title }, { name: "description", content: wordsNow().description }] }),
  component: () => (
    <>
      <HeadContent />
      <Progress />
      <Outlet />
    </>
  ),
});
