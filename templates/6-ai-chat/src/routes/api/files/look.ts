import { createFileRoute } from "@tanstack/react-router";
import { currentUser } from "../../../features/account/user.server.ts";
import { look } from "../../../features/files/look.server.ts";
import { getDb } from "../../../server/db.server.ts";
import { reader } from "../../../server/models.server.ts";

export const Route = createFileRoute("/api/files/look")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await currentUser();
        if (!user) return Response.json({ code: "signInFirst" }, { status: 401 });
        return look(await getDb(), user.id, request, reader());
      },
    },
  },
});
