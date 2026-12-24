import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_signed-in/assistant/")({
  beforeLoad: () => {
    throw redirect({ to: "/assistant/memory" });
  },
});
