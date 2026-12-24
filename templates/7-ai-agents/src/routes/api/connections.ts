import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { comeBack } from "../../features/connections/store.server.ts";
import { getDb } from "../../server/db.server.ts";

/** The login of a service sends the person back to here, with a code. */
export const Route = createFileRoute("/api/connections")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await currentUser();
        const answer = new URL(request.url).searchParams;
        const { ok, back = "/assistant/connections" } = user
          ? await comeBack(await getDb(), user.id, answer)
          : { ok: false };
        return new Response(null, {
          status: 303,
          // The address with the code goes to nobody.
          headers: { Location: ok ? back : `${back}?failed=true`, "Referrer-Policy": "no-referrer" },
        });
      },
    },
  },
});
