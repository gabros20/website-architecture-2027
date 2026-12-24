import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { add } from "../../../features/files/add.server.ts";
import { getDb } from "../../../server/db.server.ts";

export const Route = createFileRoute("/api/files/")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        return user ? add(await getDb(), user.id, request) : Response.json({ code: "signInFirst" }, { status: 401 });
      },
    },
  },
});
