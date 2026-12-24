import { createFileRoute, redirect } from "@tanstack/react-router";

/** A new conversation gets its address before the first question, so sending never changes the page. */
export const Route = createFileRoute("/_signed-in/chat/")({
  beforeLoad: () => {
    throw redirect({ to: "/chat/$id", params: { id: crypto.randomUUID() }, replace: true });
  },
});
