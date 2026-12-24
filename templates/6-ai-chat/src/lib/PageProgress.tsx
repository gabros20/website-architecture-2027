import { useRouterState } from "@tanstack/react-router";
import { Progress } from "./Progress.tsx";

/** Between the click on a link and the new page. */
export function PageProgress() {
  const leaving = useRouterState({
    select: ({ isLoading, location, resolvedLocation }) =>
      isLoading && !!resolvedLocation && location.href !== resolvedLocation.href,
  });
  return leaving && <Progress leaving />;
}
