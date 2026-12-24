import { useIsMutating } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useWords } from "../words/index.ts";

/** The line at the top of the window, for every page and every change that is on its way. A fast answer never shows it. */
export function Progress() {
  const words = useWords();
  const changing = useIsMutating() > 0;
  const leaving = useRouterState({
    select: ({ isLoading, location, resolvedLocation }) =>
      isLoading && !!resolvedLocation && location.pathname !== resolvedLocation.pathname,
  });
  if (!leaving && !changing) return null;
  // The old page steps back while a new one is coming.
  return <span className={leaving ? "progress leaving" : "progress"} role="progressbar" aria-label={words.loading} />;
}
