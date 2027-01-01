import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { listen, talk } from "../../../features/chat/talk.server.ts";
import { getDb } from "../../../server/db.server.ts";

const nobody = () => Response.json({ code: "signInFirst" }, { status: 401 });

export const Route = createFileRoute("/api/chat/")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        return user ? talk(await getDb(), user.id, request) : nobody();
      },
      GET: async ({ request }) => {
        const user = await currentUser();
        return user ? listen(await getDb(), user.id, request) : nobody();
      },
    },
  },
});
