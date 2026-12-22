import { createFileRoute, redirect } from "@tanstack/react-router";

// The app starts at its first screen. Put a page here when the start needs one of its own.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/loans" });
  },
});
