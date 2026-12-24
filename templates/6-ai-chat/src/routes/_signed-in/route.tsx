import { createFileRoute, redirect } from "@tanstack/react-router";
import { getUser } from "../../features/account/functions.ts";

/** Every page in this folder needs an account, and no search engine lists it. The folder is not part of the address. */
export const Route = createFileRoute("/_signed-in")({
  // Sends visitors to the login. The server functions check again, because anyone can call those directly.
  beforeLoad: async ({ location }) => {
    const user = await getUser();
    if (!user) throw redirect({ to: "/sign-in", search: { next: location.href } });
    return { user };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
});
