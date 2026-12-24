import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { backFromGithub } from "../../features/builds/store.server.ts";
import { getDb } from "../../server/db.server.ts";

/** GitHub sends the person back to here, with a code. */
export const Route = createFileRoute("/api/github")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await currentUser();
        const ok = !!user && (await backFromGithub(await getDb(), user.id, new URL(request.url).searchParams));
        return new Response(null, {
          status: 303,
          // The address with the code goes to nobody.
          headers: { Location: `/assistant/builds${ok ? "" : "?failed=true"}`, "Referrer-Policy": "no-referrer" },
        });
      },
    },
  },
});
