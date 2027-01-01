import { createFileRoute, redirect } from "@tanstack/react-router";
import { parts } from "../../../features/parts.ts";

export const Route = createFileRoute("/_signed-in/assistant/")({
  beforeLoad: () => {
    // The page with the answers is always there.
    throw redirect({ to: parts.memory ? "/assistant/memory" : "/assistant/runs" });
  },
});
