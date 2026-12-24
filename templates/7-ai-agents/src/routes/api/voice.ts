import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../features/account/user.server.ts";
import { hear } from "../../features/voice/hear.server.ts";
import { getDb } from "../../server/db.server.ts";
import { listener } from "../../server/listen.server.ts";

export const Route = createFileRoute("/api/voice")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        if (!user) return Response.json({ code: "signInFirst" }, { status: 401 });
        return hear(await getDb(), user.id, request, listener());
      },
    },
  },
});
